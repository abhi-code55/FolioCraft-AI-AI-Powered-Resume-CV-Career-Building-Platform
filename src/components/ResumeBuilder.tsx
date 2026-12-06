import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Download,
  Eye,
  FilePlus2,
  GripVertical,
  History,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { BUILTIN_TEMPLATES, createEmptyResume } from '../data/templates';
import {
  generateFromMinimalInfo,
  generateSummaryOptions,
  improveResumeText,
  resumeToPlainText,
  suggestSkills,
  uploadAndParseResumeFile,
} from '../services/aiService';
import {
  deleteResumeVersion,
  saveResumeVersion,
  subscribeResumeVersions,
} from '../services/firestoreService';
import { exportResumeToDocx, exportResumeToPdf } from '../services/exportService';
import {
  CertificationRecord,
  CustomSectionRecord,
  CvCategory,
  EducationRecord,
  InternshipRecord,
  ProjectRecord,
  ResumeDocument,
  ResumeVersionRecord,
  SectionKey,
  SkillCategory,
  SkillItem,
  WorkExperienceRecord,
} from '../types/resume';
import { ResumePreview } from './ResumePreview';

interface ResumeBuilderProps {
  resume: ResumeDocument;
  userId?: string;
  onChangeResume: (updated: ResumeDocument) => void;
  onSave: (docToSave: ResumeDocument) => Promise<string | void>;
  saving: boolean;
  aiConfigured: boolean;
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onOpenTemplates: () => void;
}

const CV_CATEGORIES: CvCategory[] = [
  'Academic CV',
  'Research CV',
  'Professional CV',
  'International CV',
  'Medical CV',
  'Teaching CV',
  'PhD Application CV',
  'Scholarship CV',
  'Internship CV',
  'Government Job CV',
  'Corporate CV',
];

const SKILL_CATEGORIES: SkillCategory[] = [
  'Technical Skills',
  'Programming Languages',
  'Frameworks',
  'Tools',
  'Data Analysis',
  'Cloud',
  'AI & Machine Learning',
  'Soft Skills',
  'Communication',
  'Leadership',
  'Management',
  'Industry-Specific',
];

const SECTION_LABELS: Record<SectionKey, string> = {
  summary: 'Professional Summary',
  workExperience: 'Work Experience',
  internships: 'Internship Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
  certifications: 'Certifications',
  customSections: 'Custom & Optional Sections',
};

const CUSTOM_SECTION_TYPES: CustomSectionRecord['sectionType'][] = [
  'Awards',
  'Achievements',
  'Publications',
  'Research',
  'Hackathons',
  'Technical Events',
  'Seminars',
  'Conferences',
  'Volunteering',
  'Extracurricular',
  'Leadership',
  'Languages',
  'Interests',
  'Hobbies',
  'Memberships',
  'Patents',
  'Teaching Experience',
  'Grants & Scholarships',
  'References',
  'Custom',
];

export const ResumeBuilder: React.FC<ResumeBuilderProps> = ({
  resume,
  userId,
  onChangeResume,
  onSave,
  saving,
  aiConfigured,
  isSignedIn,
  onRequestSignIn,
  onOpenTemplates,
}) => {
  const [activeSectionTab, setActiveSectionTab] = useState<
    'personal' | 'summary' | 'experience' | 'internships' | 'projects' | 'education' | 'skills' | 'more' | 'design'
  >('personal');
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const [zoom, setZoom] = useState(82);
  const [history, setHistory] = useState<ResumeDocument[]>([]);
  const [future, setFuture] = useState<ResumeDocument[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  // Modals / Drawers
  const [showMinimalModal, setShowMinimalModal] = useState(false);
  const [minimalForm, setMinimalForm] = useState({
    name: '',
    targetJob: '',
    careerGoal: '',
    education: '',
    skills: '',
    projects: '',
    experience: '',
  });

  const [summaryOptions, setSummaryOptions] = useState<{ label: string; text: string }[]>([]);
  const [summaryConfig, setSummaryConfig] = useState({
    style: 'Experienced Professional',
    tone: 'Confident & Clear',
    length: 'Concise (3-4 sentences)',
  });

  const [diffProposal, setDiffProposal] = useState<{
    title: string;
    original: string;
    improved: string;
    bullets: string[];
    notes: string;
    onAccept: (val: string, bullets: string[]) => void;
  } | null>(null);

  const [skillInput, setSkillInput] = useState({
    name: '',
    category: 'Technical Skills' as SkillCategory,
    level: 'Intermediate' as SkillItem['level'],
  });
  const [skillSuggestions, setSkillSuggestions] = useState<{ name: string; category: string; reason: string }[]>([]);
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);

  // Version History state
  const [versions, setVersions] = useState<ResumeVersionRecord[]>([]);
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [versionPreviewMode, setVersionPreviewMode] = useState<'diff' | 'preview'>('diff');
  const [versionLabelInput, setVersionLabelInput] = useState('');
  const [versionNoteInput, setVersionNoteInput] = useState('');
  const [versionBusy, setVersionBusy] = useState(false);
  const [backupBeforeRevert, setBackupBeforeRevert] = useState(true);
  const [confirmRevertId, setConfirmRevertId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushUpdate = (next: ResumeDocument) => {
    setHistory((prev) => [...prev.slice(-24), resume]);
    setFuture([]);
    onChangeResume(next);
  };

  const handleUndo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [resume, ...f]);
    onChangeResume(prev);
  };

  const handleRedo = () => {
    if (!future.length) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h, resume]);
    onChangeResume(next);
  };

  // Subscribe to Firestore resume versions for active document
  useEffect(() => {
    if (!isSignedIn || !userId || !resume.id) {
      setVersions([]);
      setSelectedVersionId('');
      return;
    }
    const unsub = subscribeResumeVersions(userId, resume.id, (items) => {
      setVersions(items);
      setSelectedVersionId((prev) =>
        prev && items.some((v) => v.id === prev) ? prev : items[0]?.id || ''
      );
    });
    return () => unsub();
  }, [isSignedIn, userId, resume.id]);

  // Debounced autosave when signed in & document already exists or has meaningful title/name
  useEffect(() => {
    if (!isSignedIn || (!resume.id && !resume.personalInfo.fullName.trim())) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      void onSave(resume);
    }, 2400);
    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume, isSignedIn]);

  const handleManualSave = async () => {
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setErrorMsg('');
    await onSave(resume);
    setStatusMsg('Saved to workspace');
    setTimeout(() => setStatusMsg(''), 2500);
  };

  const nextVersionNumber = versions.length
    ? Math.max(...versions.map((v) => v.versionNumber || 0)) + 1
    : 1;

  const formatVersionDate = (ts: unknown): string => {
    if (!ts) return 'Just now';
    try {
      if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
        return (ts as { toDate: () => Date }).toDate().toLocaleString([], {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
      if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
        return new Date(Number((ts as { seconds: number }).seconds || 0) * 1000).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    } catch {
      return 'Saved snapshot';
    }
    return 'Saved snapshot';
  };

  const handleOpenVersionHistory = () => {
    setConfirmRevertId(null);
    setErrorMsg('');
    setShowVersionModal(true);
  };

  const handleSaveVersionSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !userId) {
      onRequestSignIn();
      return;
    }
    setVersionBusy(true);
    setErrorMsg('');
    try {
      let targetResumeId = resume.id;
      if (!targetResumeId) {
        const savedId = await onSave(resume);
        if (!savedId) {
          throw new Error('Could not persist resume document before saving version.');
        }
        targetResumeId = savedId;
      } else {
        await onSave(resume);
      }

      const vNum = nextVersionNumber;
      const cleanLabel = (
        versionLabelInput.trim() || `v${vNum} — ${resume.title || 'Untitled Resume'}`
      ).slice(0, 160);
      const cleanNote = versionNoteInput.trim().slice(0, 400) || undefined;

      const verId = await saveResumeVersion(
        userId,
        targetResumeId,
        vNum,
        cleanLabel,
        { ...resume, id: targetResumeId, userId },
        cleanNote
      );
      setVersionLabelInput('');
      setVersionNoteInput('');
      setSelectedVersionId(verId);
      setStatusMsg(`Saved version snapshot v${vNum}: ${cleanLabel}`);
      setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save version snapshot.');
    } finally {
      setVersionBusy(false);
    }
  };

  const handleDeleteVersion = async (ver: ResumeVersionRecord) => {
    if (!resume.id) return;
    setVersionBusy(true);
    setErrorMsg('');
    try {
      await deleteResumeVersion(resume.id, ver.id);
      if (confirmRevertId === ver.id) setConfirmRevertId(null);
      setStatusMsg(`Removed version v${ver.versionNumber}.`);
      setTimeout(() => setStatusMsg(''), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete version.');
    } finally {
      setVersionBusy(false);
    }
  };

  const handleRevertToVersion = async (ver: ResumeVersionRecord) => {
    if (!isSignedIn || !userId) {
      onRequestSignIn();
      return;
    }
    setVersionBusy(true);
    setErrorMsg('');
    try {
      if (backupBeforeRevert && resume.id) {
        const backupNum = nextVersionNumber;
        await saveResumeVersion(
          userId,
          resume.id,
          backupNum,
          `Auto-backup before reverting to v${ver.versionNumber}`,
          resume,
          'Automatic safety snapshot before restoring an earlier version'
        );
      }

      const snap = ver.snapshot;
      const fallbackBase = createEmptyResume(userId, snap.docType || resume.docType);
      const restored: ResumeDocument = {
        ...fallbackBase,
        ...snap,
        id: resume.id,
        userId,
        personalInfo: {
          ...fallbackBase.personalInfo,
          ...(snap.personalInfo || {}),
        },
        themeConfig: {
          ...fallbackBase.themeConfig,
          ...(snap.themeConfig || {}),
        },
        education: Array.isArray(snap.education) ? snap.education : [],
        workExperience: Array.isArray(snap.workExperience) ? snap.workExperience : [],
        internships: Array.isArray(snap.internships) ? snap.internships : [],
        projects: Array.isArray(snap.projects) ? snap.projects : [],
        skills: Array.isArray(snap.skills) ? snap.skills : [],
        certifications: Array.isArray(snap.certifications) ? snap.certifications : [],
        customSections: Array.isArray(snap.customSections) ? snap.customSections : [],
        sectionOrder:
          Array.isArray(snap.sectionOrder) && snap.sectionOrder.length > 0
            ? snap.sectionOrder
            : fallbackBase.sectionOrder,
      };

      pushUpdate(restored);
      await onSave(restored);
      setConfirmRevertId(null);
      setShowVersionModal(false);
      setStatusMsg(`Reverted to v${ver.versionNumber} (${ver.label}). Use Undo anytime if needed.`);
      setTimeout(() => setStatusMsg(''), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to revert to selected version.');
    } finally {
      setVersionBusy(false);
    }
  };

  const selectedVersion = versions.find((v) => v.id === selectedVersionId) || versions[0] || null;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiBusy(true);
    setErrorMsg('');
    try {
      const parsed = await uploadAndParseResumeFile(file);
      const s = parsed.structured as Record<string, unknown> | null;
      if (!s) {
        pushUpdate({
          ...resume,
          summary: parsed.extractedText.slice(0, 4500),
        });
        setStatusMsg(`Imported raw text from ${parsed.fileName} (AI parsing unavailable in Demo Mode).`);
      } else {
        const pi = (s.personalInfo || {}) as Record<string, string>;
        const rawExp = (Array.isArray(s.workExperience) ? s.workExperience : []) as Record<string, unknown>[];
        const rawEdu = (Array.isArray(s.education) ? s.education : []) as Record<string, unknown>[];
        const rawProj = (Array.isArray(s.projects) ? s.projects : []) as Record<string, unknown>[];
        const rawSkills = (Array.isArray(s.skills) ? s.skills : []) as string[];
        const rawCerts = (Array.isArray(s.certifications) ? s.certifications : []) as Record<string, string>[];

        pushUpdate({
          ...resume,
          title: resume.title.startsWith('Untitled') && pi.fullName ? `${pi.fullName} — Imported` : resume.title,
          personalInfo: {
            ...resume.personalInfo,
            fullName: pi.fullName || resume.personalInfo.fullName,
            professionalTitle: pi.professionalTitle || resume.personalInfo.professionalTitle,
            email: pi.email || resume.personalInfo.email,
            phone: pi.phone || resume.personalInfo.phone,
            city: pi.city || resume.personalInfo.city,
            state: pi.state || resume.personalInfo.state,
            country: pi.country || resume.personalInfo.country,
            linkedin: pi.linkedin || resume.personalInfo.linkedin,
            github: pi.github || resume.personalInfo.github,
            portfolio: pi.portfolio || resume.personalInfo.portfolio,
          },
          summary: typeof s.summary === 'string' && s.summary ? s.summary : resume.summary,
          workExperience: rawExp.length
            ? rawExp.map((w, idx) => ({
                id: `imp-exp-${Date.now()}-${idx}`,
                company: String(w.company || ''),
                jobTitle: String(w.jobTitle || ''),
                location: String(w.location || ''),
                employmentType: 'Full-time',
                startDate: String(w.startDate || ''),
                endDate: String(w.endDate || ''),
                current: String(w.endDate || '').toLowerCase().includes('present'),
                responsibilities: Array.isArray(w.responsibilities) ? w.responsibilities.map(String) : [],
                achievements: [],
                skillsUsed: '',
                projects: '',
                impact: '',
              }))
            : resume.workExperience,
          education: rawEdu.length
            ? rawEdu.map((ed, idx) => ({
                id: `imp-edu-${Date.now()}-${idx}`,
                institution: String(ed.institution || ''),
                degree: String(ed.degree || ''),
                course: '',
                major: String(ed.major || ''),
                specialization: '',
                level: 'Undergraduate',
                startDate: String(ed.startDate || ''),
                endDate: String(ed.endDate || ''),
                graduationYear: String(ed.endDate || ''),
                gpa: String(ed.gpa || ''),
                percentage: '',
                achievements: '',
                coursework: '',
                description: '',
              }))
            : resume.education,
          projects: rawProj.length
            ? rawProj.map((pr, idx) => ({
                id: `imp-proj-${Date.now()}-${idx}`,
                name: String(pr.name || ''),
                projectType: 'Personal',
                role: '',
                duration: '',
                teamInfo: '',
                technologies: String(pr.technologies || ''),
                skills: '',
                githubUrl: '',
                liveDemoUrl: '',
                description: String(pr.description || ''),
                achievements: Array.isArray(pr.achievements) ? pr.achievements.map(String) : [],
              }))
            : resume.projects,
          skills: rawSkills.length
            ? rawSkills.map((sk, idx) => ({
                id: `imp-sk-${Date.now()}-${idx}`,
                name: String(sk),
                category: 'Technical Skills',
                level: 'Intermediate',
              }))
            : resume.skills,
          certifications: rawCerts.length
            ? rawCerts.map((c, idx) => ({
                id: `imp-cert-${Date.now()}-${idx}`,
                name: c.name || '',
                issuer: c.issuer || '',
                issueDate: c.issueDate || '',
                expirationDate: '',
                certificateId: '',
                certificateUrl: '',
                description: '',
              }))
            : resume.certifications,
        });
        setStatusMsg(`Parsed and imported ${parsed.fileName}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse uploaded file.');
    } finally {
      setAiBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerateMinimal = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiBusy(true);
    setErrorMsg('');
    try {
      const draft = await generateFromMinimalInfo({
        ...minimalForm,
        docType: resume.docType,
      });
      const base = createEmptyResume(resume.userId, resume.docType);
      const rawExp = (Array.isArray(draft.workExperience) ? draft.workExperience : []) as Record<string, unknown>[];
      const rawEdu = (Array.isArray(draft.education) ? draft.education : []) as Record<string, unknown>[];
      const rawProj = (Array.isArray(draft.projects) ? draft.projects : []) as Record<string, unknown>[];
      const rawSkills = (Array.isArray(draft.skills) ? draft.skills : []) as Record<string, string>[];

      pushUpdate({
        ...base,
        id: resume.id,
        title: minimalForm.targetJob ? `${minimalForm.name || 'My'} — ${minimalForm.targetJob}` : resume.title,
        templateId: resume.templateId,
        targetJobTitle: minimalForm.targetJob,
        personalInfo: {
          ...resume.personalInfo,
          fullName: minimalForm.name || resume.personalInfo.fullName,
          professionalTitle: String(draft.professionalTitle || minimalForm.targetJob || ''),
        },
        summary: String(draft.summary || ''),
        workExperience: rawExp.map((w, i) => ({
          id: `min-exp-${Date.now()}-${i}`,
          company: String(w.company || ''),
          jobTitle: String(w.jobTitle || ''),
          location: '',
          employmentType: 'Full-time',
          startDate: '',
          endDate: '',
          current: false,
          responsibilities: Array.isArray(w.responsibilities) ? w.responsibilities.map(String) : [],
          achievements: [],
          skillsUsed: '',
          projects: '',
          impact: '',
        })),
        projects: rawProj.map((pr, i) => ({
          id: `min-proj-${Date.now()}-${i}`,
          name: String(pr.name || ''),
          projectType: 'Personal',
          role: '',
          duration: '',
          teamInfo: '',
          technologies: String(pr.technologies || ''),
          skills: '',
          githubUrl: '',
          liveDemoUrl: '',
          description: String(pr.description || ''),
          achievements: Array.isArray(pr.achievements) ? pr.achievements.map(String) : [],
        })),
        education: rawEdu.map((ed, i) => ({
          id: `min-edu-${Date.now()}-${i}`,
          institution: String(ed.institution || ''),
          degree: String(ed.degree || ''),
          course: '',
          major: '',
          specialization: '',
          level: 'Undergraduate',
          startDate: '',
          endDate: '',
          graduationYear: String(ed.graduationYear || ''),
          gpa: '',
          percentage: '',
          achievements: '',
          coursework: '',
          description: '',
        })),
        skills: rawSkills.map((sk, i) => ({
          id: `min-sk-${Date.now()}-${i}`,
          name: sk.name || '',
          category: (SKILL_CATEGORIES.includes(sk.category as SkillCategory) ? sk.category : 'Technical Skills') as SkillCategory,
          level: 'Intermediate',
        })),
      });
      setShowMinimalModal(false);
      setStatusMsg('Editable draft generated from your facts. Review and refine each section.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate draft.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateSummary = async () => {
    setAiBusy(true);
    setErrorMsg('');
    try {
      const res = await generateSummaryOptions({
        currentSummary: resume.summary,
        targetRole: resume.targetJobTitle || resume.personalInfo.professionalTitle,
        style: summaryConfig.style,
        tone: summaryConfig.tone,
        length: summaryConfig.length,
        resumeContext: {
          personalInfo: resume.personalInfo,
          workExperience: resume.workExperience,
          projects: resume.projects,
          skills: resume.skills,
          education: resume.education,
        },
      });
      setSummaryOptions(res.options || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate summary options.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleImproveWithDiff = async (
    title: string,
    original: string,
    contextType: string,
    onAccept: (val: string, bullets: string[]) => void
  ) => {
    if (!original.trim()) {
      setErrorMsg('Enter some details first so AI can improve your actual text without inventing facts.');
      return;
    }
    setAiBusy(true);
    setErrorMsg('');
    try {
      const res = await improveResumeText({
        originalText: original,
        contextType,
        style: 'Professional',
      });
      setDiffProposal({
        title,
        original,
        improved: res.improvedText || '',
        bullets: res.bulletPoints || [],
        notes: res.verificationNotes || 'Verify any bracketed placeholders before accepting.',
        onAccept,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to improve text.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSuggestSkills = async () => {
    setAiBusy(true);
    setErrorMsg('');
    try {
      const res = await suggestSkills({
        targetRole: resume.targetJobTitle || resume.personalInfo.professionalTitle || 'Software Engineer',
        existingSkills: resume.skills.map((s) => s.name),
      });
      setSkillSuggestions(res.suggestions || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to suggest skills.');
    } finally {
      setAiBusy(false);
    }
  };

  const moveSectionOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= resume.sectionOrder.length) return;
    const nextOrder = [...resume.sectionOrder];
    const [removed] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, removed);
    pushUpdate({ ...resume, sectionOrder: nextOrder });
  };

  const handleDropSection = (dropIdx: number) => {
    if (dragSectionIdx === null || dragSectionIdx === dropIdx) return;
    const nextOrder = [...resume.sectionOrder];
    const [removed] = nextOrder.splice(dragSectionIdx, 1);
    nextOrder.splice(dropIdx, 0, removed);
    setDragSectionIdx(null);
    pushUpdate({ ...resume, sectionOrder: nextOrder });
  };

  const tabs = [
    { id: 'personal', label: 'Personal' },
    { id: 'summary', label: 'Summary' },
    { id: 'experience', label: 'Experience' },
    { id: 'internships', label: 'Internships' },
    { id: 'projects', label: 'Projects' },
    { id: 'education', label: 'Education' },
    { id: 'skills', label: 'Skills' },
    { id: 'more', label: 'Sections' },
    { id: 'design', label: 'Design' },
  ] as const;

  return (
    <div className="space-y-4">
      {/* Builder Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <input
            type="text"
            value={resume.title}
            onChange={(e) => pushUpdate({ ...resume, title: e.target.value })}
            aria-label="Document Title"
            className="text-base font-semibold bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none px-1 py-0.5 text-slate-900 dark:text-white min-w-[200px]"
          />
          <select
            value={resume.docType}
            onChange={(e) => {
              const docType = e.target.value as 'resume' | 'cv';
              pushUpdate({
                ...resume,
                docType,
                cvCategory: docType === 'cv' ? resume.cvCategory || 'Academic CV' : undefined,
              });
            }}
            className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="resume">Resume</option>
            <option value="cv">Academic / Pro CV</option>
          </select>

          {resume.docType === 'cv' && (
            <select
              value={resume.cvCategory || 'Academic CV'}
              onChange={(e) => pushUpdate({ ...resume, cvCategory: e.target.value as CvCategory })}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              {CV_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={aiBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import PDF/DOCX
          </button>
          <button
            type="button"
            onClick={() => setShowMinimalModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Quick-Start AI
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!history.length}
            title="Undo"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!future.length}
            title="Redo"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => exportResumeToPdf(resume)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => void exportResumeToDocx(resume)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            DOCX
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>

          <button
            type="button"
            onClick={handleOpenVersionHistory}
            title="Save, view, and revert resume versions"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5" />
            Versions{versions.length > 0 ? ` (${versions.length})` : ''}
          </button>

          <button
            type="button"
            onClick={() => void handleManualSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Notices */}
      {!aiConfigured && (
        <div className="px-4 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          Demo / Manual Mode: GEMINI_API_KEY is not configured on the server. Full document editing, templates, Firestore saving, and PDF/DOCX exports remain active.
        </div>
      )}
      {statusMsg && (
        <div className="px-4 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Mobile Edit / Preview Toggle */}
      <div className="lg:hidden flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => setMobileView('edit')}
          className={`flex-1 py-2 text-xs font-semibold rounded-md ${mobileView === 'edit' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
        >
          Edit Content
        </button>
        <button
          type="button"
          onClick={() => setMobileView('preview')}
          className={`flex-1 py-2 text-xs font-semibold rounded-md ${mobileView === 'preview' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
        >
          Live Preview
        </button>
      </div>

      {/* Split-Pane Editor & Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Editor Pane */}
        <div className={`lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden ${mobileView === 'preview' ? 'hidden lg:block' : ''}`}>
          {/* Section Tabs */}
          <div className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 px-3 pt-2 gap-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSectionTab(t.id)}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeSectionTab === t.id
                    ? 'border-blue-700 text-blue-700 dark:text-blue-400'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-5 max-h-[760px] overflow-y-auto">
            {activeSectionTab === 'personal' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FieldInput
                    label="Full Name"
                    value={resume.personalInfo.fullName}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, fullName: v } })}
                    placeholder="Maya Lin Patel"
                  />
                  <FieldInput
                    label="Professional Title"
                    value={resume.personalInfo.professionalTitle}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, professionalTitle: v } })}
                    placeholder="Senior Software Engineer"
                  />
                  <FieldInput
                    label="Email Address"
                    type="email"
                    value={resume.personalInfo.email}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, email: v } })}
                    placeholder="maya@example.com"
                  />
                  <FieldInput
                    label="Phone Number"
                    value={resume.personalInfo.phone}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, phone: v } })}
                    placeholder="+1 (415) 555-0192"
                  />
                  <FieldInput
                    label="City"
                    value={resume.personalInfo.city}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, city: v } })}
                  />
                  <FieldInput
                    label="State / Province"
                    value={resume.personalInfo.state}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, state: v } })}
                  />
                  <FieldInput
                    label="Country"
                    value={resume.personalInfo.country}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, country: v } })}
                  />
                  <FieldInput
                    label="Target Job Title"
                    value={resume.targetJobTitle || ''}
                    onChange={(v) => pushUpdate({ ...resume, targetJobTitle: v })}
                    placeholder="Used for AI tailoring"
                  />
                  <FieldInput
                    label="LinkedIn URL"
                    value={resume.personalInfo.linkedin}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, linkedin: v } })}
                  />
                  <FieldInput
                    label="GitHub URL"
                    value={resume.personalInfo.github}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, github: v } })}
                  />
                  <FieldInput
                    label="Portfolio URL"
                    value={resume.personalInfo.portfolio}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, portfolio: v } })}
                  />
                  <FieldInput
                    label="Personal Website / Other Link"
                    value={resume.personalInfo.website}
                    onChange={(v) => pushUpdate({ ...resume, personalInfo: { ...resume.personalInfo, website: v } })}
                  />
                </div>
              </div>
            )}

            {activeSectionTab === 'summary' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Professional Summary</h3>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() =>
                      void handleImproveWithDiff('Improve Summary', resume.summary, 'professional summary', (val) =>
                        pushUpdate({ ...resume, summary: val })
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Polish & Grammar
                  </button>
                </div>

                <textarea
                  rows={5}
                  value={resume.summary}
                  onChange={(e) => pushUpdate({ ...resume, summary: e.target.value })}
                  placeholder="Write a concise 3–4 sentence overview of your core skills, domain experience, and measurable impact..."
                  className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">AI Summary Generator</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={summaryConfig.style}
                      onChange={(e) => setSummaryConfig({ ...summaryConfig, style: e.target.value })}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option>Entry-level</option>
                      <option>Experienced Professional</option>
                      <option>Technical</option>
                      <option>Industry-Specific</option>
                      <option>Job-Specific</option>
                      <option>Academic</option>
                    </select>
                    <select
                      value={summaryConfig.tone}
                      onChange={(e) => setSummaryConfig({ ...summaryConfig, tone: e.target.value })}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option>Confident & Clear</option>
                      <option>Executive</option>
                      <option>Technical Precision</option>
                      <option>Formal Academic</option>
                    </select>
                    <select
                      value={summaryConfig.length}
                      onChange={(e) => setSummaryConfig({ ...summaryConfig, length: e.target.value })}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option>Short (2 sentences)</option>
                      <option>Concise (3-4 sentences)</option>
                      <option>Long (5-6 sentences)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleGenerateSummary()}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
                  >
                    {aiBusy ? 'Generating...' : 'Generate Summary Options'}
                  </button>

                  {summaryOptions.length > 0 && (
                    <div className="space-y-2 pt-2">
                      {summaryOptions.map((opt, idx) => (
                        <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">{opt.label}</span>
                            <button
                              type="button"
                              onClick={() => pushUpdate({ ...resume, summary: opt.text })}
                              className="text-xs font-semibold text-slate-900 dark:text-white hover:underline"
                            >
                              Apply Summary
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{opt.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeSectionTab === 'experience' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Work Experience ({resume.workExperience.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const next: WorkExperienceRecord = {
                        id: `exp-${Date.now()}`,
                        company: '',
                        jobTitle: '',
                        location: '',
                        employmentType: 'Full-time',
                        startDate: '',
                        endDate: '',
                        current: false,
                        responsibilities: [''],
                        achievements: [],
                        skillsUsed: '',
                        projects: '',
                        impact: '',
                      };
                      pushUpdate({ ...resume, workExperience: [...resume.workExperience, next] });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Role
                  </button>
                </div>

                {resume.workExperience.map((exp, idx) => (
                  <div key={exp.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-500">Role {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.filter((w) => w.id !== exp.id),
                          })
                        }
                        className="text-red-600 hover:text-red-700 text-xs inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FieldInput
                        label="Job Title"
                        value={exp.jobTitle}
                        onChange={(v) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, jobTitle: v } : w)),
                          })
                        }
                      />
                      <FieldInput
                        label="Company Name"
                        value={exp.company}
                        onChange={(v) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, company: v } : w)),
                          })
                        }
                      />
                      <FieldInput
                        label="Location"
                        value={exp.location}
                        onChange={(v) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, location: v } : w)),
                          })
                        }
                      />
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Employment Type</label>
                        <select
                          value={exp.employmentType}
                          onChange={(e) =>
                            pushUpdate({
                              ...resume,
                              workExperience: resume.workExperience.map((w) =>
                                w.id === exp.id ? { ...w, employmentType: e.target.value as WorkExperienceRecord['employmentType'] } : w
                              ),
                            })
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option>Full-time</option>
                          <option>Part-time</option>
                          <option>Contract</option>
                          <option>Freelance</option>
                          <option>Remote</option>
                          <option>Hybrid</option>
                        </select>
                      </div>
                      <FieldInput
                        label="Start Date (YYYY-MM)"
                        value={exp.startDate}
                        onChange={(v) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, startDate: v } : w)),
                          })
                        }
                      />
                      <div className="space-y-1">
                        <FieldInput
                          label="End Date"
                          value={exp.current ? 'Present' : exp.endDate}
                          disabled={exp.current}
                          onChange={(v) =>
                            pushUpdate({
                              ...resume,
                              workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, endDate: v } : w)),
                            })
                          }
                        />
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={exp.current}
                            onChange={(e) =>
                              pushUpdate({
                                ...resume,
                                workExperience: resume.workExperience.map((w) =>
                                  w.id === exp.id ? { ...w, current: e.target.checked, endDate: e.target.checked ? 'Present' : '' } : w
                                ),
                              })
                            }
                          />
                          Currently working here
                        </label>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Responsibilities & Achievements (one bullet per line)
                        </label>
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() =>
                            void handleImproveWithDiff(
                              `Improve Bullets — ${exp.jobTitle || 'Role'}`,
                              [...exp.responsibilities, ...exp.achievements].join('\n'),
                              'work experience bullet points',
                              (val, bullets) => {
                                const nextBullets = bullets.length ? bullets : val.split('\n').map((s) => s.replace(/^[-•]\s*/, '').trim()).filter(Boolean);
                                pushUpdate({
                                  ...resume,
                                  workExperience: resume.workExperience.map((w) =>
                                    w.id === exp.id ? { ...w, responsibilities: nextBullets, achievements: [] } : w
                                  ),
                                });
                              }
                            )
                          }
                          className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> AI Action Verbs & ATS Rewrite
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        value={[...exp.responsibilities, ...exp.achievements].join('\n')}
                        onChange={(e) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) =>
                              w.id === exp.id ? { ...w, responsibilities: e.target.value.split('\n'), achievements: [] } : w
                            ),
                          })
                        }
                        placeholder="Led migration of..."
                        className="w-full p-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FieldInput
                        label="Skills Used"
                        value={exp.skillsUsed}
                        onChange={(v) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, skillsUsed: v } : w)),
                          })
                        }
                      />
                      <FieldInput
                        label="Measurable Impact"
                        value={exp.impact}
                        onChange={(v) =>
                          pushUpdate({
                            ...resume,
                            workExperience: resume.workExperience.map((w) => (w.id === exp.id ? { ...w, impact: v } : w)),
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeSectionTab === 'internships' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Internships ({resume.internships.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const next: InternshipRecord = {
                        id: `int-${Date.now()}`,
                        company: '',
                        role: '',
                        duration: '',
                        startDate: '',
                        endDate: '',
                        responsibilities: [''],
                        projectWork: '',
                        toolsUsed: '',
                        skills: '',
                        achievements: '',
                        certificateDetails: '',
                      };
                      pushUpdate({ ...resume, internships: [...resume.internships, next] });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Internship
                  </button>
                </div>
                {resume.internships.map((intern) => (
                  <div key={intern.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => pushUpdate({ ...resume, internships: resume.internships.filter((i) => i.id !== intern.id) })}
                        className="text-xs text-red-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FieldInput label="Company" value={intern.company} onChange={(v) => pushUpdate({ ...resume, internships: resume.internships.map((i) => (i.id === intern.id ? { ...i, company: v } : i)) })} />
                      <FieldInput label="Internship Role" value={intern.role} onChange={(v) => pushUpdate({ ...resume, internships: resume.internships.map((i) => (i.id === intern.id ? { ...i, role: v } : i)) })} />
                      <FieldInput label="Start Date" value={intern.startDate} onChange={(v) => pushUpdate({ ...resume, internships: resume.internships.map((i) => (i.id === intern.id ? { ...i, startDate: v } : i)) })} />
                      <FieldInput label="End Date" value={intern.endDate} onChange={(v) => pushUpdate({ ...resume, internships: resume.internships.map((i) => (i.id === intern.id ? { ...i, endDate: v } : i)) })} />
                      <FieldInput label="Project Work" value={intern.projectWork} onChange={(v) => pushUpdate({ ...resume, internships: resume.internships.map((i) => (i.id === intern.id ? { ...i, projectWork: v } : i)) })} />
                      <FieldInput label="Tools Used" value={intern.toolsUsed} onChange={(v) => pushUpdate({ ...resume, internships: resume.internships.map((i) => (i.id === intern.id ? { ...i, toolsUsed: v } : i)) })} />
                    </div>
                    <textarea
                      rows={3}
                      value={intern.responsibilities.join('\n')}
                      onChange={(e) =>
                        pushUpdate({
                          ...resume,
                          internships: resume.internships.map((i) =>
                            i.id === intern.id ? { ...i, responsibilities: e.target.value.split('\n') } : i
                          ),
                        })
                      }
                      placeholder="Internship responsibilities (one per line)"
                      className="w-full p-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                ))}
              </div>
            )}

            {activeSectionTab === 'projects' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Projects ({resume.projects.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const next: ProjectRecord = {
                        id: `proj-${Date.now()}`,
                        name: '',
                        projectType: 'Personal',
                        role: '',
                        duration: '',
                        teamInfo: '',
                        technologies: '',
                        skills: '',
                        githubUrl: '',
                        liveDemoUrl: '',
                        description: '',
                        achievements: [],
                      };
                      pushUpdate({ ...resume, projects: [...resume.projects, next] });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Project
                  </button>
                </div>

                {resume.projects.map((proj) => (
                  <div key={proj.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex justify-between items-center">
                      <select
                        value={proj.projectType}
                        onChange={(e) =>
                          pushUpdate({
                            ...resume,
                            projects: resume.projects.map((p) =>
                              p.id === proj.id ? { ...p, projectType: e.target.value as ProjectRecord['projectType'] } : p
                            ),
                          })
                        }
                        className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option>Personal</option>
                        <option>Academic</option>
                        <option>Professional</option>
                        <option>Open-source</option>
                        <option>Hackathon</option>
                        <option>Research</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => pushUpdate({ ...resume, projects: resume.projects.filter((p) => p.id !== proj.id) })}
                        className="text-xs text-red-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FieldInput label="Project Name" value={proj.name} onChange={(v) => pushUpdate({ ...resume, projects: resume.projects.map((p) => (p.id === proj.id ? { ...p, name: v } : p)) })} />
                      <FieldInput label="Technologies" value={proj.technologies} onChange={(v) => pushUpdate({ ...resume, projects: resume.projects.map((p) => (p.id === proj.id ? { ...p, technologies: v } : p)) })} />
                      <FieldInput label="GitHub URL" value={proj.githubUrl} onChange={(v) => pushUpdate({ ...resume, projects: resume.projects.map((p) => (p.id === proj.id ? { ...p, githubUrl: v } : p)) })} />
                      <FieldInput label="Live Demo URL" value={proj.liveDemoUrl} onChange={(v) => pushUpdate({ ...resume, projects: resume.projects.map((p) => (p.id === proj.id ? { ...p, liveDemoUrl: v } : p)) })} />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Description & Technical Summary</label>
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() =>
                            void handleImproveWithDiff(
                              `Improve Project — ${proj.name || 'Project'}`,
                              `${proj.description}\n${proj.achievements.join('\n')}`.trim(),
                              'technical project description',
                              (val, bullets) =>
                                pushUpdate({
                                  ...resume,
                                  projects: resume.projects.map((p) =>
                                    p.id === proj.id ? { ...p, description: val, achievements: bullets } : p
                                  ),
                                })
                            )
                          }
                          className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> AI Technical Polish
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={proj.description}
                        onChange={(e) =>
                          pushUpdate({
                            ...resume,
                            projects: resume.projects.map((p) => (p.id === proj.id ? { ...p, description: e.target.value } : p)),
                          })
                        }
                        className="w-full p-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeSectionTab === 'education' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Education ({resume.education.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const next: EducationRecord = {
                        id: `edu-${Date.now()}`,
                        institution: '',
                        degree: '',
                        course: '',
                        major: '',
                        specialization: '',
                        level: 'Undergraduate',
                        startDate: '',
                        endDate: '',
                        graduationYear: '',
                        gpa: '',
                        percentage: '',
                        achievements: '',
                        coursework: '',
                        description: '',
                      };
                      pushUpdate({ ...resume, education: [...resume.education, next] });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Education
                  </button>
                </div>

                {resume.education.map((edu) => (
                  <div key={edu.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex justify-between items-center">
                      <select
                        value={edu.level}
                        onChange={(e) =>
                          pushUpdate({
                            ...resume,
                            education: resume.education.map((ed) =>
                              ed.id === edu.id ? { ...ed, level: e.target.value as EducationRecord['level'] } : ed
                            ),
                          })
                        }
                        className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option>School</option>
                        <option>Diploma</option>
                        <option>Undergraduate</option>
                        <option>Postgraduate</option>
                        <option>PhD</option>
                        <option>Certification</option>
                        <option>Other</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => pushUpdate({ ...resume, education: resume.education.filter((ed) => ed.id !== edu.id) })}
                        className="text-xs text-red-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FieldInput label="Institution Name" value={edu.institution} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, institution: v } : ed)) })} />
                      <FieldInput label="Degree" value={edu.degree} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, degree: v } : ed)) })} />
                      <FieldInput label="Major / Field" value={edu.major} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, major: v } : ed)) })} />
                      <FieldInput label="Graduation Year / End Date" value={edu.graduationYear || edu.endDate} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, graduationYear: v, endDate: v } : ed)) })} />
                      <FieldInput label="GPA / Percentage" value={edu.gpa || edu.percentage} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, gpa: v } : ed)) })} />
                      <FieldInput label="Relevant Coursework" value={edu.coursework} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, coursework: v } : ed)) })} />
                    </div>
                    <FieldInput label="Academic Achievements" value={edu.achievements} onChange={(v) => pushUpdate({ ...resume, education: resume.education.map((ed) => (ed.id === edu.id ? { ...ed, achievements: v } : ed)) })} />
                  </div>
                ))}
              </div>
            )}

            {activeSectionTab === 'skills' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Skills ({resume.skills.length})</h3>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={() => void handleSuggestSkills()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-700 dark:text-blue-400"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> AI Role Skill Suggestions
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={skillInput.name}
                    onChange={(e) => setSkillInput({ ...skillInput, name: e.target.value })}
                    placeholder="Skill name (e.g. TypeScript, SQL)"
                    className="sm:col-span-5 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <select
                    value={skillInput.category}
                    onChange={(e) => setSkillInput({ ...skillInput, category: e.target.value as SkillCategory })}
                    className="sm:col-span-4 px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {SKILL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!skillInput.name.trim()) return;
                      pushUpdate({
                        ...resume,
                        skills: [
                          ...resume.skills,
                          {
                            id: `sk-${Date.now()}`,
                            name: skillInput.name.trim(),
                            category: skillInput.category,
                            level: skillInput.level,
                          },
                        ],
                      });
                      setSkillInput({ ...skillInput, name: '' });
                    }}
                    className="sm:col-span-3 py-2 px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    Add Skill
                  </button>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {resume.skills.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500">No skills added yet.</p>
                  ) : (
                    resume.skills.map((s) => (
                      <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div>
                          <span className="font-medium text-slate-900 dark:text-white">{s.name}</span>
                          <span className="text-xs text-slate-500 ml-2">· {s.category} · {s.level}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => pushUpdate({ ...resume, skills: resume.skills.filter((sk) => sk.id !== s.id) })}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {skillSuggestions.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-semibold">Suggested Role Skills (click to add if applicable)</p>
                    <div className="space-y-1.5">
                      {skillSuggestions.map((sg, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold">{sg.name}</span> ({sg.category}) — <span className="text-slate-500">{sg.reason}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              pushUpdate({
                                ...resume,
                                skills: [
                                  ...resume.skills,
                                  {
                                    id: `sk-ai-${Date.now()}-${i}`,
                                    name: sg.name,
                                    category: (SKILL_CATEGORIES.includes(sg.category as SkillCategory) ? sg.category : 'Technical Skills') as SkillCategory,
                                    level: 'Intermediate',
                                  },
                                ],
                              });
                            }}
                            className="text-blue-700 dark:text-blue-400 font-semibold shrink-0 hover:underline"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeSectionTab === 'more' && (
              <div className="space-y-6">
                {/* Section Order (Drag & Drop + Buttons) */}
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold">Section Order (Drag & drop or use arrows)</h3>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                    {resume.sectionOrder.map((secKey, idx) => (
                      <div
                        key={secKey}
                        draggable
                        onDragStart={() => setDragSectionIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropSection(idx)}
                        className="px-3 py-2 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 cursor-grab"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium">
                          <GripVertical className="w-4 h-4 text-slate-400" />
                          <span>{SECTION_LABELS[secKey]}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveSectionOrder(idx, -1)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => moveSectionOrder(idx, 1)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Certifications */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Certifications ({resume.certifications.length})</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const next: CertificationRecord = {
                          id: `cert-${Date.now()}`,
                          name: '',
                          issuer: '',
                          issueDate: '',
                          expirationDate: '',
                          certificateId: '',
                          certificateUrl: '',
                          description: '',
                        };
                        pushUpdate({ ...resume, certifications: [...resume.certifications, next] });
                      }}
                      className="text-xs font-semibold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Certification
                    </button>
                  </div>
                  {resume.certifications.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <FieldInput label="Certification" value={c.name} onChange={(v) => pushUpdate({ ...resume, certifications: resume.certifications.map((x) => (x.id === c.id ? { ...x, name: v } : x)) })} />
                      <FieldInput label="Issuer" value={c.issuer} onChange={(v) => pushUpdate({ ...resume, certifications: resume.certifications.map((x) => (x.id === c.id ? { ...x, issuer: v } : x)) })} />
                      <div className="flex items-end gap-2">
                        <FieldInput label="Date" value={c.issueDate} onChange={(v) => pushUpdate({ ...resume, certifications: resume.certifications.map((x) => (x.id === c.id ? { ...x, issueDate: v } : x)) })} />
                        <button type="button" onClick={() => pushUpdate({ ...resume, certifications: resume.certifications.filter((x) => x.id !== c.id) })} className="p-2 text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Custom / Optional Sections */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Optional & Academic Sections</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const next: CustomSectionRecord = {
                          id: `cs-${Date.now()}`,
                          title: 'Awards & Honors',
                          sectionType: 'Awards',
                          items: [{ id: `csi-${Date.now()}`, heading: '', subheading: '', date: '', description: '' }],
                        };
                        pushUpdate({ ...resume, customSections: [...resume.customSections, next] });
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" /> Add Section
                    </button>
                  </div>

                  {resume.customSections.map((sec) => (
                    <div key={sec.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) =>
                            pushUpdate({
                              ...resume,
                              customSections: resume.customSections.map((cs) => (cs.id === sec.id ? { ...cs, title: e.target.value } : cs)),
                            })
                          }
                          className="text-sm font-semibold bg-transparent border-b border-slate-300 dark:border-slate-700 focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <select
                            value={sec.sectionType}
                            onChange={(e) =>
                              pushUpdate({
                                ...resume,
                                customSections: resume.customSections.map((cs) =>
                                  cs.id === sec.id ? { ...cs, sectionType: e.target.value as CustomSectionRecord['sectionType'] } : cs
                                ),
                              })
                            }
                            className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {CUSTOM_SECTION_TYPES.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => pushUpdate({ ...resume, customSections: resume.customSections.filter((cs) => cs.id !== sec.id) })}
                            className="text-xs text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {sec.items.map((item) => (
                        <div key={item.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <FieldInput
                            label="Title / Entry"
                            value={item.heading}
                            onChange={(v) =>
                              pushUpdate({
                                ...resume,
                                customSections: resume.customSections.map((cs) =>
                                  cs.id === sec.id
                                    ? { ...cs, items: cs.items.map((it) => (it.id === item.id ? { ...it, heading: v } : it)) }
                                    : cs
                                ),
                              })
                            }
                          />
                          <FieldInput
                            label="Organization / Role"
                            value={item.subheading}
                            onChange={(v) =>
                              pushUpdate({
                                ...resume,
                                customSections: resume.customSections.map((cs) =>
                                  cs.id === sec.id
                                    ? { ...cs, items: cs.items.map((it) => (it.id === item.id ? { ...it, subheading: v } : it)) }
                                    : cs
                                ),
                              })
                            }
                          />
                          <FieldInput
                            label="Date"
                            value={item.date}
                            onChange={(v) =>
                              pushUpdate({
                                ...resume,
                                customSections: resume.customSections.map((cs) =>
                                  cs.id === sec.id
                                    ? { ...cs, items: cs.items.map((it) => (it.id === item.id ? { ...it, date: v } : it)) }
                                    : cs
                                ),
                              })
                            }
                          />
                          <div className="sm:col-span-3">
                            <FieldInput
                              label="Description"
                              value={item.description}
                              onChange={(v) =>
                                pushUpdate({
                                  ...resume,
                                  customSections: resume.customSections.map((cs) =>
                                    cs.id === sec.id
                                      ? { ...cs, items: cs.items.map((it) => (it.id === item.id ? { ...it, description: v } : it)) }
                                      : cs
                                  ),
                                })
                              }
                            />
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          pushUpdate({
                            ...resume,
                            customSections: resume.customSections.map((cs) =>
                              cs.id === sec.id
                                ? { ...cs, items: [...cs.items, { id: `csi-${Date.now()}`, heading: '', subheading: '', date: '', description: '' }] }
                                : cs
                            ),
                          })
                        }
                        className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        + Add Entry
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSectionTab === 'design' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Template & Typography Controls</h3>
                  <button
                    type="button"
                    onClick={onOpenTemplates}
                    className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Browse Full Template Gallery
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Active Template</label>
                    <select
                      value={resume.templateId}
                      onChange={(e) => {
                        const t = BUILTIN_TEMPLATES.find((x) => x.id === e.target.value);
                        pushUpdate({
                          ...resume,
                          templateId: e.target.value,
                          themeConfig: {
                            ...resume.themeConfig,
                            accentColor: t?.accentColor || resume.themeConfig.accentColor,
                          },
                        });
                      }}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {BUILTIN_TEMPLATES.map((t) => (
                        <option key={t.id} value={t.id}>{t.name} ({t.category})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Font Family</label>
                    <select
                      value={resume.themeConfig.fontFamily}
                      onChange={(e) =>
                        pushUpdate({
                          ...resume,
                          themeConfig: { ...resume.themeConfig, fontFamily: e.target.value as ResumeDocument['themeConfig']['fontFamily'] },
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                      <option value="DM Sans">DM Sans</option>
                      <option value="Georgia">Georgia (Editorial Serif)</option>
                      <option value="JetBrains Mono">JetBrains Mono</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Font Size</label>
                    <select
                      value={resume.themeConfig.fontSize}
                      onChange={(e) =>
                        pushUpdate({
                          ...resume,
                          themeConfig: { ...resume.themeConfig, fontSize: e.target.value as ResumeDocument['themeConfig']['fontSize'] },
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="compact">Compact</option>
                      <option value="standard">Standard</option>
                      <option value="relaxed">Relaxed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Page Margins</label>
                    <select
                      value={resume.themeConfig.margins}
                      onChange={(e) =>
                        pushUpdate({
                          ...resume,
                          themeConfig: { ...resume.themeConfig, margins: e.target.value as ResumeDocument['themeConfig']['margins'] },
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="narrow">Narrow</option>
                      <option value="standard">Standard</option>
                      <option value="wide">Wide</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Page Size</label>
                    <select
                      value={resume.themeConfig.pageSize}
                      onChange={(e) =>
                        pushUpdate({
                          ...resume,
                          themeConfig: { ...resume.themeConfig, pageSize: e.target.value as 'A4' | 'Letter' },
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="A4">A4 (International)</option>
                      <option value="Letter">US Letter</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Accent Color</label>
                    <input
                      type="color"
                      value={resume.themeConfig.accentColor}
                      onChange={(e) =>
                        pushUpdate({
                          ...resume,
                          themeConfig: { ...resume.themeConfig, accentColor: e.target.value },
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-1 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Live Preview Pane */}
        <div className={`lg:col-span-6 bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 ${mobileView === 'edit' ? 'hidden lg:block' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Eye className="w-4 h-4" />
              <span className="font-medium">Live {resume.themeConfig.pageSize} Preview</span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">Zoom</label>
              <input
                type="range"
                min={60}
                max={110}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-24"
              />
              <span className="text-xs font-mono tabular-nums w-10">{zoom}%</span>
            </div>
          </div>

          <div className="max-h-[760px] overflow-auto">
            <ResumePreview resume={resume} zoom={zoom} />
          </div>
        </div>
      </div>

      {/* Minimal-Info AI Quick-Start Modal */}
      {showMinimalModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="max-w-xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Quick-Start Resume Draft from Minimal Info</h3>
              <button type="button" onClick={() => setShowMinimalModal(false)} className="text-xs text-slate-500 hover:underline">
                Close
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter your basic facts below. AI organizes them into an editable draft without inventing employers, metrics, or certifications.
            </p>
            <form onSubmit={handleGenerateMinimal} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FieldInput label="Your Full Name" value={minimalForm.name} onChange={(v) => setMinimalForm({ ...minimalForm, name: v })} />
                <FieldInput label="Target Job Role" value={minimalForm.targetJob} onChange={(v) => setMinimalForm({ ...minimalForm, targetJob: v })} />
              </div>
              <FieldInput label="Career Goal" value={minimalForm.careerGoal} onChange={(v) => setMinimalForm({ ...minimalForm, careerGoal: v })} />
              <FieldInput label="Education Summary" value={minimalForm.education} onChange={(v) => setMinimalForm({ ...minimalForm, education: v })} placeholder="B.Tech CS, State University, 2025" />
              <FieldInput label="Key Skills (comma-separated)" value={minimalForm.skills} onChange={(v) => setMinimalForm({ ...minimalForm, skills: v })} />
              <FieldInput label="Projects" value={minimalForm.projects} onChange={(v) => setMinimalForm({ ...minimalForm, projects: v })} />
              <FieldInput label="Experience / Internships (if any)" value={minimalForm.experience} onChange={(v) => setMinimalForm({ ...minimalForm, experience: v })} />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowMinimalModal(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={aiBusy} className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800">
                  {aiBusy ? 'Generating Draft...' : 'Build Editable Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Original vs AI Diff Proposal Modal */}
      {diffProposal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold">{diffProposal.title} — Review Before Accepting</h3>
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800">
              {diffProposal.notes}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
                <p className="text-xs font-semibold text-slate-500">Original Text</p>
                <p className="text-xs whitespace-pre-wrap text-slate-700 dark:text-slate-300">{diffProposal.original}</p>
              </div>
              <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 space-y-1">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Suggested Improvement</p>
                <p className="text-xs whitespace-pre-wrap text-slate-900 dark:text-white">
                  {diffProposal.bullets.length ? diffProposal.bullets.map((b) => `• ${b}`).join('\n') : diffProposal.improved}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDiffProposal(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Keep Original
              </button>
              <button
                type="button"
                onClick={() => {
                  diffProposal.onAccept(diffProposal.improved, diffProposal.bullets);
                  setDiffProposal(null);
                  setStatusMsg('Applied verified improvement.');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
              >
                Accept Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {showVersionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="max-w-5xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <History className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    Version History — {resume.title || 'Untitled Resume'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Save named snapshots in Firestore, inspect changes or formatted previews, and revert safely anytime.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmRevertId(null);
                  setShowVersionModal(false);
                }}
                aria-label="Close Version History"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isSignedIn ? (
              <div className="p-8 text-center space-y-3">
                <Clock className="w-8 h-8 mx-auto text-slate-400" />
                <h4 className="text-sm font-semibold">Sign in to use Version History</h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Version snapshots are saved privately in your Cloud Firestore workspace so you can switch devices or revert safely across sessions.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowVersionModal(false);
                    onRequestSignIn();
                  }}
                  className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                >
                  Sign In with Google
                </button>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Save New Version Snapshot Form */}
                <form
                  onSubmit={handleSaveVersionSnapshot}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Save Current Draft as Snapshot (v{nextVersionNumber})
                    </h4>
                    <span className="text-xs text-slate-500">
                      {resume.id ? 'Synced to document' : 'Will save document first'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={versionLabelInput}
                        onChange={(e) => setVersionLabelInput(e.target.value)}
                        placeholder={`Label (e.g. Tailored for Backend Role)`}
                        maxLength={160}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        value={versionNoteInput}
                        onChange={(e) => setVersionNoteInput(e.target.value)}
                        placeholder="Optional change note (what changed in this version?)"
                        maxLength={400}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        disabled={versionBusy || saving}
                        className="w-full h-full px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {versionBusy ? 'Saving...' : 'Save Snapshot'}
                      </button>
                    </div>
                  </div>
                </form>

                {/* Version List & Inspector */}
                {versions.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl space-y-2">
                    <History className="w-7 h-7 mx-auto text-slate-400" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No saved versions yet</p>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Save a snapshot above before major edits, AI rewrites, or job-specific tailoring so you can compare and revert anytime.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Saved Versions List */}
                    <div className="lg:col-span-5 space-y-2.5 max-h-[470px] overflow-y-auto pr-1">
                      {versions.map((ver) => {
                        const isSelected = selectedVersion?.id === ver.id;
                        const snap = ver.snapshot;
                        return (
                          <div
                            key={ver.id}
                            className={`rounded-xl border p-3.5 transition-colors ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedVersionId(ver.id);
                                  setConfirmRevertId(null);
                                }}
                                className="flex-1 text-left min-w-0"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-200">
                                    v{ver.versionNumber}
                                  </span>
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {ver.label}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  {formatVersionDate(ver.createdAt)}
                                </p>
                                {ver.note && (
                                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">
                                    {ver.note}
                                  </p>
                                )}
                                <p className="text-[11px] text-slate-500 mt-2">
                                  {(snap.workExperience || []).length} roles · {(snap.projects || []).length} projects · {(snap.skills || []).length} skills
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteVersion(ver)}
                                disabled={versionBusy}
                                title="Delete version snapshot"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Selected Version Inspector */}
                    {selectedVersion && (
                      <div className="lg:col-span-7 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col gap-4 bg-white dark:bg-slate-950/40">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              v{selectedVersion.versionNumber}: {selectedVersion.label}
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              Saved {formatVersionDate(selectedVersion.createdAt)} · Template: {selectedVersion.snapshot.templateId}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                            <button
                              type="button"
                              onClick={() => setVersionPreviewMode('diff')}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                                versionPreviewMode === 'diff'
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Changes vs Draft
                            </button>
                            <button
                              type="button"
                              onClick={() => setVersionPreviewMode('preview')}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                                versionPreviewMode === 'preview'
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Document Preview
                            </button>
                          </div>
                        </div>

                        {versionPreviewMode === 'diff' ? (
                          <div className="space-y-3 text-xs">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-1">
                                <p className="font-semibold text-slate-500">Snapshot Metadata</p>
                                <p><span className="text-slate-500">Title:</span> {selectedVersion.snapshot.title}</p>
                                <p><span className="text-slate-500">Type:</span> {selectedVersion.snapshot.docType === 'cv' ? 'CV' : 'Resume'}</p>
                                <p><span className="text-slate-500">Template:</span> {selectedVersion.snapshot.templateId}</p>
                                <p><span className="text-slate-500">Candidate:</span> {selectedVersion.snapshot.personalInfo?.fullName || '—'}</p>
                              </div>
                              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-1">
                                <p className="font-semibold text-slate-500">Current Draft</p>
                                <p><span className="text-slate-500">Title:</span> {resume.title}</p>
                                <p><span className="text-slate-500">Type:</span> {resume.docType === 'cv' ? 'CV' : 'Resume'}</p>
                                <p><span className="text-slate-500">Template:</span> {resume.templateId}</p>
                                <p><span className="text-slate-500">Candidate:</span> {resume.personalInfo?.fullName || '—'}</p>
                              </div>
                            </div>

                            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-900 text-slate-500">
                                  <tr>
                                    <th className="px-3 py-2 font-semibold">Section</th>
                                    <th className="px-3 py-2 font-semibold">v{selectedVersion.versionNumber}</th>
                                    <th className="px-3 py-2 font-semibold">Current Draft</th>
                                    <th className="px-3 py-2 font-semibold">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                                  {[
                                    {
                                      label: 'Summary length',
                                      snapVal: `${(selectedVersion.snapshot.summary || '').length} chars`,
                                      currVal: `${(resume.summary || '').length} chars`,
                                      changed: (selectedVersion.snapshot.summary || '') !== (resume.summary || ''),
                                    },
                                    {
                                      label: 'Work Experience',
                                      snapVal: `${(selectedVersion.snapshot.workExperience || []).length} entries`,
                                      currVal: `${resume.workExperience.length} entries`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.workExperience || []) !==
                                        JSON.stringify(resume.workExperience),
                                    },
                                    {
                                      label: 'Internships',
                                      snapVal: `${(selectedVersion.snapshot.internships || []).length} entries`,
                                      currVal: `${resume.internships.length} entries`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.internships || []) !==
                                        JSON.stringify(resume.internships),
                                    },
                                    {
                                      label: 'Projects',
                                      snapVal: `${(selectedVersion.snapshot.projects || []).length} entries`,
                                      currVal: `${resume.projects.length} entries`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.projects || []) !==
                                        JSON.stringify(resume.projects),
                                    },
                                    {
                                      label: 'Education',
                                      snapVal: `${(selectedVersion.snapshot.education || []).length} entries`,
                                      currVal: `${resume.education.length} entries`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.education || []) !==
                                        JSON.stringify(resume.education),
                                    },
                                    {
                                      label: 'Skills',
                                      snapVal: `${(selectedVersion.snapshot.skills || []).length} items`,
                                      currVal: `${resume.skills.length} items`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.skills || []) !==
                                        JSON.stringify(resume.skills),
                                    },
                                    {
                                      label: 'Certifications',
                                      snapVal: `${(selectedVersion.snapshot.certifications || []).length} items`,
                                      currVal: `${resume.certifications.length} items`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.certifications || []) !==
                                        JSON.stringify(resume.certifications),
                                    },
                                    {
                                      label: 'Custom Sections',
                                      snapVal: `${(selectedVersion.snapshot.customSections || []).length} sections`,
                                      currVal: `${resume.customSections.length} sections`,
                                      changed:
                                        JSON.stringify(selectedVersion.snapshot.customSections || []) !==
                                        JSON.stringify(resume.customSections),
                                    },
                                  ].map((row) => (
                                    <tr key={row.label}>
                                      <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">{row.label}</td>
                                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{row.snapVal}</td>
                                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{row.currVal}</td>
                                      <td className="px-3 py-2">
                                        <span
                                          className={`font-medium ${
                                            row.changed
                                              ? 'text-amber-700 dark:text-amber-300'
                                              : 'text-emerald-700 dark:text-emerald-400'
                                          }`}
                                        >
                                          {row.changed ? 'Modified' : 'Identical'}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            {selectedVersion.snapshot.summary && (
                              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-1">
                                <p className="font-semibold text-slate-500">Snapshot Summary Excerpt</p>
                                <p className="text-slate-700 dark:text-slate-300 line-clamp-4 whitespace-pre-wrap">
                                  {selectedVersion.snapshot.summary}
                                </p>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="max-h-[360px] overflow-auto bg-slate-100 dark:bg-slate-900 rounded-lg p-3 border border-slate-200 dark:border-slate-800">
                            <ResumePreview
                              resume={{ ...selectedVersion.snapshot, id: resume.id }}
                              zoom={60}
                            />
                          </div>
                        )}

                        {/* Safe Revert Controls */}
                        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={backupBeforeRevert}
                              onChange={(e) => setBackupBeforeRevert(e.target.checked)}
                            />
                            Save an auto-backup of the current draft before reverting
                          </label>

                          {confirmRevertId === selectedVersion.id ? (
                            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs text-amber-900 dark:text-amber-200 font-medium">
                                Restore v{selectedVersion.versionNumber} ({selectedVersion.label}) as your active draft?
                              </p>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevertId(null)}
                                  disabled={versionBusy}
                                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRevertToVersion(selectedVersion)}
                                  disabled={versionBusy}
                                  className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white inline-flex items-center gap-1.5"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  {versionBusy ? 'Restoring...' : 'Confirm Revert'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => setConfirmRevertId(selectedVersion.id)}
                                disabled={versionBusy}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Revert to v{selectedVersion.versionNumber}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hidden quick helper reference for resumeToPlainText */}
      <span className="hidden" data-len={resumeToPlainText(resume).length} />
    </div>
  );
};

const FieldInput: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
}> = ({ label, value, onChange, placeholder, type = 'text', disabled }) => (
  <div>
    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">{label}</label>
    <input
      type={type}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
    />
  </div>
);
