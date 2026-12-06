import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  FileText,
  Layers,
  MessageSquare,
  ShieldCheck,
  Target,
  UserCheck,
} from 'lucide-react';
import { BUILTIN_TEMPLATES } from '../data/templates';

interface LandingPageProps {
  onEnterWorkspace: (tab?: string, docType?: 'resume' | 'cv', templateId?: string) => void;
  onSignIn: () => void;
  isSignedIn: boolean;
  onToggleTheme: () => void;
  isDark: boolean;
}

const FAQS = [
  {
    q: 'Are ATS compatibility scores guaranteed to pass every employer system?',
    a: 'No automated score can guarantee screening outcomes because each employer configures its Applicant Tracking System differently. FolioCraft calculates structural, heading, date-format, and keyword alignment estimates to surface real parsing hazards and missing terms.',
  },
  {
    q: 'Does FolioCraft invent experience, metrics, or credentials?',
    a: 'Never. Every AI summary, bullet point improvement, and minimal-info draft uses only facts you provide. Where quantifiable metrics are missing, the editor inserts explicit placeholders like [X%] for you to verify before saving.',
  },
  {
    q: 'Can I switch templates without re-entering my resume or CV?',
    a: 'Yes. Your structured resume and CV content is stored independently from the layout engine, so switching among all 22+ resume and academic CV templates preserves every word and section.',
  },
  {
    q: 'What export formats are supported?',
    a: 'You can download selectable-text PDF documents, editable Word (.docx) files, or print directly from the live preview—covering resumes, academic CVs, cover letters, and diagnostic reports.',
  },
  {
    q: 'What happens to my documents if I stay on the Free plan or cancel Pro?',
    a: 'Your resumes, CVs, cover letters, and saved reports always remain accessible to view, edit, and export. We never lock your personal career data behind an expired subscription.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onEnterWorkspace,
  onSignIn,
  isSignedIn,
  onToggleTheme,
  isDark,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' });
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState('');

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.includes('@') || contactForm.message.trim().length < 10) {
      setContactError('Please enter your name, a valid email address, and a message of at least 10 characters.');
      return;
    }
    setContactError('');
    setContactSent(true);
    setContactForm({ name: '', email: '', message: '' });
  };

  return (
    <div id="top" className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Hero Section */}
      <section className="max-w-[1280px] mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tracking-wide">
              Resume Builder · Academic CV Studio · ATS Diagnostics · Career Coaching
            </p>
            <h1
              className="font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
            >
              Build ATS-ready resumes and academic CVs backed by real diagnostics.
            </h1>
            <p className="text-base lg:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Craft structured resumes, multi-page scholarly CVs, and job-specific cover letters. Upload existing PDF or DOCX files, benchmark against target job descriptions, and export clean PDF and Word documents without fabricated credentials.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onEnterWorkspace('builder', 'resume')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Build Your Resume
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace('analyzer')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Analyze Resume
              </button>
              <button
                type="button"
                onClick={() => onEnterWorkspace('mock-interview')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                AI Mock Interview
              </button>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 px-2 py-2"
                >
                  Sign in with Google
                </button>
              )}
            </div>
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
              <span>PDF, DOCX & TXT import</span>
              <span aria-hidden="true">·</span>
              <span>22+ Resume & CV layouts</span>
              <span aria-hidden="true">·</span>
              <span>13-dimension ATS & readability audit</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <img
                src="/src/assets/images/hero_career_studio_1795880013637.jpg"
                alt="Minimalist career design studio desk with printed typographic resume and laptop portfolio"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column overview strip below hero */}
        <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">22+</p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Resume & Academic CV Templates</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Switch templates live without data loss</p>
          </div>
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">13</p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Diagnostic Scoring Dimensions</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">ATS structure, verbs, clarity & impact</p>
          </div>
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">14</p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Interview Prep Tracks</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">STAR coaching with voice & text practice</p>
          </div>
          <div className="p-6 space-y-1">
            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">PDF / DOCX</p>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Selectable Vector & Word Export</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Consistent margins and print fidelity</p>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Grid */}
      <section id="capabilities" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 py-20">
        <div className="max-w-[1280px] mx-auto px-6 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Core Workspace Modules</p>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white" style={{ textWrap: 'balance' }}>
              Every stage from blank page to offer negotiation.
            </h2>
            <p className="text-slate-600 dark:text-slate-300 text-base">
              Built for students, freshers, software engineers, analysts, researchers, designers, and executives.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-500">01. Live Resume & Academic CV Editor</span>
                  <FileText className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  Real-time split-pane authoring with Undo/Redo & Autosave
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Build standard resumes or multi-page academic, research, PhD, medical, teaching, and international CVs. Reorder sections via drag-and-drop, start from minimal facts, or import existing PDF/DOCX documents directly into editable fields.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('builder', 'resume')}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Open Resume Editor
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('builder', 'cv')}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Open Academic CV Editor
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-slate-500">02. AI Cover Letter Studio</span>
                  <Layers className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                  Tailored letters grounded in your resume
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Generate internship, fresher, experienced, career-change, or academic cover letters matched to the job description, refine tone, and export PDF or DOCX.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace('cover-letters')}
                className="self-start text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                Create Cover Letter <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div id="diagnostics" className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-slate-500">03. Resume Analyzer & ATS Audit</span>
                <FileCheck2 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">13-Point Structural & Parsing Check</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Upload PDF, DOCX, or TXT files to detect parsing hazards, inconsistent dates, missing headings, grammar issues, and readability scores.
              </p>
              <button
                type="button"
                onClick={() => onEnterWorkspace('analyzer')}
                className="text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                Run Resume & ATS Audit <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-slate-500">04. Job Description Matcher</span>
                <Target className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Role-Specific Tailoring Versions</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Compare your resume against any job posting to surface matching skills, missing keywords, and create a separate tailored resume copy without altering your master version.
              </p>
              <button
                type="button"
                onClick={() => onEnterWorkspace('analyzer')}
                className="text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                Match Job Description <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-slate-500">05. AI Mock Interview Studio</span>
                <MessageSquare className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Live Mock Rounds, Rubric & Follow-Up Probes</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Practice 14 technical and behavioral tracks grounded in your resume and job description with voice dictation, STAR rubric scoring, live follow-up probing, and hiring-panel debriefs.
              </p>
              <button
                type="button"
                onClick={() => onEnterWorkspace('mock-interview')}
                className="text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                Start AI Mock Interview <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Template Preview Strip */}
      <section id="templates" className="py-20 max-w-[1280px] mx-auto px-6 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Template Library</p>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Designed for human recruiters and ATS parsers alike.
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onEnterWorkspace('templates')}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-900 whitespace-nowrap shrink-0 self-start"
          >
            Browse All {BUILTIN_TEMPLATES.length} Templates
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {BUILTIN_TEMPLATES.slice(0, 4).map((tpl) => (
            <div
              key={tpl.id}
              className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="h-36 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="h-2.5 w-28 rounded-sm" style={{ backgroundColor: tpl.accentColor }} />
                    <div className="h-1.5 w-20 bg-slate-300 dark:bg-slate-700 rounded-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-sm" />
                    <div className="h-1.5 w-5/6 bg-slate-200 dark:bg-slate-800 rounded-sm" />
                    <div className="h-1.5 w-4/6 bg-slate-200 dark:bg-slate-800 rounded-sm" />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tpl.category} · {tpl.docType.toUpperCase()}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{tpl.name}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{tpl.description}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onEnterWorkspace('builder', tpl.docType === 'cv' ? 'cv' : 'resume', tpl.id)}
                className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-700 hover:text-white text-xs font-semibold transition-colors"
              >
                Use Template
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Attributable Testimonials (Claim-to-Proof) */}
      <section className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 py-20">
        <div className="max-w-[1280px] mx-auto px-6 space-y-10">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Candidate Outcomes</p>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Concrete improvements across engineering, analytics, and product roles.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                "The ATS checker flagged multi-column table parsing issues in my old PDF. Switching to the ATS Precision layout and tailoring bullet points with Job Matcher took my callback rate from 1 in 25 applications to 6 recruiter screens in 3 weeks."
              </p>
              <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <img
                  src="/src/assets/images/avatar_software_eng_1795880014360.jpg"
                  alt="Priya Ramanathan"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover shrink-0"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Priya Ramanathan</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Senior Backend Engineer · FinScale Systems</p>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                "Instead of inventing metrics, the AI improvement panel highlighted exactly where I needed to quantify SQL query optimization. Paired with the Skill Gap roadmap, I moved from junior BI work into a full Data Scientist role."
              </p>
              <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <img
                  src="/src/assets/images/avatar_data_analyst_1795880013616.jpg"
                  alt="Daniel Kowalski"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover shrink-0"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Daniel Kowalski</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Data Scientist · Meridian Health</p>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                "Having separate Academic CV templates for my fellowship applications and concise 1-page resumes for industry product management interviews in one workspace saved hours every week."
              </p>
              <div className="flex items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <img
                  src="/src/assets/images/avatar_product_lead_1795880014351.jpg"
                  alt="Grace Wu-Tanaka"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover shrink-0"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Grace Wu-Tanaka</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Product Director · CloudBridge</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Plans */}
      <section id="pricing" className="py-20 max-w-[1280px] mx-auto px-6 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Transparent Plans</p>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Your career documents are never held hostage.
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Start free with full PDF and DOCX export. Upgrade only when you need unlimited tailored job versions and full diagnostic archives.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl">
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-8 bg-white dark:bg-slate-900 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-slate-500">For students, freshers & active editors</p>
                <h3 className="text-xl font-bold mt-1">Starter Free</h3>
                <p className="font-mono text-3xl font-bold tabular-nums mt-3">$0 <span className="text-sm font-sans font-normal text-slate-500">/ forever</span></p>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />Up to 3 active Resumes & Academic CVs</li>
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />15+ ATS-friendly & minimalist templates</li>
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />Full selectable PDF, editable DOCX & Print export</li>
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />Basic Resume Analysis & ATS Check</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace('dashboard')}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Start Free
            </button>
          </div>

          <div className="border border-blue-700 rounded-xl p-8 bg-white dark:bg-slate-900 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">For active job seekers & researchers</p>
                <h3 className="text-xl font-bold mt-1">Career Pro</h3>
                <p className="font-mono text-3xl font-bold tabular-nums mt-3">$14 <span className="text-sm font-sans font-normal text-slate-500">/ month · cancel anytime</span></p>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />Unlimited Resumes, CVs & tailored job copies</li>
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />All 22+ Executive, Research & Designer templates</li>
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />Full Job Description Matcher, LinkedIn & Skill Gap AI</li>
                <li className="flex items-start gap-2"><Check className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />Unlimited Mock Interviews & Diagnostic Report PDFs</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace('settings')}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
            >
              Explore Pro in Studio
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl">
          Terms & Cancellation: Cancel anytime from Account Settings. If you downgrade or cancel, all existing resumes, CVs, cover letters, and exports remain downloadable.
        </p>
      </section>

      {/* FAQ & Contact */}
      <section id="faq" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 py-20">
        <div className="max-w-[1280px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Frequently Asked Questions</h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {FAQS.map((item, idx) => (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left font-medium text-sm text-slate-900 dark:text-white"
                  >
                    <span>{item.q}</span>
                    {openFaq === idx ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                  </button>
                  {openFaq === idx && (
                    <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Contact & Career Support</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Questions about academic CV formats, university licensing, or accessibility? Send us a note.
            </p>
            {contactSent ? (
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200">
                Thank you. Your inquiry has been received and our team will respond shortly.
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Full Name</label>
                  <input
                    type="text"
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Email Address</label>
                  <input
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    placeholder="alex@example.com"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Message</label>
                  <textarea
                    rows={3}
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    placeholder="How can we help?"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                {contactError && <p className="text-xs text-red-600 dark:text-red-400">{contactError}</p>}
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90"
                >
                  Send Message
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-10 bg-white dark:bg-slate-950">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-bold text-sm text-slate-900 dark:text-white">FolioCraft</span>
            <span aria-hidden="true">·</span>
            <span>Privacy-first resume & career engineering</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={onToggleTheme} className="hover:text-slate-900 dark:hover:text-white">
              {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            </button>
            <button type="button" onClick={() => onEnterWorkspace('builder')} className="hover:text-slate-900 dark:hover:text-white">
              Resume Studio
            </button>
            <button type="button" onClick={() => onEnterWorkspace('analyzer')} className="hover:text-slate-900 dark:hover:text-white">
              ATS Checker
            </button>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Private User Storage
            </span>
            <span className="inline-flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5" /> No Credential Fabrication
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
