import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSearch,
  History,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { resumeToPlainText, runInterviewAi } from '../services/aiService';
import { exportTextDocumentToPdf } from '../services/exportService';
import { deleteInterviewSession, saveInterviewSession } from '../services/firestoreService';
import {
  InterviewQuestionItem,
  InterviewRubric,
  InterviewSeedContext,
  InterviewSessionRecord,
  ResumeDocument,
} from '../types/resume';

interface MockInterviewStudioProps {
  resumes: ResumeDocument[];
  activeResume: ResumeDocument;
  userId?: string;
  aiConfigured: boolean;
  sessions: InterviewSessionRecord[];
  seedContext?: InterviewSeedContext | null;
  onClearSeed?: () => void;
  onNavigateAnalyzer: () => void;
}

interface SessionDebrief {
  readinessBand: string;
  overallVerdict: string;
  topStrengths: string[];
  priorityPracticeAreas: string[];
  actionPlan: string[];
}

const INTERVIEW_TRACKS = [
  'Technical Interview',
  'Behavioral Interview',
  'HR Interview',
  'System Design & Architecture',
  'Software Engineering',
  'React & Frontend',
  'Python Interview',
  'Java Interview',
  'Data Analyst Interview',
  'Data Science',
  'AI & Machine Learning',
  'Cybersecurity',
  'Business Analyst',
  'Internship / Fresher Round',
];

const DIFFICULTY_LEVELS = ['Entry-Level', 'Mid-Level', 'Senior', 'Staff / Principal'];

export const MockInterviewStudio: React.FC<MockInterviewStudioProps> = ({
  resumes,
  activeResume,
  userId,
  aiConfigured,
  sessions,
  seedContext,
  onClearSeed,
  onNavigateAnalyzer,
}) => {
  const [selectedResumeId, setSelectedResumeId] = useState<string>(activeResume.id || 'current');
  const [category, setCategory] = useState(seedContext?.category || 'Technical Interview');
  const [difficulty, setDifficulty] = useState('Mid-Level');
  const [targetRole, setTargetRole] = useState(seedContext?.targetRole || activeResume.targetJobTitle || 'Software Engineer');
  const [companyName, setCompanyName] = useState(seedContext?.companyName || '');
  const [jobDescription, setJobDescription] = useState(seedContext?.jobDescription || '');
  const [focusAreas, setFocusAreas] = useState<string[]>(seedContext?.focusAreas || []);
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [timerMinutes, setTimerMinutes] = useState<number>(3);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(false);

  const [sessionId, setSessionId] = useState<string>('');
  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [showSampleApproach, setShowSampleApproach] = useState<boolean>(false);
  const [debrief, setDebrief] = useState<SessionDebrief | null>(null);

  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [recordingMode, setRecordingMode] = useState<'main' | 'followup' | null>(null);
  const [speaking, setSpeaking] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Sync incoming seed from Resume Analyzer / Job Matcher
  useEffect(() => {
    if (!seedContext) return;
    if (seedContext.category) setCategory(seedContext.category);
    if (seedContext.targetRole) setTargetRole(seedContext.targetRole);
    if (seedContext.companyName !== undefined) setCompanyName(seedContext.companyName);
    if (seedContext.jobDescription !== undefined) setJobDescription(seedContext.jobDescription);
    if (seedContext.focusAreas) setFocusAreas(seedContext.focusAreas);
  }, [seedContext]);

  // Countdown timer
  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) {
      if (timerRunning && secondsLeft <= 0) setTimerRunning(false);
      return;
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, secondsLeft]);

  // Cleanup speech and recognition on unmount
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const currentQuestion = questions[activeIdx] || null;

  const averageScore = useMemo(() => {
    const scored = questions.filter((q) => typeof q.score === 'number');
    if (!scored.length) return 0;
    return Math.round(scored.reduce((sum, q) => sum + (q.score || 0), 0) / scored.length);
  }, [questions]);

  const answeredCount = useMemo(
    () => questions.filter((q) => typeof q.score === 'number').length,
    [questions]
  );

  const getResumeText = (): string => {
    const doc =
      selectedResumeId === 'current'
        ? activeResume
        : resumes.find((r) => r.id === selectedResumeId) || activeResume;
    return resumeToPlainText(doc);
  };

  const speakQuestion = (text: string) => {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const resetTimerForQuestion = (minutes: number, shouldStart: boolean) => {
    if (minutes <= 0) {
      setSecondsLeft(0);
      setTimerRunning(false);
    } else {
      setSecondsLeft(minutes * 60);
      setTimerRunning(shouldStart);
    }
  };

  const handleStartSession = async () => {
    setBusy(true);
    setErrorMsg('');
    setDebrief(null);
    setShowSampleApproach(false);
    stopSpeaking();

    try {
      const res = await runInterviewAi({
        mode: 'generate',
        category,
        targetRole: targetRole || 'Software Engineer',
        companyName,
        difficulty,
        questionCount,
        focusAreas,
        resumeText: getResumeText(),
        jobDescription,
      });

      const rawQuestions = (res.questions as Record<string, string>[]) || [];
      const built: InterviewQuestionItem[] = rawQuestions.map((q, idx) => ({
        id: `mq-${Date.now()}-${idx}`,
        question: q.question || '',
        focusArea: q.focusArea || category,
        starTip: q.starTip || '',
        sampleApproach: q.sampleApproach || '',
        difficulty,
        userAnswer: '',
      }));

      setQuestions(built);
      setActiveIdx(0);
      resetTimerForQuestion(timerMinutes, timerMinutes > 0);
      if (autoSpeak && built[0]?.question) {
        speakQuestion(built[0].question);
      }

      if (userId && built.length > 0) {
        const savedId = await saveInterviewSession(userId, {
          id: '',
          userId,
          category: `${category} (${difficulty})`,
          targetRole: targetRole || 'Candidate',
          questions: built,
          averageScore: 0,
        });
        setSessionId(savedId);
      } else {
        setSessionId('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start mock interview session.');
    } finally {
      setBusy(false);
    }
  };

  const persistSessionProgress = async (updatedQuestions: InterviewQuestionItem[]) => {
    if (!userId || !sessionId) return;
    const scored = updatedQuestions.filter((q) => typeof q.score === 'number');
    const avg = scored.length
      ? Math.round(scored.reduce((acc, q) => acc + (q.score || 0), 0) / scored.length)
      : 0;
    await saveInterviewSession(userId, {
      id: sessionId,
      userId,
      category: `${category} (${difficulty})`,
      targetRole: targetRole || 'Candidate',
      questions: updatedQuestions,
      averageScore: avg,
    });
  };

  const handleEvaluateCurrent = async () => {
    if (!currentQuestion || !currentQuestion.userAnswer?.trim()) {
      setErrorMsg('Please enter or dictate your response before requesting feedback.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    setTimerRunning(false);

    try {
      const res = await runInterviewAi({
        mode: 'evaluate',
        category,
        targetRole,
        companyName,
        difficulty,
        resumeText: getResumeText(),
        question: currentQuestion.question,
        userAnswer: currentQuestion.userAnswer,
      });

      const rubricRaw = (res.rubric as Partial<InterviewRubric>) || {};
      const rubric: InterviewRubric = {
        clarity: Number(rubricRaw.clarity) || 0,
        relevance: Number(rubricRaw.relevance) || 0,
        starStructure: Number(rubricRaw.starStructure) || 0,
        depth: Number(rubricRaw.depth) || 0,
      };

      const elapsed = timerMinutes > 0 ? Math.max(0, timerMinutes * 60 - secondsLeft) : undefined;

      const updated = questions.map((item, idx) =>
        idx === activeIdx
          ? {
              ...item,
              score: Number(res.score) || 0,
              rubric,
              feedback: String(res.feedback || ''),
              strengths: Array.isArray(res.strengths) ? res.strengths.map(String) : [],
              improvements: Array.isArray(res.improvements) ? res.improvements.map(String) : [],
              communicationTips: Array.isArray(res.communicationTips) ? res.communicationTips.map(String) : [],
              improvedAnswer: String(res.improvedAnswer || ''),
              followUpQuestion: String(res.followUpQuestion || ''),
              durationSeconds: elapsed,
            }
          : item
      );

      setQuestions(updated);
      await persistSessionProgress(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Answer evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEvaluateFollowUp = async () => {
    if (!currentQuestion?.followUpQuestion || !currentQuestion.followUpAnswer?.trim()) {
      setErrorMsg('Enter your follow-up response first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await runInterviewAi({
        mode: 'followup',
        category,
        targetRole,
        question: currentQuestion.question,
        userAnswer: currentQuestion.userAnswer,
        followUpQuestion: currentQuestion.followUpQuestion,
        followUpAnswer: currentQuestion.followUpAnswer,
      });
      const updated = questions.map((item, idx) =>
        idx === activeIdx
          ? {
              ...item,
              followUpScore: Number(res.score) || 0,
              followUpFeedback: `${String(res.feedback || '')}${res.takeaway ? `\n\nKey Takeaway: ${String(res.takeaway)}` : ''}`,
            }
          : item
      );
      setQuestions(updated);
      await persistSessionProgress(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Follow-up evaluation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateDebrief = async () => {
    const scored = questions.filter((q) => typeof q.score === 'number');
    if (!scored.length) {
      setErrorMsg('Evaluate at least one interview answer before generating the final session debrief.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await runInterviewAi({
        mode: 'summary',
        category,
        targetRole,
        difficulty,
        sessionSummaryPayload: scored.map((q) => ({
          question: q.question,
          focusArea: q.focusArea,
          userAnswer: q.userAnswer,
          score: q.score,
          feedback: q.feedback,
        })),
      });
      setDebrief({
        readinessBand: String(res.readinessBand || 'Evaluated'),
        overallVerdict: String(res.overallVerdict || ''),
        topStrengths: Array.isArray(res.topStrengths) ? res.topStrengths.map(String) : [],
        priorityPracticeAreas: Array.isArray(res.priorityPracticeAreas) ? res.priorityPracticeAreas.map(String) : [],
        actionPlan: Array.isArray(res.actionPlan) ? res.actionPlan.map(String) : [],
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not build interview debrief.');
    } finally {
      setBusy(false);
    }
  };

  const toggleVoiceDictation = (target: 'main' | 'followup') => {
    if (recordingMode) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setRecordingMode(null);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        stop: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        stop: () => void;
        start: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Browser speech dictation is unavailable here. Type your response directly.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    recognitionRef.current = rec;
    setRecordingMode(target);

    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript || '';
      if (!transcript) return;
      setQuestions((prev) =>
        prev.map((q, idx) => {
          if (idx !== activeIdx) return q;
          if (target === 'main') {
            return { ...q, userAnswer: `${q.userAnswer || ''} ${transcript}`.trim() };
          }
          return { ...q, followUpAnswer: `${q.followUpAnswer || ''} ${transcript}`.trim() };
        })
      );
    };
    rec.onend = () => setRecordingMode(null);
    rec.start();
  };

  const goToQuestion = (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= questions.length) return;
    stopSpeaking();
    setActiveIdx(nextIndex);
    setShowSampleApproach(false);
    const q = questions[nextIndex];
    resetTimerForQuestion(timerMinutes, timerMinutes > 0 && typeof q?.score !== 'number');
    if (autoSpeak && q?.question) {
      speakQuestion(q.question);
    }
  };

  const handleLoadSession = (s: InterviewSessionRecord) => {
    stopSpeaking();
    setSessionId(s.id);
    setTargetRole(s.targetRole);
    setCategory(s.category.split(' (')[0] || s.category);
    setQuestions(s.questions || []);
    setActiveIdx(0);
    setDebrief(null);
    setTimerRunning(false);
    setSecondsLeft(0);
  };

  const handleExportReport = () => {
    const bodyParts: string[] = [];
    bodyParts.push(`Role: ${targetRole}${companyName ? ` @ ${companyName}` : ''}`);
    bodyParts.push(`Track: ${category} (${difficulty})`);
    bodyParts.push(`Average Score: ${averageScore}/100 (${answeredCount}/${questions.length} answered)`);
    if (debrief) {
      bodyParts.push(`\nREADINESS BAND: ${debrief.readinessBand}`);
      bodyParts.push(`VERDICT:\n${debrief.overallVerdict}`);
      if (debrief.topStrengths.length) {
        bodyParts.push(`\nTOP STRENGTHS:\n- ${debrief.topStrengths.join('\n- ')}`);
      }
      if (debrief.priorityPracticeAreas.length) {
        bodyParts.push(`\nPRIORITY PRACTICE AREAS:\n- ${debrief.priorityPracticeAreas.join('\n- ')}`);
      }
      if (debrief.actionPlan.length) {
        bodyParts.push(`\nACTION PLAN:\n- ${debrief.actionPlan.join('\n- ')}`);
      }
    }

    questions.forEach((q, idx) => {
      bodyParts.push(`\n----------------------------------------`);
      bodyParts.push(`Q${idx + 1} [${q.focusArea}]: ${q.question}`);
      if (typeof q.score === 'number') {
        bodyParts.push(`Score: ${q.score}/100`);
      }
      if (q.userAnswer) {
        bodyParts.push(`Your Answer:\n${q.userAnswer}`);
      }
      if (q.feedback) {
        bodyParts.push(`Panel Feedback:\n${q.feedback}`);
      }
      if (q.improvedAnswer) {
        bodyParts.push(`Improved Sample Framing:\n${q.improvedAnswer}`);
      }
      if (q.followUpQuestion && q.followUpAnswer) {
        bodyParts.push(`Follow-Up Probe: ${q.followUpQuestion}`);
        bodyParts.push(`Follow-Up Answer: ${q.followUpAnswer}`);
        if (q.followUpFeedback) bodyParts.push(`Follow-Up Feedback: ${q.followUpFeedback}`);
      }
    });

    exportTextDocumentToPdf(
      `Mock Interview Report — ${targetRole}`,
      `${category} · ${difficulty} · Avg Score ${averageScore}/100`,
      bodyParts.join('\n')
    );
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AI Mock Interview Studio</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Practice realistic role-specific rounds grounded in your resume, voice or text answers, live follow-up probes, and rubric scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNavigateAnalyzer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileSearch className="w-3.5 h-3.5" />
            Open Resume Analyzer
          </button>
          {questions.length > 0 && (
            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export Interview PDF
            </button>
          )}
        </div>
      </div>

      {!aiConfigured && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          Demo Mode: AI Mock Interview question generation and rubric scoring require a configured server-side GEMINI_API_KEY.
        </div>
      )}

      {seedContext && (
        <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-blue-800 dark:text-blue-300">
              Tailored from {seedContext.sourceLabel || 'Resume Diagnostics'}
            </p>
            <p className="text-slate-700 dark:text-slate-300">
              Target: <strong>{seedContext.targetRole}</strong>
              {seedContext.companyName ? ` @ ${seedContext.companyName}` : ''}
              {focusAreas.length > 0 ? ` · Probing ${focusAreas.length} identified gap(s)` : ''}
            </p>
          </div>
          {onClearSeed && (
            <button
              type="button"
              onClick={() => {
                setFocusAreas([]);
                onClearSeed();
              }}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline self-start sm:self-center"
            >
              Clear Focus Gaps
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Configuration & History */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Session Setup</h2>
              <span className="text-[11px] font-mono text-slate-500">{questionCount} Qs</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Ground Questions in Resume / CV
              </label>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Interview Track</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {INTERVIEW_TRACKS.map((track) => (
                    <option key={track}>{track}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Difficulty</label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {DIFFICULTY_LEVELS.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Questions</label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value={3}>3 Questions</option>
                    <option value={5}>5 Questions</option>
                    <option value={7}>7 Questions</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Target Role</label>
                <input
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g. Full-Stack Engineer"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Company (Optional)</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Stripe, Atlassian"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Job Description / Key Requirements (Optional)
              </label>
              <textarea
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste job responsibilities to align questions with role criteria..."
                className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {focusAreas.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Priority Gaps to Probe</p>
                <div className="flex flex-wrap gap-1.5">
                  {focusAreas.map((gap, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {gap.slice(0, 42)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Question Timer</label>
                <select
                  value={timerMinutes}
                  onChange={(e) => setTimerMinutes(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value={0}>Untimed</option>
                  <option value={2}>2 min / question</option>
                  <option value={3}>3 min / question</option>
                  <option value={5}>5 min / question</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={(e) => setAutoSpeak(e.target.checked)}
                  />
                  <span>Auto-read questions</span>
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSession()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
            >
              <Play className="w-4 h-4" />
              {busy && questions.length === 0 ? 'Generating Interview...' : questions.length > 0 ? 'Start New Interview Round' : 'Start Mock Interview'}
            </button>
          </div>

          {/* Saved Session History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-slate-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Saved Mock Sessions</h2>
              </div>
              <span className="text-xs font-mono text-slate-500">{sessions.length}</span>
            </div>

            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {userId
                  ? 'Start a mock interview to save questions, answers, and rubric scores here.'
                  : 'Sign in with Google to save interview sessions and track score progression.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {sessions.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleLoadSession(s)}
                      className={`text-left min-w-0 flex-1 hover:text-blue-700 dark:hover:text-blue-400 ${
                        sessionId === s.id ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                      }`}
                    >
                      <p className="truncate font-medium">{s.targetRole}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {s.category} · {s.questions?.length || 0} Qs
                      </p>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold tabular-nums">{s.averageScore || 0}/100</span>
                      <button
                        type="button"
                        onClick={() => void deleteInterviewSession(s.id)}
                        title="Delete session"
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Interactive Interview Stage */}
        <div className="xl:col-span-8 space-y-5">
          {questions.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto">
                <Mic className="w-6 h-6" />
              </div>
              <div className="max-w-lg mx-auto space-y-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Ready for Your Live Mock Interview</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Configure your interview track, difficulty level, and target role on the left. Questions are anchored to your actual resume projects and experience, evaluated across Clarity, Relevance, STAR Structure, and Depth, and followed up with live panel probing.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Voice dictation & audio playback</span>
                <span aria-hidden="true">·</span>
                <span>4-dimension STAR & depth rubric</span>
                <span aria-hidden="true">·</span>
                <span>Interactive follow-up probing</span>
                <span aria-hidden="true">·</span>
                <span>PDF session debrief</span>
              </div>
            </div>
          ) : (
            <>
              {/* Live Session Progress Bar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {questions.map((q, idx) => {
                    const isActive = idx === activeIdx;
                    const isScored = typeof q.score === 'number';
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => goToQuestion(idx)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums border transition-colors ${
                          isActive
                            ? 'bg-blue-700 text-white border-blue-700'
                            : isScored
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        Q{idx + 1}
                        {isScored ? ` · ${q.score}` : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-4 text-xs">
                  {timerMinutes > 0 && (
                    <div className="flex items-center gap-1.5 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span className={secondsLeft <= 20 && timerRunning ? 'text-red-600 font-bold' : ''}>
                        {formatTimer(secondsLeft)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTimerRunning(!timerRunning)}
                        className="text-[11px] text-blue-700 dark:text-blue-400 hover:underline ml-1"
                      >
                        {timerRunning ? 'Pause' : 'Start'}
                      </button>
                      <button
                        type="button"
                        onClick={() => resetTimerForQuestion(timerMinutes, false)}
                        title="Reset Timer"
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <div className="font-mono tabular-nums">
                    Avg:{' '}
                    <strong className="text-blue-700 dark:text-blue-400">
                      {answeredCount > 0 ? `${averageScore}/100` : '—'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Active Question Card */}
              {currentQuestion && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-blue-700 dark:text-blue-400">
                          Question {activeIdx + 1} of {questions.length}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{currentQuestion.focusArea}</span>
                        {currentQuestion.difficulty && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{currentQuestion.difficulty}</span>
                          </>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                        {currentQuestion.question}
                      </h2>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => (speaking ? stopSpeaking() : speakQuestion(currentQuestion.question))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {speaking ? <VolumeX className="w-3.5 h-3.5 text-blue-700" /> : <Volume2 className="w-3.5 h-3.5" />}
                        {speaking ? 'Stop Audio' : 'Read Aloud'}
                      </button>
                      {typeof currentQuestion.score === 'number' && (
                        <div className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 font-mono text-sm font-bold tabular-nums text-blue-700 dark:text-blue-300">
                          {currentQuestion.score}/100
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Coaching Hint & Approach Toggle */}
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-slate-600 dark:text-slate-300">
                        <strong className="text-slate-900 dark:text-white">STAR Strategy:</strong> {currentQuestion.starTip}
                      </p>
                      {currentQuestion.sampleApproach && (
                        <button
                          type="button"
                          onClick={() => setShowSampleApproach(!showSampleApproach)}
                          className="text-blue-700 dark:text-blue-400 font-semibold hover:underline shrink-0"
                        >
                          {showSampleApproach ? 'Hide Answer Framework' : 'Show Answer Framework'}
                        </button>
                      )}
                    </div>
                    {showSampleApproach && currentQuestion.sampleApproach && (
                      <p className="text-slate-600 dark:text-slate-400 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                        <strong className="text-slate-800 dark:text-slate-200">Recommended Structure:</strong>{' '}
                        {currentQuestion.sampleApproach}
                      </p>
                    )}
                  </div>

                  {/* Answer Input */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Your Spoken or Written Response
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {(currentQuestion.userAnswer || '').trim().split(/\s+/).filter(Boolean).length} words
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      value={currentQuestion.userAnswer || ''}
                      onChange={(e) =>
                        setQuestions((prev) =>
                          prev.map((q, idx) => (idx === activeIdx ? { ...q, userAnswer: e.target.value } : q))
                        )
                      }
                      placeholder="Structure your answer clearly (Situation, Task, Action, measurable Result) or use Voice Input..."
                      className="w-full p-3.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 leading-relaxed"
                    />
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEvaluateCurrent()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {busy ? 'Evaluating...' : typeof currentQuestion.score === 'number' ? 'Re-Evaluate Answer' : 'Submit & Score Answer'}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleVoiceDictation('main')}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium ${
                          recordingMode === 'main'
                            ? 'border-red-300 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                            : 'border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {recordingMode === 'main' ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {recordingMode === 'main' ? 'Stop Recording' : 'Voice Dictation'}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={activeIdx === 0}
                        onClick={() => goToQuestion(activeIdx - 1)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Prev
                      </button>
                      <button
                        type="button"
                        disabled={activeIdx >= questions.length - 1}
                        onClick={() => goToQuestion(activeIdx + 1)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
                      >
                        Next <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Rubric Evaluation & Dynamic Follow-Up */}
                  {typeof currentQuestion.score === 'number' && (
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
                      {currentQuestion.rubric && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            { label: 'Clarity', val: currentQuestion.rubric.clarity },
                            { label: 'Relevance', val: currentQuestion.rubric.relevance },
                            { label: 'STAR Structure', val: currentQuestion.rubric.starStructure },
                            { label: 'Technical Depth', val: currentQuestion.rubric.depth },
                          ].map((r) => (
                            <div key={r.label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-600 dark:text-slate-400">{r.label}</span>
                                <span className="font-mono font-bold tabular-nums">{r.val}/100</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    r.val >= 75 ? 'bg-emerald-600' : r.val >= 55 ? 'bg-amber-500' : 'bg-red-600'
                                  }`}
                                  style={{ width: `${Math.min(100, Math.max(0, r.val))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {currentQuestion.feedback && (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                          <p className="font-semibold text-slate-900 dark:text-white">Panel Feedback</p>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {currentQuestion.feedback}
                          </p>
                        </div>
                      )}

                      {((currentQuestion.strengths && currentQuestion.strengths.length > 0) ||
                        (currentQuestion.improvements && currentQuestion.improvements.length > 0)) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {currentQuestion.strengths && currentQuestion.strengths.length > 0 && (
                            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1.5">
                              <p className="font-semibold text-emerald-700 dark:text-emerald-400">What Worked Well</p>
                              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                                {currentQuestion.strengths.map((s, i) => <li key={i}>{s}</li>)}
                              </ul>
                            </div>
                          )}
                          {currentQuestion.improvements && currentQuestion.improvements.length > 0 && (
                            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 space-y-1.5">
                              <p className="font-semibold text-amber-700 dark:text-amber-400">Tighten Before Interview Day</p>
                              <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                                {currentQuestion.improvements.map((imp, i) => <li key={i}>{imp}</li>)}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {currentQuestion.improvedAnswer && (
                        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/30 dark:bg-blue-950/20 space-y-1.5 text-xs">
                          <p className="font-semibold text-blue-700 dark:text-blue-300">
                            Stronger Sample Framing (Grounded in Your Resume)
                          </p>
                          <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {currentQuestion.improvedAnswer}
                          </p>
                        </div>
                      )}

                      {/* Live Follow-Up Probe */}
                      {currentQuestion.followUpQuestion && (
                        <div className="p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[11px] font-mono uppercase tracking-wider text-blue-700 dark:text-blue-400">
                                Live Follow-Up Probe
                              </p>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                                {currentQuestion.followUpQuestion}
                              </p>
                            </div>
                            {typeof currentQuestion.followUpScore === 'number' && (
                              <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                                {currentQuestion.followUpScore}/100
                              </span>
                            )}
                          </div>

                          <textarea
                            rows={2}
                            value={currentQuestion.followUpAnswer || ''}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((q, idx) => (idx === activeIdx ? { ...q, followUpAnswer: e.target.value } : q))
                              )
                            }
                            placeholder="Answer the interviewer's follow-up probe..."
                            className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                          />

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleEvaluateFollowUp()}
                              className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                            >
                              {busy ? 'Reviewing...' : 'Submit Follow-Up'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleVoiceDictation('followup')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                            >
                              {recordingMode === 'followup' ? <MicOff className="w-3 h-3 text-red-600" /> : <Mic className="w-3 h-3" />}
                              {recordingMode === 'followup' ? 'Stop' : 'Speak'}
                            </button>
                          </div>

                          {currentQuestion.followUpFeedback && (
                            <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                              {currentQuestion.followUpFeedback}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* End-of-Session Hiring Panel Debrief */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Session Readiness Debrief</h3>
                      <p className="text-xs text-slate-500">
                        {answeredCount} of {questions.length} questions scored · Average {averageScore}/100
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || answeredCount === 0}
                    onClick={() => void handleGenerateDebrief()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {busy ? 'Building Debrief...' : 'Generate Panel Debrief'}
                  </button>
                </div>

                {debrief && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Assessment: <span className="text-blue-700 dark:text-blue-400">{debrief.readinessBand}</span>
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{debrief.overallVerdict}</p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">Consistent Strengths</p>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {debrief.topStrengths.map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <p className="font-semibold text-amber-700 dark:text-amber-400">Priority Practice Areas</p>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {debrief.priorityPracticeAreas.map((p, i) => <li key={i}>{p}</li>)}
                        </ul>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <p className="font-semibold text-blue-700 dark:text-blue-400">Next Drill Plan</p>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {debrief.actionPlan.map((a, i) => <li key={i}>{a}</li>)}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
