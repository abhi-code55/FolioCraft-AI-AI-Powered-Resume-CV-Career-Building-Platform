import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  limit,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ActivityLogRecord,
  AnalysisReportRecord,
  CareerChatRecord,
  CoverLetterDocument,
  InterviewSessionRecord,
  ResumeDocument,
  ResumeVersionRecord,
  SupportTicketRecord,
  TemplateDefinition,
  UserProfile,
} from '../types/resume';

export const ADMIN_EMAIL = 'abhisheksoraon9@gmail.com';

function createDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampStr(val: unknown, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const isBootstrapAdmin = user.email === ADMIN_EMAIL && user.emailVerified;
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return data;
    }
    const newProfile = {
      uid: user.uid,
      email: clampStr(user.email || 'user@example.com', 254),
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Candidate', 120),
      role: isBootstrapAdmin ? 'admin' : 'user',
      plan: 'free',
      targetRole: '',
      experienceLevel: 'Mid-Level',
      aiConsent: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return newProfile as unknown as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'plan' | 'targetRole' | 'experienceLevel' | 'aiConsent'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = clampStr(updates.displayName, 120);
    if (updates.plan !== undefined) clean.plan = updates.plan === 'pro' ? 'pro' : 'free';
    if (updates.targetRole !== undefined) clean.targetRole = clampStr(updates.targetRole, 120);
    if (updates.experienceLevel !== undefined) clean.experienceLevel = clampStr(updates.experienceLevel, 60);
    if (updates.aiConsent !== undefined) clean.aiConsent = Boolean(updates.aiConsent);
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logActivity(userId: string, action: string, resourceType: string, resourceTitle: string): Promise<void> {
  if (!userId) return;
  const id = createDocId('log');
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      userId,
      action: clampStr(action, 80),
      resourceType: clampStr(resourceType, 60),
      resourceTitle: clampStr(resourceTitle, 180),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Activity log skipped:', error);
  }
}

export function subscribeUserResumes(
  userId: string,
  onData: (items: ResumeDocument[]) => void
): () => void {
  const q = query(
    collection(db, 'resumes'),
    where('userId', '==', userId),
    orderBy('updatedAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => ({ ...(d.data() as ResumeDocument), id: d.id }));
      onData(docs);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'resumes')
  );
}

export async function saveResumeDoc(userId: string, resume: ResumeDocument): Promise<string> {
  const isNew = !resume.id;
  const id = resume.id || createDocId('res');
  const path = `resumes/${id}`;
  const payload: Record<string, unknown> = {
    userId,
    title: clampStr(resume.title || 'Untitled Resume', 160),
    docType: resume.docType === 'cv' ? 'cv' : 'resume',
    templateId: clampStr(resume.templateId || 'ats-precision', 80),
    personalInfo: resume.personalInfo || {},
    summary: clampStr(resume.summary || '', 5000),
    education: (resume.education || []).slice(0, 30),
    workExperience: (resume.workExperience || []).slice(0, 40),
    internships: (resume.internships || []).slice(0, 25),
    projects: (resume.projects || []).slice(0, 40),
    skills: (resume.skills || []).slice(0, 100),
    certifications: (resume.certifications || []).slice(0, 40),
    customSections: (resume.customSections || []).slice(0, 25),
    sectionOrder: (resume.sectionOrder && resume.sectionOrder.length > 0
      ? resume.sectionOrder
      : ['summary', 'workExperience', 'education', 'skills']
    ).slice(0, 30),
    themeConfig: resume.themeConfig || {},
    updatedAt: serverTimestamp(),
  };

  if (resume.cvCategory) payload.cvCategory = clampStr(resume.cvCategory, 80);
  if (resume.targetJobTitle) payload.targetJobTitle = clampStr(resume.targetJobTitle, 160);
  if (resume.isTailored !== undefined) payload.isTailored = Boolean(resume.isTailored);
  if (resume.parentResumeId) payload.parentResumeId = clampStr(resume.parentResumeId, 128);

  try {
    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'resumes', id), payload);
      await logActivity(userId, 'Created document', resume.docType === 'cv' ? 'CV' : 'Resume', String(payload.title));
    } else {
      const { userId: _u, ...updateFields } = payload;
      await updateDoc(doc(db, 'resumes', id), updateFields);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteResumeDoc(userId: string, resumeId: string, title: string): Promise<void> {
  const path = `resumes/${resumeId}`;
  try {
    const versionsSnap = await getDocs(
      query(collection(db, 'resumes', resumeId, 'versions'), where('userId', '==', userId))
    );
    await Promise.all(versionsSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, 'resumes', resumeId));
    await logActivity(userId, 'Deleted document', 'Resume', title);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildSanitizedResumeSnapshot(resume: ResumeDocument, userId: string, resumeId: string): Record<string, unknown> {
  const snap: Record<string, unknown> = {
    id: resumeId,
    userId,
    title: clampStr(resume.title || 'Untitled Resume', 160),
    docType: resume.docType === 'cv' ? 'cv' : 'resume',
    templateId: clampStr(resume.templateId || 'ats-precision', 80),
    personalInfo: resume.personalInfo || {},
    summary: clampStr(resume.summary || '', 5000),
    education: (resume.education || []).slice(0, 30),
    workExperience: (resume.workExperience || []).slice(0, 40),
    internships: (resume.internships || []).slice(0, 25),
    projects: (resume.projects || []).slice(0, 40),
    skills: (resume.skills || []).slice(0, 100),
    certifications: (resume.certifications || []).slice(0, 40),
    customSections: (resume.customSections || []).slice(0, 25),
    sectionOrder: (resume.sectionOrder && resume.sectionOrder.length > 0
      ? resume.sectionOrder
      : ['summary', 'workExperience', 'education', 'skills']
    ).slice(0, 30),
    themeConfig: resume.themeConfig || {},
  };
  if (resume.cvCategory) snap.cvCategory = clampStr(resume.cvCategory, 80);
  if (resume.targetJobTitle) snap.targetJobTitle = clampStr(resume.targetJobTitle, 160);
  if (resume.isTailored !== undefined) snap.isTailored = Boolean(resume.isTailored);
  if (resume.parentResumeId) snap.parentResumeId = clampStr(resume.parentResumeId, 128);
  return snap;
}

function toTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds || 0) * 1000;
  }
  return 0;
}

export function subscribeResumeVersions(
  userId: string,
  resumeId: string,
  onData: (items: ResumeVersionRecord[]) => void
): () => void {
  const path = `resumes/${resumeId}/versions`;
  const q = query(
    collection(db, 'resumes', resumeId, 'versions'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as ResumeVersionRecord), id: d.id }))
        .sort((a, b) => {
          const vDiff = (b.versionNumber || 0) - (a.versionNumber || 0);
          if (vDiff !== 0) return vDiff;
          return toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt);
        });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function saveResumeVersion(
  userId: string,
  resumeId: string,
  versionNumber: number,
  label: string,
  resume: ResumeDocument,
  note?: string
): Promise<string> {
  const id = createDocId('ver');
  const path = `resumes/${resumeId}/versions/${id}`;
  const cleanLabel = clampStr(label || `Version ${versionNumber}`, 160);
  const payload: Record<string, unknown> = {
    resumeId: clampStr(resumeId, 128),
    userId,
    versionNumber: Math.max(1, Math.min(10000, Math.round(versionNumber))),
    label: cleanLabel,
    snapshot: buildSanitizedResumeSnapshot(resume, userId, resumeId),
    createdAt: serverTimestamp(),
  };
  const cleanNote = clampStr(note, 400);
  if (cleanNote) {
    payload.note = cleanNote;
  }

  try {
    await setDoc(doc(db, 'resumes', resumeId, 'versions', id), payload);
    await logActivity(userId, 'Saved resume version', 'Version', `${resume.title} (${cleanLabel})`);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResumeVersion(resumeId: string, versionId: string): Promise<void> {
  const path = `resumes/${resumeId}/versions/${versionId}`;
  try {
    await deleteDoc(doc(db, 'resumes', resumeId, 'versions', versionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserCoverLetters(
  userId: string,
  onData: (items: CoverLetterDocument[]) => void
): () => void {
  const q = query(
    collection(db, 'coverLetters'),
    where('userId', '==', userId),
    orderBy('updatedAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as CoverLetterDocument), id: d.id })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'coverLetters')
  );
}

export async function saveCoverLetterDoc(userId: string, letter: CoverLetterDocument): Promise<string> {
  const isNew = !letter.id;
  const id = letter.id || createDocId('cl');
  const path = `coverLetters/${id}`;
  const payload: Record<string, unknown> = {
    userId,
    title: clampStr(letter.title || 'Untitled Cover Letter', 160),
    jobTitle: clampStr(letter.jobTitle || '', 160),
    companyName: clampStr(letter.companyName || '', 160),
    tone: clampStr(letter.tone || 'Professional', 60),
    letterType: clampStr(letter.letterType || 'Professional', 60),
    content: clampStr(letter.content || '', 20000),
    updatedAt: serverTimestamp(),
  };
  if (letter.hiringManager) payload.hiringManager = clampStr(letter.hiringManager, 120);
  if (letter.resumeId) payload.resumeId = clampStr(letter.resumeId, 128);

  try {
    if (isNew) {
      payload.createdAt = serverTimestamp();
      await setDoc(doc(db, 'coverLetters', id), payload);
      await logActivity(userId, 'Generated cover letter', 'Cover Letter', String(payload.title));
    } else {
      const { userId: _u, ...updateFields } = payload;
      await updateDoc(doc(db, 'coverLetters', id), updateFields);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCoverLetterDoc(letterId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coverLetters', letterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `coverLetters/${letterId}`);
  }
}

export function subscribeUserReports(
  userId: string,
  onData: (items: AnalysisReportRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'analysisReports'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as AnalysisReportRecord), id: d.id })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'analysisReports')
  );
}

export async function saveAnalysisReport(
  userId: string,
  report: Omit<AnalysisReportRecord, 'id' | 'userId' | 'createdAt'>
): Promise<string> {
  const id = createDocId('rep');
  const payload: Record<string, unknown> = {
    userId,
    reportType: report.reportType,
    title: clampStr(report.title, 180),
    overallScore: Math.max(0, Math.min(100, Math.round(Number(report.overallScore) || 0))),
    reportData: report.reportData || {},
    createdAt: serverTimestamp(),
  };
  if (report.targetRole) payload.targetRole = clampStr(report.targetRole, 160);
  if (report.companyName) payload.companyName = clampStr(report.companyName, 160);

  try {
    await setDoc(doc(db, 'analysisReports', id), payload);
    await logActivity(userId, `Ran ${report.reportType.replace('_', ' ')}`, 'Analysis', String(payload.title));
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `analysisReports/${id}`);
  }
}

export async function deleteAnalysisReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'analysisReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `analysisReports/${reportId}`);
  }
}

export function subscribeUserInterviews(
  userId: string,
  onData: (items: InterviewSessionRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'interviewSessions'),
    where('userId', '==', userId),
    orderBy('updatedAt', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as InterviewSessionRecord), id: d.id })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'interviewSessions')
  );
}

export async function saveInterviewSession(
  userId: string,
  session: InterviewSessionRecord
): Promise<string> {
  const isNew = !session.id;
  const id = session.id || createDocId('int');
  try {
    if (isNew) {
      await setDoc(doc(db, 'interviewSessions', id), {
        userId,
        category: clampStr(session.category, 100),
        targetRole: clampStr(session.targetRole, 160),
        questions: (session.questions || []).slice(0, 30),
        averageScore: Math.max(0, Math.min(100, Number(session.averageScore) || 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(userId, 'Started mock interview', 'Interview', session.category);
    } else {
      await updateDoc(doc(db, 'interviewSessions', id), {
        questions: (session.questions || []).slice(0, 30),
        averageScore: Math.max(0, Math.min(100, Number(session.averageScore) || 0)),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `interviewSessions/${id}`);
  }
}

export async function deleteInterviewSession(sessionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'interviewSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `interviewSessions/${sessionId}`);
  }
}

export function subscribeUserChats(
  userId: string,
  onData: (items: CareerChatRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'careerChats'),
    where('userId', '==', userId),
    orderBy('updatedAt', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as CareerChatRecord), id: d.id })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'careerChats')
  );
}

export async function saveCareerChat(userId: string, chat: CareerChatRecord): Promise<string> {
  const isNew = !chat.id;
  const id = chat.id || createDocId('chat');
  const payload: Record<string, unknown> = {
    title: clampStr(chat.title || 'Career Strategy Session', 160),
    messages: (chat.messages || []).slice(-120),
    updatedAt: serverTimestamp(),
  };
  if (chat.linkedResumeId) payload.linkedResumeId = clampStr(chat.linkedResumeId, 128);

  try {
    if (isNew) {
      await setDoc(doc(db, 'careerChats', id), {
        ...payload,
        userId,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'careerChats', id), payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `careerChats/${id}`);
  }
}

export function subscribeUserActivity(
  userId: string,
  onData: (items: ActivityLogRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'activityLogs'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ActivityLogRecord), id: d.id })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'activityLogs')
  );
}

export function subscribePublicTemplates(onData: (items: TemplateDefinition[]) => void): () => void {
  return onSnapshot(
    collection(db, 'templates'),
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          category: String(data.category || 'Modern'),
          docType: (data.docType as 'resume' | 'cv' | 'both') || 'resume',
          layout: (data.layout as TemplateDefinition['layout']) || 'modern-split',
          accentColor: String(data.accentColor || '#1D4ED8'),
          isPremium: Boolean(data.isPremium),
          isActive: data.isActive !== false,
          description: String(data.description || ''),
          recommendedFor: [String(data.category || 'All Roles')],
        };
      });
      onData(items);
    },
    (error) => {
      console.warn('Custom template subscription fallback:', error);
      onData([]);
    }
  );
}

export async function adminUpsertTemplate(tpl: TemplateDefinition): Promise<void> {
  const id = clampStr(tpl.id || createDocId('tpl'), 80).replace(/[^a-zA-Z0-9_-]/g, '-');
  try {
    await setDoc(doc(db, 'templates', id), {
      id,
      name: clampStr(tpl.name, 100),
      category: clampStr(tpl.category, 80),
      docType: tpl.docType,
      isPremium: Boolean(tpl.isPremium),
      isActive: Boolean(tpl.isActive),
      layout: clampStr(tpl.layout, 60),
      accentColor: clampStr(tpl.accentColor, 30),
      description: clampStr(tpl.description, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `templates/${id}`);
  }
}

export async function adminDeleteTemplate(templateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `templates/${templateId}`);
  }
}

export async function submitSupportTicket(
  userId: string,
  userEmail: string,
  subject: string,
  category: string,
  message: string
): Promise<string> {
  const id = createDocId('tkt');
  try {
    await setDoc(doc(db, 'supportFeedback', id), {
      userId,
      userEmail: clampStr(userEmail, 254),
      subject: clampStr(subject, 180),
      category: clampStr(category, 60),
      message: clampStr(message, 4000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportFeedback/${id}`);
  }
}

export async function fetchAdminDashboardData() {
  try {
    const [usersSnap, resumesSnap, reportsSnap, ticketsSnap, logsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'resumes'), limit(200))),
      getDocs(query(collection(db, 'analysisReports'), limit(200))),
      getDocs(query(collection(db, 'supportFeedback'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(100))),
    ]);

    return {
      users: usersSnap.docs.map((d) => d.data() as UserProfile),
      resumes: resumesSnap.docs.map((d) => ({ ...(d.data() as ResumeDocument), id: d.id })),
      reports: reportsSnap.docs.map((d) => ({ ...(d.data() as AnalysisReportRecord), id: d.id })),
      tickets: ticketsSnap.docs.map((d) => ({ ...(d.data() as SupportTicketRecord), id: d.id })),
      logs: logsSnap.docs.map((d) => ({ ...(d.data() as ActivityLogRecord), id: d.id })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'adminDashboard');
  }
}

export async function adminUpdateTicket(
  ticketId: string,
  status: 'open' | 'in_review' | 'resolved',
  adminNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportFeedback', ticketId), {
      status,
      adminNote: clampStr(adminNote, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportFeedback/${ticketId}`);
  }
}

export async function deleteAllUserData(userId: string): Promise<void> {
  const collectionsToPurge = [
    'resumes',
    'coverLetters',
    'analysisReports',
    'interviewSessions',
    'careerChats',
    'activityLogs',
    'supportFeedback',
  ];
  for (const colName of collectionsToPurge) {
    try {
      const snap = await getDocs(query(collection(db, colName), where('userId', '==', userId)));
      if (colName === 'resumes') {
        for (const resumeDoc of snap.docs) {
          const versionsSnap = await getDocs(
            query(collection(db, 'resumes', resumeDoc.id, 'versions'), where('userId', '==', userId))
          );
          await Promise.all(versionsSnap.docs.map((v) => deleteDoc(v.ref)));
        }
      }
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colName);
    }
  }
}
