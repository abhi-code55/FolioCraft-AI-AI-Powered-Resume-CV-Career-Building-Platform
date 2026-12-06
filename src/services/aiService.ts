import { auth } from '../lib/firebase';
import {
  AtsCheckResult,
  JobMatchResult,
  ResumeAnalysisResult,
  ResumeDocument,
  SkillGapResult,
} from '../types/resume';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Proceed without token if unavailable
    }
  }
  return headers;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed') as Error & { demoMode?: boolean };
    err.demoMode = Boolean(data.demoMode);
    throw err;
  }
  return data as T;
}

export async function checkServerHealth(): Promise<{ status: string; aiConfigured: boolean }> {
  const res = await fetch('/api/health');
  if (!res.ok) return { status: 'error', aiConfigured: false };
  return res.json();
}

export async function uploadAndParseResumeFile(file: File): Promise<{
  fileName: string;
  fileSize: number;
  fileType: string;
  extractedText: string;
  structured: Record<string, unknown> | null;
  aiConfigured: boolean;
}> {
  const formData = new FormData();
  formData.append('file', file);
  const headers: Record<string, string> = {};
  if (auth.currentUser) {
    try {
      headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
    } catch {
      // ignore
    }
  }
  const res = await fetch('/api/upload/parse', {
    method: 'POST',
    headers,
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to parse document');
  }
  return data;
}

export function resumeToPlainText(resume: ResumeDocument): string {
  const p = resume.personalInfo;
  const lines: string[] = [];
  lines.push(`${p.fullName || 'Candidate'} — ${p.professionalTitle || ''}`);
  lines.push(
    [p.email, p.phone, [p.city, p.state, p.country].filter(Boolean).join(', '), p.linkedin, p.github, p.portfolio]
      .filter(Boolean)
      .join(' | ')
  );
  if (resume.summary) {
    lines.push('\nPROFESSIONAL SUMMARY');
    lines.push(resume.summary);
  }
  if (resume.workExperience.length) {
    lines.push('\nWORK EXPERIENCE');
    for (const exp of resume.workExperience) {
      lines.push(`${exp.jobTitle} | ${exp.company} | ${exp.location} (${exp.startDate} – ${exp.current ? 'Present' : exp.endDate})`);
      exp.responsibilities.forEach((r) => lines.push(`- ${r}`));
      exp.achievements.forEach((a) => lines.push(`- ${a}`));
      if (exp.impact) lines.push(`Impact: ${exp.impact}`);
    }
  }
  if (resume.internships.length) {
    lines.push('\nINTERNSHIP EXPERIENCE');
    for (const intern of resume.internships) {
      lines.push(`${intern.role} | ${intern.company} (${intern.startDate} – ${intern.endDate})`);
      intern.responsibilities.forEach((r) => lines.push(`- ${r}`));
      if (intern.projectWork) lines.push(`Project: ${intern.projectWork}`);
    }
  }
  if (resume.projects.length) {
    lines.push('\nPROJECTS');
    for (const proj of resume.projects) {
      lines.push(`${proj.name} (${proj.projectType}) — ${proj.technologies}`);
      if (proj.description) lines.push(proj.description);
      proj.achievements.forEach((a) => lines.push(`- ${a}`));
    }
  }
  if (resume.education.length) {
    lines.push('\nEDUCATION');
    for (const edu of resume.education) {
      lines.push(`${edu.degree} ${edu.major ? `in ${edu.major}` : ''} | ${edu.institution} (${edu.startDate} – ${edu.endDate || edu.graduationYear})`);
      if (edu.gpa) lines.push(`GPA: ${edu.gpa}`);
      if (edu.coursework) lines.push(`Coursework: ${edu.coursework}`);
    }
  }
  if (resume.skills.length) {
    lines.push('\nSKILLS');
    lines.push(resume.skills.map((s) => `${s.name} (${s.category})`).join(', '));
  }
  if (resume.certifications.length) {
    lines.push('\nCERTIFICATIONS');
    for (const cert of resume.certifications) {
      lines.push(`${cert.name} — ${cert.issuer} (${cert.issueDate})`);
    }
  }
  if (resume.customSections.length) {
    for (const sec of resume.customSections) {
      lines.push(`\n${sec.title.toUpperCase()}`);
      for (const item of sec.items) {
        lines.push(`${item.heading} ${item.subheading ? `| ${item.subheading}` : ''} ${item.date ? `(${item.date})` : ''}`);
        if (item.description) lines.push(item.description);
      }
    }
  }
  return lines.join('\n').trim();
}

export async function generateSummaryOptions(params: {
  currentSummary: string;
  targetRole: string;
  style: string;
  tone: string;
  length: string;
  resumeContext: Partial<ResumeDocument>;
}) {
  return postJson<{ options: { label: string; text: string }[] }>('/api/ai/summary', params);
}

export async function improveResumeText(params: {
  originalText: string;
  contextType: string;
  style: string;
  targetJobDescription?: string;
}) {
  return postJson<{
    improvedText: string;
    bulletPoints: string[];
    changesSummary: string[];
    verificationNotes: string;
  }>('/api/ai/improve-text', params);
}

export async function suggestSkills(params: {
  targetRole: string;
  existingSkills: string[];
  jobDescription?: string;
}) {
  return postJson<{ suggestions: { name: string; category: string; reason: string }[] }>(
    '/api/ai/skills-suggest',
    params
  );
}

export async function generateFromMinimalInfo(params: {
  name: string;
  education: string;
  skills: string;
  projects: string;
  experience: string;
  careerGoal: string;
  targetJob: string;
  docType: 'resume' | 'cv';
}) {
  return postJson<Record<string, unknown>>('/api/ai/generate-from-minimal', params);
}

export async function runResumeAnalysis(resumeText: string, targetRole: string) {
  return postJson<ResumeAnalysisResult>('/api/ai/analyze-resume', { resumeText, targetRole });
}

export async function runAtsCheck(resumeText: string, fileType: string, targetRole: string) {
  return postJson<AtsCheckResult>('/api/ai/ats-check', { resumeText, fileType, targetRole });
}

export async function runJobMatch(params: {
  resumeText: string;
  jobDescription: string;
  jobTitle: string;
  companyName: string;
}) {
  return postJson<JobMatchResult>('/api/ai/job-match', params);
}

export async function generateCoverLetterAi(params: {
  resumeText?: string;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  hiringManager?: string;
  industry?: string;
  experienceLevel?: string;
  tone: string;
  letterType: string;
  existingContent?: string;
  refineInstruction?: string;
}) {
  return postJson<{ title: string; content: string }>('/api/ai/cover-letter', params);
}

export async function analyzeLinkedInProfile(params: {
  headline: string;
  about: string;
  experience: string;
  skills: string;
  projects: string;
  education: string;
  certifications: string;
  targetRole: string;
}) {
  return postJson<{
    completenessScore: number;
    headlineSuggestions: string[];
    aboutSection: string;
    experienceHighlights: string[];
    skillSuggestions: string[];
    profileImprovements: string[];
    contentIdeas: string[];
  }>('/api/ai/linkedin', params);
}

export async function runInterviewAi(params: {
  mode: 'generate' | 'evaluate' | 'followup' | 'summary';
  category: string;
  targetRole: string;
  companyName?: string;
  difficulty?: string;
  questionCount?: number;
  focusAreas?: string[];
  resumeText?: string;
  jobDescription?: string;
  question?: string;
  userAnswer?: string;
  followUpQuestion?: string;
  followUpAnswer?: string;
  sessionSummaryPayload?: {
    question: string;
    focusArea: string;
    userAnswer?: string;
    score?: number;
    feedback?: string;
  }[];
}) {
  return postJson<Record<string, unknown>>('/api/ai/interview', params);
}

export async function runSkillGapAnalysis(params: {
  resumeText: string;
  targetJob: string;
  jobDescription: string;
}) {
  return postJson<SkillGapResult>('/api/ai/skill-gap', params);
}

export async function sendCareerChatMessage(params: {
  messages: { role: 'user' | 'assistant'; content: string }[];
  resumeContext?: string;
  jobDescription?: string;
  includeContext: boolean;
}) {
  return postJson<{ reply: string }>('/api/ai/career-chat', params);
}
