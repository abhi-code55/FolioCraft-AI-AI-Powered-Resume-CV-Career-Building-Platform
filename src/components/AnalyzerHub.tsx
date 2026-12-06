import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Download, FileSearch, History, Mic, Sparkles, Target, Trash2, Upload } from 'lucide-react';
import {
  improveResumeText,
  resumeToPlainText,
  runAtsCheck,
  runJobMatch,
  runResumeAnalysis,
  uploadAndParseResumeFile,
} from '../services/aiService';
import { exportTextDocumentToPdf } from '../services/exportService';
import { deleteAnalysisReport, saveAnalysisReport } from '../services/firestoreService';
import {
  AnalysisReportRecord,
  AtsCheckResult,
  InterviewSeedContext,
  JobMatchResult,
  ResumeAnalysisResult,
  ResumeDocument,
} from '../types/resume';

interface AnalyzerHubProps {
  resumes: ResumeDocument[];
  activeResume: ResumeDocument;
  reports: AnalysisReportRecord[];
  userId?: string;
  aiConfigured: boolean;
  onCreateTailoredCopy: (baseResume: ResumeDocument, jobTitle: string, companyName: string) => Promise<void>;
  onStartMockInterview: (seed: InterviewSeedContext) => void;
}

export const AnalyzerHub: React.FC<AnalyzerHubProps> = ({
  resumes,
  activeResume,
  reports,
  userId,
  aiConfigured,
  onCreateTailoredCopy,
  onStartMockInterview,
}) => {
  const [subTab, setSubTab] = useState<'analyzer' | 'ats' | 'matcher' | 'rewrite'>('analyzer');
  const [selectedResumeId, setSelectedResumeId] = useState<string>(activeResume.id || 'current');
  const [customResumeText, setCustomResumeText] = useState('');
  const [uploadedMeta, setUploadedMeta] = useState<{ fileName: string; fileType: string } | null>(null);

  const [targetRole, setTargetRole] = useState(activeResume.targetJobTitle || 'Software Engineer');
  const [companyName, setCompanyName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [jobDescription, setJobDescription] = useState('');

  const [rewriteStyle, setRewriteStyle] = useState('Professional');
  const [rewriteInput, setRewriteInput] = useState('');
  const [rewriteOutput, setRewriteOutput] = useState<{
    improvedText: string;
    bulletPoints: string[];
    changesSummary: string[];
    verificationNotes: string;
  } | null>(null);

  const [analysisResult, setAnalysisResult] = useState<ResumeAnalysisResult | null>(null);
  const [atsResult, setAtsResult] = useState<AtsCheckResult | null>(null);
  const [matchResult, setMatchResult] = useState<JobMatchResult | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const getSelectedResumeDoc = (): ResumeDocument => {
    if (selectedResumeId === 'current') return activeResume;
    return resumes.find((r) => r.id === selectedResumeId) || activeResume;
  };

  const getEffectiveText = (): string => {
    if (customResumeText.trim()) return customResumeText.trim();
    return resumeToPlainText(getSelectedResumeDoc());
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await uploadAndParseResumeFile(file);
      setCustomResumeText(res.extractedText);
      setUploadedMeta({ fileName: res.fileName, fileType: res.fileType });
      setInfoMsg(`Extracted ${res.extractedText.length} characters from ${res.fileName}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'File parsing failed.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRunAnalysis = async () => {
    const text = getEffectiveText();
    if (text.length < 40) {
      setErrorMsg('Please select a populated resume, upload a PDF/DOCX/TXT, or paste resume text.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await runResumeAnalysis(text, targetRole);
      setAnalysisResult(res);
      if (userId) {
        await saveAnalysisReport(userId, {
          reportType: 'resume_analysis',
          title: `Resume Audit — ${targetRole || 'General'}`,
          targetRole,
          overallScore: res.overallScore,
          reportData: res as unknown as Record<string, unknown>,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunAts = async () => {
    const text = getEffectiveText();
    if (text.length < 40) {
      setErrorMsg('Please provide resume content or upload a file first.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await runAtsCheck(text, uploadedMeta?.fileType || 'PDF / Structured', targetRole);
      setAtsResult(res);
      if (userId) {
        await saveAnalysisReport(userId, {
          reportType: 'ats_check',
          title: `ATS Check — ${uploadedMeta?.fileName || getSelectedResumeDoc().title}`,
          targetRole,
          overallScore: res.atsScore,
          reportData: res as unknown as Record<string, unknown>,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ATS check failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunJobMatch = async () => {
    const text = getEffectiveText();
    if (text.length < 40 || jobDescription.trim().length < 30) {
      setErrorMsg('Provide both resume content and a job description to compare.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await runJobMatch({
        resumeText: text,
        jobDescription,
        jobTitle: jobTitle || targetRole,
        companyName,
      });
      setMatchResult(res);
      if (userId) {
        await saveAnalysisReport(userId, {
          reportType: 'job_match',
          title: `Job Match — ${jobTitle || targetRole}${companyName ? ` @ ${companyName}` : ''}`,
          targetRole: jobTitle || targetRole,
          companyName,
          overallScore: res.matchScore,
          reportData: res as unknown as Record<string, unknown>,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Job match failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunRewrite = async () => {
    if (!rewriteInput.trim()) {
      setErrorMsg('Paste the bullet point, summary, or section text you want to rewrite.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await improveResumeText({
        originalText: rewriteInput,
        contextType: 'resume section',
        style: rewriteStyle,
        targetJobDescription: jobDescription || undefined,
      });
      setRewriteOutput(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rewrite failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Resume Diagnostics & Job Matching</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Audit formatting, parsing compatibility, 13 scoring dimensions, and job description alignment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'analyzer', label: 'Resume Analyzer' },
            { id: 'ats', label: 'ATS Checker' },
            { id: 'matcher', label: 'Job Matcher' },
            { id: 'rewrite', label: 'AI Rewrite Lab' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!aiConfigured && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          Demo / Manual Mode: GEMINI_API_KEY is not configured. Upload and text extraction still work, while AI scoring requests require a configured server API key (we never generate fake AI scores).
        </div>
      )}

      {/* Shared Source Selector */}
      {subTab !== 'rewrite' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Select Saved Resume / CV
              </label>
              <select
                value={selectedResumeId}
                onChange={(e) => {
                  setSelectedResumeId(e.target.value);
                  setCustomResumeText('');
                  setUploadedMeta(null);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="current">Current Editor Document ({activeResume.title})</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>{r.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Target Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Data Analyst, Backend Engineer"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex items-center gap-2">
              <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" onChange={handleFileUpload} className="hidden" />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Upload className="w-4 h-4" />
                {uploadedMeta ? `Uploaded: ${uploadedMeta.fileName}` : 'Upload PDF / DOCX / TXT'}
              </button>
            </div>
          </div>

          <details className="text-xs">
            <summary className="cursor-pointer text-slate-500 hover:text-slate-900 dark:hover:text-white">
              Or paste / inspect extracted resume text
            </summary>
            <textarea
              rows={5}
              value={customResumeText}
              onChange={(e) => setCustomResumeText(e.target.value)}
              placeholder="Paste raw resume text here if you prefer not to upload a file..."
              className="mt-2 w-full p-3 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </details>
        </div>
      )}

      {infoMsg && <p className="text-xs text-emerald-700 dark:text-emerald-300">{infoMsg}</p>}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: Resume Analyzer */}
      {subTab === 'analyzer' && (
        <div className="space-y-6">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRunAnalysis()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            <FileSearch className="w-4 h-4" />
            {busy ? 'Analyzing Resume...' : 'Run 13-Point Resume Analysis'}
          </button>

          {analysisResult && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Career Level: {analysisResult.careerLevel}</p>
                    <h2 className="text-xl font-bold mt-1">
                      Overall Resume Score:{' '}
                      <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
                        {analysisResult.overallScore}/100
                      </span>
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onStartMockInterview({
                          category: 'Technical Interview',
                          targetRole: targetRole || 'Software Engineer',
                          focusAreas: [...analysisResult.weaknesses, ...analysisResult.actionableRecommendations].slice(0, 6),
                          sourceLabel: `Resume Audit (${analysisResult.overallScore}/100)`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                    >
                      <Mic className="w-3.5 h-3.5" /> Practice Interview on Gaps
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportTextDocumentToPdf(
                          `Resume Analysis Report - ${targetRole}`,
                          `Overall Score: ${analysisResult.overallScore}/100 · Level: ${analysisResult.careerLevel}`,
                          `${analysisResult.disclaimer}\n\nSTRENGTHS:\n${analysisResult.strengths.join('\n')}\n\nWEAKNESSES:\n${analysisResult.weaknesses.join('\n')}\n\nRECOMMENDATIONS:\n${analysisResult.actionableRecommendations.join('\n')}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Report PDF
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {analysisResult.disclaimer || 'Note: ATS and resume scores are algorithmic estimates, not guarantees of employer screening outcomes.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                  {Object.entries(analysisResult.breakdown).map(([k, val]) => (
                    <div key={k} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="capitalize text-slate-700 dark:text-slate-300">{k.replace(/([A-Z])/g, ' $1')}</span>
                        <span className="font-mono tabular-nums font-semibold">{val}/100</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${val >= 75 ? 'bg-emerald-600' : val >= 50 ? 'bg-amber-500' : 'bg-red-600'}`}
                          style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Strengths</h3>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {analysisResult.strengths.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">Priority Improvements</h3>
                  <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {analysisResult.actionableRecommendations.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATS Checker */}
      {subTab === 'ats' && (
        <div className="space-y-6">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRunAts()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            {busy ? 'Auditing ATS Compatibility...' : 'Run ATS Parsing & Structure Check'}
          </button>

          {atsResult && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold">
                      ATS Compatibility Estimate:{' '}
                      <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">{atsResult.atsScore}/100</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">{atsResult.disclaimer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      exportTextDocumentToPdf(
                        'ATS Compatibility Report',
                        `Estimated ATS Score: ${atsResult.atsScore}/100`,
                        `${atsResult.disclaimer}\n\nHeading Audit: ${atsResult.headingAudit}\nDate Consistency: ${atsResult.dateConsistencyCheck}\nKeywords: ${atsResult.keywordDensityNotes}\n\nRecommendations:\n${atsResult.recommendations.join('\n')}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> Export ATS PDF
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {atsResult.recognizedSections.map((sec, idx) => (
                    <div key={idx} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold">
                        {sec.present ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        )}
                        <span>{sec.section}</span>
                      </div>
                      <p className="text-slate-500">{sec.present ? 'Detected' : 'Missing'}</p>
                    </div>
                  ))}
                </div>

                {atsResult.parsingHazards.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h3 className="text-sm font-semibold">Detected Parsing Hazards</h3>
                    {atsResult.parsingHazards.map((h, i) => (
                      <div key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                        <p className="font-semibold">
                          [{h.severity.toUpperCase()}] {h.issue}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400">Fix: {h.fix}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Job Description Matcher */}
      {subTab === 'matcher' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Company Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Stripe"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Job Title</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Senior Frontend Engineer"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Paste Target Job Description</label>
              <textarea
                rows={6}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste responsibilities, required skills, and qualifications..."
                className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunJobMatch()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
              >
                <Target className="w-4 h-4" />
                {busy ? 'Comparing Resume & JD...' : 'Analyze Job Match'}
              </button>
              <button
                type="button"
                onClick={() =>
                  void onCreateTailoredCopy(
                    getSelectedResumeDoc(),
                    jobTitle || targetRole || 'Target Role',
                    companyName
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Create Separate Tailored Resume Copy
              </button>
            </div>
          </div>

          {matchResult && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold">
                    Job Match Score:{' '}
                    <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">{matchResult.matchScore}/100</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">{matchResult.disclaimer}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onStartMockInterview({
                        category: 'Technical Interview',
                        targetRole: jobTitle || targetRole || 'Target Role',
                        companyName,
                        jobDescription,
                        focusAreas: [...matchResult.missingSkills, ...matchResult.missingKeywords].slice(0, 6),
                        sourceLabel: `Job Match (${matchResult.matchScore}/100)`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    <Mic className="w-3.5 h-3.5" /> Launch Role Mock Interview
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportTextDocumentToPdf(
                        `Job Match Report - ${jobTitle || targetRole}`,
                        `Company: ${companyName || 'Target'} · Match Score: ${matchResult.matchScore}/100`,
                        `Matching Skills: ${matchResult.matchingSkills.join(', ')}\nMissing Skills: ${matchResult.missingSkills.join(', ')}\nMissing Keywords: ${matchResult.missingKeywords.join(', ')}\n\nTailoring Suggestions:\n${matchResult.tailoringSuggestions.join('\n')}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Match PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-400">Matching Skills</p>
                  <p className="text-slate-700 dark:text-slate-300">{matchResult.matchingSkills.join(' · ') || 'None detected'}</p>
                </div>
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-semibold text-amber-700 dark:text-amber-400">Missing Skills</p>
                  <p className="text-slate-700 dark:text-slate-300">{matchResult.missingSkills.join(' · ') || 'None'}</p>
                </div>
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-semibold text-blue-700 dark:text-blue-400">Missing Keywords</p>
                  <p className="text-slate-700 dark:text-slate-300">{matchResult.missingKeywords.join(' · ') || 'None'}</p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Section-Specific Recommendations</h3>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {matchResult.sectionRecommendations.map((sr, i) => (
                    <li key={i}>
                      <span className="font-semibold">{sr.section}:</span> {sr.recommendation}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AI Rewrite Lab */}
      {subTab === 'rewrite' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Side-by-Side Resume Improvement Lab</h2>
            <select
              value={rewriteStyle}
              onChange={(e) => setRewriteStyle(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option>Professional</option>
              <option>Concise</option>
              <option>Technical</option>
              <option>Leadership</option>
              <option>Entry-level</option>
              <option>Executive</option>
              <option>Academic</option>
            </select>
          </div>
          <textarea
            rows={5}
            value={rewriteInput}
            onChange={(e) => setRewriteInput(e.target.value)}
            placeholder="Paste any bullet points, summary, or project description to rewrite..."
            className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRunRewrite()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            <Sparkles className="w-4 h-4" />
            {busy ? 'Rewriting...' : 'Compare AI Rewrite'}
          </button>

          {rewriteOutput && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                <p className="text-xs font-semibold text-slate-500">Original</p>
                <p className="text-sm whitespace-pre-wrap">{rewriteInput}</p>
              </div>
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Improved ({rewriteStyle})</p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(rewriteOutput.improvedText)}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
                <p className="text-sm whitespace-pre-wrap">{rewriteOutput.improvedText}</p>
                {rewriteOutput.bulletPoints.length > 0 && (
                  <ul className="list-disc pl-4 text-xs space-y-1 pt-2">
                    {rewriteOutput.bulletPoints.map((b, i) => <li key={i}>{b}</li>)}
                  </ul>
                )}
                <p className="text-xs text-amber-700 dark:text-amber-300 pt-2">{rewriteOutput.verificationNotes}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Saved Diagnostic Report Archive */}
      {reports.filter((r) => r.reportType !== 'skill_gap').length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Saved Diagnostic Reports</h3>
            </div>
            <span className="text-xs text-slate-500">Click any report to view full breakdown</span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {reports
              .filter((r) => r.reportType !== 'skill_gap')
              .slice(0, 8)
              .map((rep) => (
                <div key={rep.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      if (rep.reportType === 'resume_analysis') {
                        setAnalysisResult(rep.reportData as unknown as ResumeAnalysisResult);
                        if (rep.targetRole) setTargetRole(rep.targetRole);
                        setSubTab('analyzer');
                      } else if (rep.reportType === 'ats_check') {
                        setAtsResult(rep.reportData as unknown as AtsCheckResult);
                        if (rep.targetRole) setTargetRole(rep.targetRole);
                        setSubTab('ats');
                      } else if (rep.reportType === 'job_match') {
                        setMatchResult(rep.reportData as unknown as JobMatchResult);
                        if (rep.targetRole) setJobTitle(rep.targetRole);
                        if (rep.companyName) setCompanyName(rep.companyName);
                        setSubTab('matcher');
                      }
                    }}
                    className="text-left min-w-0 flex-1 hover:text-blue-700 dark:hover:text-blue-400"
                  >
                    <p className="font-semibold truncate">{rep.title}</p>
                    <p className="text-[11px] text-slate-500 uppercase tracking-wide">
                      {rep.reportType.replace('_', ' ')}
                    </p>
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono font-bold tabular-nums text-blue-700 dark:text-blue-400">
                      {rep.overallScore}/100
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteAnalysisReport(rep.id)}
                      title="Delete report"
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
