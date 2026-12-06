import React, { useState } from 'react';
import {
  Compass,
  Linkedin,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  analyzeLinkedInProfile,
  resumeToPlainText,
  runInterviewAi,
  runSkillGapAnalysis,
  sendCareerChatMessage,
} from '../services/aiService';
import { saveAnalysisReport, saveCareerChat, saveInterviewSession } from '../services/firestoreService';
import {
  CareerChatRecord,
  InterviewQuestionItem,
  ResumeDocument,
  SkillGapResult,
} from '../types/resume';

interface CareerToolsHubProps {
  resumes: ResumeDocument[];
  activeResume: ResumeDocument;
  userId?: string;
  aiConfigured: boolean;
  aiConsentDefault: boolean;
  chats: CareerChatRecord[];
  onOpenMockInterview?: () => void;
}

const INTERVIEW_CATEGORIES = [
  'HR Interview',
  'Technical Interview',
  'Behavioral Interview',
  'Data Analyst Interview',
  'Python Interview',
  'Java Interview',
  'React Interview',
  'Software Engineering',
  'AI and Machine Learning',
  'Data Science',
  'Cybersecurity',
  'Business Analyst',
  'Internship Interview',
  'Fresher Interview',
];

export const CareerToolsHub: React.FC<CareerToolsHubProps> = ({
  resumes,
  activeResume,
  userId,
  aiConfigured,
  aiConsentDefault,
  chats,
  onOpenMockInterview,
}) => {
  const [tab, setTab] = useState<'assistant' | 'linkedin' | 'interview' | 'skillgap'>('assistant');
  const [selectedResumeId, setSelectedResumeId] = useState(activeResume.id || 'current');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // 1. Career Chat State
  const [chatConsent, setChatConsent] = useState(aiConsentDefault);
  const [chatJd, setChatJd] = useState('');
  const [activeChatId, setActiveChatId] = useState('');
  const [chatMessages, setChatMessages] = useState<{ id: string; role: 'user' | 'assistant'; content: string; timestamp: string }[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'Ask me about resume strategy, academic CV sections, project ideas, interview preparation, or transitioning into a new target role.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');

  // 2. LinkedIn State
  const [liForm, setLiForm] = useState({
    targetRole: activeResume.targetJobTitle || 'Software Engineer',
    headline: activeResume.personalInfo.professionalTitle || '',
    about: activeResume.summary || '',
    experience: '',
    skills: activeResume.skills.map((s) => s.name).join(', '),
    projects: activeResume.projects.map((p) => p.name).join(', '),
    education: activeResume.education.map((e) => `${e.degree} ${e.institution}`).join(', '),
    certifications: activeResume.certifications.map((c) => c.name).join(', '),
  });
  const [liResult, setLiResult] = useState<{
    completenessScore: number;
    headlineSuggestions: string[];
    aboutSection: string;
    experienceHighlights: string[];
    skillSuggestions: string[];
    profileImprovements: string[];
    contentIdeas: string[];
  } | null>(null);

  // 3. Interview Prep State
  const [intCategory, setIntCategory] = useState('Technical Interview');
  const [intRole, setIntRole] = useState(activeResume.targetJobTitle || 'Software Engineer');
  const [intCompany, setIntCompany] = useState('');
  const [intJd, setIntJd] = useState('');
  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [intSessionId, setIntSessionId] = useState('');
  const [activeAnswerId, setActiveAnswerId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  // 4. Skill Gap State
  const [sgTargetJob, setSgTargetJob] = useState(activeResume.targetJobTitle || 'Senior Data Analyst');
  const [sgJd, setSgJd] = useState('');
  const [sgResult, setSgResult] = useState<SkillGapResult | null>(null);

  const getResumeText = () => {
    const doc = selectedResumeId === 'current' ? activeResume : resumes.find((r) => r.id === selectedResumeId) || activeResume;
    return resumeToPlainText(doc);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || busy) return;
    const userMsg = {
      id: `m-${Date.now()}`,
      role: 'user' as const,
      content: chatInput.trim(),
      timestamp: new Date().toISOString(),
    };
    const nextMsgs = [...chatMessages, userMsg];
    setChatMessages(nextMsgs);
    setChatInput('');
    setBusy(true);
    setErr('');

    try {
      const res = await sendCareerChatMessage({
        messages: nextMsgs.map((m) => ({ role: m.role, content: m.content })),
        resumeContext: chatConsent ? getResumeText() : undefined,
        jobDescription: chatConsent ? chatJd : undefined,
        includeContext: chatConsent,
      });
      const botMsg = {
        id: `m-${Date.now() + 1}`,
        role: 'assistant' as const,
        content: res.reply,
        timestamp: new Date().toISOString(),
      };
      const finalMsgs = [...nextMsgs, botMsg];
      setChatMessages(finalMsgs);
      if (userId) {
        const savedId = await saveCareerChat(userId, {
          id: activeChatId,
          userId,
          title: userMsg.content.slice(0, 60),
          messages: finalMsgs,
          linkedResumeId: selectedResumeId === 'current' ? activeResume.id : selectedResumeId,
        });
        setActiveChatId(savedId);
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Career assistant request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunLinkedIn = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await analyzeLinkedInProfile(liForm);
      setLiResult(res);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'LinkedIn audit failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateQuestions = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await runInterviewAi({
        mode: 'generate',
        category: intCategory,
        targetRole: intRole,
        companyName: intCompany,
        resumeText: getResumeText(),
        jobDescription: intJd,
      });
      const qs = ((res.questions as Record<string, string>[]) || []).map((q, idx) => ({
        id: `q-${Date.now()}-${idx}`,
        question: q.question || '',
        focusArea: q.focusArea || '',
        starTip: q.starTip || '',
        sampleApproach: q.sampleApproach || '',
        userAnswer: '',
      }));
      setQuestions(qs);
      if (userId && qs.length) {
        const sid = await saveInterviewSession(userId, {
          id: '',
          userId,
          category: intCategory,
          targetRole: intRole,
          questions: qs,
          averageScore: 0,
        });
        setIntSessionId(sid);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to generate interview questions.');
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluateAnswer = async (qId: string) => {
    const q = questions.find((x) => x.id === qId);
    if (!q || !q.userAnswer?.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const res = await runInterviewAi({
        mode: 'evaluate',
        category: intCategory,
        targetRole: intRole,
        question: q.question,
        userAnswer: q.userAnswer,
      });
      const updated = questions.map((item) =>
        item.id === qId
          ? {
              ...item,
              score: Number(res.score) || 0,
              feedback: `${String(res.feedback || '')}\n\nImproved Sample Framing:\n${String(res.improvedAnswer || '')}`,
            }
          : item
      );
      setQuestions(updated);
      const scored = updated.filter((x) => typeof x.score === 'number');
      const avg = scored.length ? Math.round(scored.reduce((a, b) => a + (b.score || 0), 0) / scored.length) : 0;
      if (userId && intSessionId) {
        await saveInterviewSession(userId, {
          id: intSessionId,
          userId,
          category: intCategory,
          targetRole: intRole,
          questions: updated,
          averageScore: avg,
        });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  const startVoiceDictation = (qId: string) => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErr('Voice dictation is not supported in this browser. Type your response directly below.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setActiveAnswerId(qId);
    setRecording(true);
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript || '';
      setQuestions((prev) =>
        prev.map((q) => (q.id === qId ? { ...q, userAnswer: `${q.userAnswer || ''} ${transcript}`.trim() } : q))
      );
    };
    rec.onend = () => setRecording(false);
    rec.start();
  };

  const handleRunSkillGap = async () => {
    setBusy(true);
    setErr('');
    try {
      const res = await runSkillGapAnalysis({
        resumeText: getResumeText(),
        targetJob: sgTargetJob,
        jobDescription: sgJd,
      });
      setSgResult(res);
      if (userId) {
        await saveAnalysisReport(userId, {
          reportType: 'skill_gap',
          title: `Skill Gap — ${sgTargetJob}`,
          targetRole: sgTargetJob,
          overallScore: res.readinessScore,
          reportData: res as unknown as Record<string, unknown>,
        });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Skill gap analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Career Development Suite</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Conversational career strategy, LinkedIn optimization, mock interviews, and skill gap roadmaps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'assistant', label: 'Career Assistant' },
            { id: 'linkedin', label: 'LinkedIn Assistant' },
            { id: 'interview', label: 'Interview Prep' },
            { id: 'skillgap', label: 'Skill Gap Analyzer' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {!aiConfigured && (
        <div className="px-4 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          Demo Mode: AI Career Assistant, LinkedIn, Interview Prep, and Skill Gap require a server-configured GEMINI_API_KEY.
        </div>
      )}

      {err && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {err}
        </div>
      )}

      {/* TAB 1: Career Assistant */}
      {tab === 'assistant' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h2 className="text-sm font-semibold">Context & Consent</h2>
            <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={chatConsent}
                onChange={(e) => setChatConsent(e.target.checked)}
                className="mt-0.5"
              />
              <span>Share my selected resume and target job description with the Career Assistant during this session.</span>
            </label>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Active Resume / CV</label>
              <select
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="current">Current Editor ({activeResume.title})</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>{r.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Optional Target JD</label>
              <textarea
                rows={4}
                value={chatJd}
                onChange={(e) => setChatJd(e.target.value)}
                placeholder="Paste a job description for context-aware coaching..."
                className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {chats.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-slate-500">Recent Threads</p>
                {chats.slice(0, 5).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveChatId(c.id);
                      setChatMessages(c.messages);
                    }}
                    className="block w-full text-left text-xs truncate py-1 hover:text-blue-700 dark:hover:text-blue-400"
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[580px]">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-sm font-semibold">
              <MessageSquare className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              Career Strategy Assistant
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {chatMessages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask for a 90-day learning plan, project ideas, or resume feedback..."
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: LinkedIn Assistant */}
      {tab === 'linkedin' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Linkedin className="w-5 h-5 text-blue-700" />
                <h2 className="text-base font-semibold">LinkedIn Profile Optimization</h2>
              </div>
              <span className="text-xs text-slate-500">Generates copy-ready drafts (does not directly modify LinkedIn)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Target Role</label>
                <input
                  type="text"
                  value={liForm.targetRole}
                  onChange={(e) => setLiForm({ ...liForm, targetRole: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Current Headline</label>
                <input
                  type="text"
                  value={liForm.headline}
                  onChange={(e) => setLiForm({ ...liForm, headline: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Current About / Summary</label>
              <textarea
                rows={3}
                value={liForm.about}
                onChange={(e) => setLiForm({ ...liForm, about: e.target.value })}
                className="w-full p-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Experience Highlights</label>
                <textarea
                  rows={2}
                  value={liForm.experience}
                  onChange={(e) => setLiForm({ ...liForm, experience: e.target.value })}
                  className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Skills & Projects</label>
                <textarea
                  rows={2}
                  value={liForm.skills}
                  onChange={(e) => setLiForm({ ...liForm, skills: e.target.value })}
                  className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRunLinkedIn()}
              className="px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {busy ? 'Auditing Profile...' : 'Generate LinkedIn Improvements'}
            </button>
          </div>

          {liResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <h3 className="text-lg font-bold">
                Profile Completeness:{' '}
                <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">{liResult.completenessScore}/100</span>
              </h3>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">Recommended Headlines</p>
                {liResult.headlineSuggestions.map((h, i) => (
                  <p key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm">
                    {h}
                  </p>
                ))}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">Suggested About Section</p>
                <p className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm whitespace-pre-wrap">
                  {liResult.aboutSection}
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold mb-1.5">Recommended Skills</p>
                  <p className="text-slate-600 dark:text-slate-300">{liResult.skillSuggestions.join(' · ')}</p>
                </div>
                <div>
                  <p className="font-semibold mb-1.5">Content Post Ideas</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {liResult.contentIdeas.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AI Interview Preparation */}
      {tab === 'interview' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Interview Track</label>
                <select
                  value={intCategory}
                  onChange={(e) => setIntCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {INTERVIEW_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Target Role</label>
                <input
                  type="text"
                  value={intRole}
                  onChange={(e) => setIntRole(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Company (Optional)</label>
                <input
                  type="text"
                  value={intCompany}
                  onChange={(e) => setIntCompany(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <textarea
              rows={3}
              value={intJd}
              onChange={(e) => setIntJd(e.target.value)}
              placeholder="Optional job description to generate role-specific mock interview questions..."
              className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGenerateQuestions()}
                className="px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold"
              >
                {busy ? 'Preparing Questions...' : 'Generate Quick Practice Set'}
              </button>
              {onOpenMockInterview && (
                <button
                  type="button"
                  onClick={onOpenMockInterview}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Open Full AI Mock Interview Simulator
                </button>
              )}
            </div>
          </div>

          {questions.length > 0 && (
            <div className="space-y-4">
              {questions.map((q, idx) => (
                <div key={q.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">Question {idx + 1} · {q.focusArea}</p>
                      <h3 className="text-base font-semibold mt-0.5">{q.question}</h3>
                    </div>
                    {typeof q.score === 'number' && (
                      <span className="font-mono text-sm font-bold tabular-nums text-blue-700 dark:text-blue-400">
                        {q.score}/100
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">STAR Tip: {q.starTip}</p>
                  <textarea
                    rows={3}
                    value={q.userAnswer || ''}
                    onChange={(e) =>
                      setQuestions((prev) => prev.map((x) => (x.id === q.id ? { ...x, userAnswer: e.target.value } : x)))
                    }
                    placeholder="Type or dictate your answer here..."
                    className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleEvaluateAnswer(q.id)}
                      className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                    >
                      Evaluate Answer
                    </button>
                    <button
                      type="button"
                      onClick={() => startVoiceDictation(q.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                    >
                      {recording && activeAnswerId === q.id ? <MicOff className="w-3.5 h-3.5 text-red-600" /> : <Mic className="w-3.5 h-3.5" />}
                      {recording && activeAnswerId === q.id ? 'Listening...' : 'Voice Input'}
                    </button>
                  </div>
                  {q.feedback && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs whitespace-pre-wrap leading-relaxed">
                      {q.feedback}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Career Skill Gap Analyzer */}
      {tab === 'skillgap' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Target Role</label>
                <input
                  type="text"
                  value={sgTargetJob}
                  onChange={(e) => setSgTargetJob(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Resume Source</label>
                <select
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="current">Current Editor ({activeResume.title})</option>
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>
            </div>
            <textarea
              rows={4}
              value={sgJd}
              onChange={(e) => setSgJd(e.target.value)}
              placeholder="Paste target job description or required competencies..."
              className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRunSkillGap()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold"
            >
              <Compass className="w-4 h-4" />
              {busy ? 'Mapping Skill Gaps...' : 'Analyze Skill Gaps & Learning Path'}
            </button>
          </div>

          {sgResult && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h3 className="text-lg font-bold">
                  Role Readiness Estimate:{' '}
                  <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">{sgResult.readinessScore}/100</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  <div className="space-y-2">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">Existing Skills</p>
                    <ul className="space-y-1">
                      {sgResult.existingSkills.map((s, i) => (
                        <li key={i} className="flex justify-between border-b border-slate-100 dark:border-slate-800 py-1">
                          <span>{s.name}</span>
                          <span className="text-slate-500">{s.level}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-amber-700 dark:text-amber-400">Missing & Priority Skills</p>
                    <ul className="space-y-1">
                      {sgResult.missingSkills.map((s, i) => (
                        <li key={i} className="flex justify-between border-b border-slate-100 dark:border-slate-800 py-1">
                          <span>{s.name}</span>
                          <span className="text-slate-500">{s.priority} · Target: {s.targetLevel}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                  <h4 className="text-sm font-semibold">Recommended Learning Path</h4>
                  {sgResult.learningPaths.map((lp, i) => (
                    <div key={i} className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2 space-y-0.5">
                      <p className="font-semibold">{lp.phase} · {lp.duration}</p>
                      <p className="text-slate-600 dark:text-slate-300">{lp.focus}</p>
                      <p className="text-slate-500">{lp.resources}</p>
                    </div>
                  ))}
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                  <h4 className="text-sm font-semibold">Portfolio Project & Certification Ideas</h4>
                  {sgResult.projectSuggestions.map((ps, i) => (
                    <div key={i} className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2 space-y-0.5">
                      <p className="font-semibold">{ps.title}</p>
                      <p className="text-slate-600 dark:text-slate-300">{ps.description}</p>
                    </div>
                  ))}
                  {sgResult.certificationSuggestions.length > 0 && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                      <span className="font-semibold">Certifications:</span> {sgResult.certificationSuggestions.join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
