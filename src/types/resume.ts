export type DocType = 'resume' | 'cv';

export type CvCategory =
  | 'Academic CV'
  | 'Research CV'
  | 'Professional CV'
  | 'International CV'
  | 'Medical CV'
  | 'Teaching CV'
  | 'PhD Application CV'
  | 'Scholarship CV'
  | 'Internship CV'
  | 'Government Job CV'
  | 'Corporate CV';

export type SectionKey =
  | 'summary'
  | 'workExperience'
  | 'internships'
  | 'education'
  | 'projects'
  | 'skills'
  | 'certifications'
  | 'customSections';

export interface PersonalInfo {
  fullName: string;
  professionalTitle: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  linkedin: string;
  github: string;
  portfolio: string;
  website: string;
  otherLinks: string;
  photoUrl?: string;
}

export interface EducationRecord {
  id: string;
  institution: string;
  degree: string;
  course: string;
  major: string;
  specialization: string;
  level: 'School' | 'Diploma' | 'Undergraduate' | 'Postgraduate' | 'PhD' | 'Certification' | 'Other';
  startDate: string;
  endDate: string;
  graduationYear: string;
  gpa: string;
  percentage: string;
  achievements: string;
  coursework: string;
  description: string;
}

export interface WorkExperienceRecord {
  id: string;
  company: string;
  jobTitle: string;
  location: string;
  employmentType: 'Full-time' | 'Part-time' | 'Contract' | 'Freelance' | 'Remote' | 'Hybrid';
  startDate: string;
  endDate: string;
  current: boolean;
  responsibilities: string[];
  achievements: string[];
  skillsUsed: string;
  projects: string;
  impact: string;
}

export interface InternshipRecord {
  id: string;
  company: string;
  role: string;
  duration: string;
  startDate: string;
  endDate: string;
  responsibilities: string[];
  projectWork: string;
  toolsUsed: string;
  skills: string;
  achievements: string;
  certificateDetails: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  projectType: 'Personal' | 'Academic' | 'Professional' | 'Open-source' | 'Hackathon' | 'Research';
  role: string;
  duration: string;
  teamInfo: string;
  technologies: string;
  skills: string;
  githubUrl: string;
  liveDemoUrl: string;
  description: string;
  achievements: string[];
}

export type SkillCategory =
  | 'Technical Skills'
  | 'Programming Languages'
  | 'Frameworks'
  | 'Tools'
  | 'Data Analysis'
  | 'Cloud'
  | 'AI & Machine Learning'
  | 'Soft Skills'
  | 'Communication'
  | 'Leadership'
  | 'Management'
  | 'Industry-Specific';

export interface SkillItem {
  id: string;
  name: string;
  category: SkillCategory;
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
}

export interface CertificationRecord {
  id: string;
  name: string;
  issuer: string;
  issueDate: string;
  expirationDate: string;
  certificateId: string;
  certificateUrl: string;
  description: string;
}

export interface CustomSectionRecord {
  id: string;
  title: string;
  sectionType:
    | 'Awards'
    | 'Achievements'
    | 'Publications'
    | 'Research'
    | 'Hackathons'
    | 'Technical Events'
    | 'Seminars'
    | 'Conferences'
    | 'Volunteering'
    | 'Extracurricular'
    | 'Leadership'
    | 'Languages'
    | 'Interests'
    | 'Hobbies'
    | 'Memberships'
    | 'Patents'
    | 'Teaching Experience'
    | 'Grants & Scholarships'
    | 'References'
    | 'Custom';
  items: {
    id: string;
    heading: string;
    subheading: string;
    date: string;
    description: string;
  }[];
}

export interface ThemeConfig {
  fontFamily: 'Plus Jakarta Sans' | 'DM Sans' | 'Georgia' | 'JetBrains Mono';
  fontSize: 'compact' | 'standard' | 'relaxed';
  accentColor: string;
  margins: 'narrow' | 'standard' | 'wide';
  spacing: 'tight' | 'balanced' | 'airy';
  pageSize: 'A4' | 'Letter';
  showPhoto: boolean;
}

export interface ResumeDocument {
  id: string;
  userId: string;
  title: string;
  docType: DocType;
  cvCategory?: CvCategory;
  templateId: string;
  targetJobTitle?: string;
  isTailored?: boolean;
  parentResumeId?: string;
  personalInfo: PersonalInfo;
  summary: string;
  education: EducationRecord[];
  workExperience: WorkExperienceRecord[];
  internships: InternshipRecord[];
  projects: ProjectRecord[];
  skills: SkillItem[];
  certifications: CertificationRecord[];
  customSections: CustomSectionRecord[];
  sectionOrder: SectionKey[];
  themeConfig: ThemeConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumeVersionRecord {
  id: string;
  resumeId: string;
  userId: string;
  versionNumber: number;
  label: string;
  note?: string;
  snapshot: ResumeDocument;
  createdAt?: unknown;
}

export type TemplateLayout =
  | 'ats-classic'
  | 'modern-split'
  | 'minimal-editorial'
  | 'executive-serif'
  | 'tech-grid'
  | 'academic-cv'
  | 'creative-sidebar'
  | 'compact-corporate';

export interface TemplateDefinition {
  id: string;
  name: string;
  category: string;
  docType: 'resume' | 'cv' | 'both';
  layout: TemplateLayout;
  accentColor: string;
  isPremium: boolean;
  isActive: boolean;
  description: string;
  recommendedFor: string[];
}

export interface CoverLetterDocument {
  id: string;
  userId: string;
  title: string;
  jobTitle: string;
  companyName: string;
  hiringManager?: string;
  tone: string;
  letterType: string;
  content: string;
  resumeId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResumeScoreBreakdown {
  atsCompatibility: number;
  formatting: number;
  summary: number;
  skills: number;
  workExperience: number;
  projects: number;
  education: number;
  achievements: number;
  keywords: number;
  grammar: number;
  readability: number;
  impact: number;
  completeness: number;
}

export interface ResumeAnalysisResult {
  overallScore: number;
  careerLevel: string;
  disclaimer: string;
  breakdown: ResumeScoreBreakdown;
  strengths: string[];
  weaknesses: string[];
  sectionFeedback: { section: string; status: 'strong' | 'needs_work' | 'missing'; notes: string }[];
  actionableRecommendations: string[];
}

export interface AtsCheckResult {
  atsScore: number;
  disclaimer: string;
  recognizedSections: { section: string; present: boolean; details: string }[];
  parsingHazards: { issue: string; severity: 'high' | 'medium' | 'low'; fix: string }[];
  keywordDensityNotes: string;
  dateConsistencyCheck: string;
  headingAudit: string;
  recommendations: string[];
}

export interface JobMatchResult {
  matchScore: number;
  disclaimer: string;
  matchingSkills: string[];
  missingSkills: string[];
  missingKeywords: string[];
  relevantExperience: string[];
  strengths: string[];
  weaknesses: string[];
  sectionRecommendations: { section: string; recommendation: string }[];
  tailoringSuggestions: string[];
}

export interface SkillGapResult {
  readinessScore: number;
  existingSkills: { name: string; level: 'Beginner' | 'Intermediate' | 'Advanced' }[];
  missingSkills: { name: string; priority: 'High' | 'Medium' | 'Low'; targetLevel: 'Beginner' | 'Intermediate' | 'Advanced' }[];
  skillsToImprove: string[];
  learningPaths: { phase: string; focus: string; resources: string; duration: string }[];
  projectSuggestions: { title: string; description: string; skillsCovered: string[] }[];
  certificationSuggestions: string[];
}

export interface AnalysisReportRecord {
  id: string;
  userId: string;
  reportType: 'resume_analysis' | 'ats_check' | 'job_match' | 'skill_gap';
  title: string;
  targetRole?: string;
  companyName?: string;
  overallScore: number;
  reportData: Record<string, unknown>;
  createdAt?: unknown;
}

export interface InterviewRubric {
  clarity: number;
  relevance: number;
  starStructure: number;
  depth: number;
}

export interface InterviewQuestionItem {
  id: string;
  question: string;
  focusArea: string;
  starTip: string;
  sampleApproach: string;
  userAnswer?: string;
  feedback?: string;
  score?: number;
  rubric?: InterviewRubric;
  strengths?: string[];
  improvements?: string[];
  communicationTips?: string[];
  improvedAnswer?: string;
  followUpQuestion?: string;
  followUpAnswer?: string;
  followUpFeedback?: string;
  followUpScore?: number;
  difficulty?: string;
  durationSeconds?: number;
}

export interface InterviewSessionRecord {
  id: string;
  userId: string;
  category: string;
  targetRole: string;
  questions: InterviewQuestionItem[];
  averageScore: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InterviewSeedContext {
  category?: string;
  targetRole: string;
  companyName?: string;
  jobDescription?: string;
  focusAreas?: string[];
  sourceLabel?: string;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface CareerChatRecord {
  id: string;
  userId: string;
  title: string;
  messages: ChatMessageItem[];
  linkedResumeId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  plan: 'free' | 'pro';
  targetRole?: string;
  experienceLevel?: string;
  aiConsent: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userEmail: string;
  subject: string;
  category: string;
  message: string;
  status: 'open' | 'in_review' | 'resolved';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
  userId: string;
  action: string;
  resourceType: string;
  resourceTitle: string;
  createdAt?: unknown;
}
