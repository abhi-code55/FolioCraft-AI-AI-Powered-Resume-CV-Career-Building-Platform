import React, { useState } from 'react';
import { Copy, Download, FileText, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { generateCoverLetterAi, resumeToPlainText } from '../services/aiService';
import { exportTextDocumentToDocx, exportTextDocumentToPdf } from '../services/exportService';
import { deleteCoverLetterDoc, saveCoverLetterDoc } from '../services/firestoreService';
import { CoverLetterDocument, ResumeDocument } from '../types/resume';

interface CoverLetterStudioProps {
  resumes: ResumeDocument[];
  activeResume: ResumeDocument;
  coverLetters: CoverLetterDocument[];
  userId?: string;
  aiConfigured: boolean;
  onRequestSignIn: () => void;
}

const LETTER_TYPES = [
  'Job-Specific Cover Letter',
  'Professional Cover Letter',
  'Internship Cover Letter',
  'Fresher Cover Letter',
  'Experienced Professional',
  'Career Change',
  'Academic Cover Letter',
  'Short Cover Letter',
  'Formal Cover Letter',
];

export const CoverLetterStudio: React.FC<CoverLetterStudioProps> = ({
  resumes,
  activeResume,
  coverLetters,
  userId,
  aiConfigured,
  onRequestSignIn,
}) => {
  const [selectedLetterId, setSelectedLetterId] = useState<string>('');
  const [title, setTitle] = useState('Software Engineer Cover Letter');
  const [resumeId, setResumeId] = useState<string>(activeResume.id || 'current');
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [hiringManager, setHiringManager] = useState('');
  const [industry, setIndustry] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('Mid-Level');
  const [tone, setTone] = useState('Confident & Professional');
  const [letterType, setLetterType] = useState('Job-Specific Cover Letter');
  const [jobDescription, setJobDescription] = useState('');
  const [content, setContent] = useState('');
  const [refineNote, setRefineNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const getResumeText = () => {
    const doc = resumeId === 'current' ? activeResume : resumes.find((r) => r.id === resumeId) || activeResume;
    return resumeToPlainText(doc);
  };

  const handleGenerate = async () => {
    if (!jobTitle.trim() || !companyName.trim()) {
      setErr('Please enter at least the Target Job Title and Company Name.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await generateCoverLetterAi({
        resumeText: getResumeText(),
        jobTitle,
        companyName,
        jobDescription,
        hiringManager,
        industry,
        experienceLevel,
        tone,
        letterType,
      });
      setTitle(res.title || `${jobTitle} — ${companyName}`);
      setContent(res.content || '');
      setMsg('Cover letter draft generated. Review and customize before sending.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to generate cover letter.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefine = async () => {
    if (!content.trim() || !refineNote.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const res = await generateCoverLetterAi({
        jobTitle,
        companyName,
        jobDescription,
        tone,
        letterType,
        existingContent: content,
        refineInstruction: refineNote,
      });
      setContent(res.content || content);
      setRefineNote('');
      setMsg('Cover letter updated.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to refine cover letter.');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!userId) {
      onRequestSignIn();
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const savedId = await saveCoverLetterDoc(userId, {
        id: selectedLetterId,
        userId,
        title: title || `${jobTitle || 'Role'} Cover Letter`,
        jobTitle,
        companyName,
        hiringManager,
        tone,
        letterType,
        content,
        resumeId: resumeId === 'current' ? activeResume.id : resumeId,
      });
      setSelectedLetterId(savedId);
      setMsg('Cover letter saved to your workspace.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save cover letter.');
    } finally {
      setBusy(false);
    }
  };

  const loadSaved = (cl: CoverLetterDocument) => {
    setSelectedLetterId(cl.id);
    setTitle(cl.title);
    setJobTitle(cl.jobTitle);
    setCompanyName(cl.companyName);
    setHiringManager(cl.hiringManager || '');
    setTone(cl.tone);
    setLetterType(cl.letterType);
    setContent(cl.content);
  };

  const startNew = () => {
    setSelectedLetterId('');
    setTitle('New Cover Letter');
    setJobTitle('');
    setCompanyName('');
    setHiringManager('');
    setContent('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">AI Cover Letter Studio</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Generate, customize, save multiple versions, and export PDF or Word cover letters grounded in your resume.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Plus className="w-4 h-4" /> New Version
        </button>
      </div>

      {!aiConfigured && (
        <div className="px-4 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
          Demo / Manual Mode: Edit, save, and export cover letters freely. Server GEMINI_API_KEY is required for AI generation.
        </div>
      )}

      {msg && <p className="text-xs text-emerald-700 dark:text-emerald-300">{msg}</p>}
      {err && <p className="text-xs text-red-600 dark:text-red-400">{err}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs + Saved List */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold">Letter Configuration</h2>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Source Resume / CV</label>
              <select
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="current">Current Editor Document ({activeResume.title})</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>{r.title}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Job Title</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Product Analyst"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Company Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Corp"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Hiring Manager (Optional)</label>
                <input
                  type="text"
                  value={hiringManager}
                  onChange={(e) => setHiringManager(e.target.value)}
                  placeholder="Jordan Lee"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Industry</label>
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="FinTech / Healthcare"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Letter Type</label>
                <select
                  value={letterType}
                  onChange={(e) => setLetterType(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {LETTER_TYPES.map((lt) => (
                    <option key={lt}>{lt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Writing Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option>Confident & Professional</option>
                  <option>Formal & Executive</option>
                  <option>Enthusiastic & Concise</option>
                  <option>Academic & Research-Focused</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Experience Level</label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option>Student / Intern</option>
                <option>Fresher / Entry-Level</option>
                <option>Mid-Level</option>
                <option>Senior / Lead</option>
                <option>Executive</option>
                <option>Academic / PhD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Target Job Description</label>
              <textarea
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste job requirements..."
                className="w-full p-2.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerate()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              <Sparkles className="w-4 h-4" />
              {busy ? 'Generating...' : 'Generate Tailored Cover Letter'}
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold">Saved Versions ({coverLetters.length})</h3>
            {coverLetters.length === 0 ? (
              <p className="text-xs text-slate-500">No saved cover letters yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {coverLetters.map((cl) => (
                  <div key={cl.id} className="py-2.5 flex items-center justify-between gap-2">
                    <button type="button" onClick={() => loadSaved(cl)} className="text-left min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{cl.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{cl.companyName} · {cl.letterType}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteCoverLetterDoc(cl.id)}
                      className="text-red-600 p-1 hover:bg-red-50 dark:hover:bg-red-950 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Editor */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-base font-bold bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none flex-1 min-w-[200px]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(content)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
              <button
                type="button"
                onClick={() => exportTextDocumentToPdf(title, `${jobTitle} · ${companyName}`, content)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" /> PDF
              </button>
              <button
                type="button"
                onClick={() => void exportTextDocumentToDocx(title, `${jobTitle} · ${companyName}`, content)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <FileText className="w-3.5 h-3.5" /> DOCX
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" /> Save
              </button>
            </div>
          </div>

          <textarea
            rows={18}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Your cover letter content appears here. You can write from scratch or generate a tailored draft from the left panel..."
            className="w-full p-4 text-sm leading-relaxed rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 font-sans"
          />

          <div className="flex gap-2">
            <input
              type="text"
              value={refineNote}
              onChange={(e) => setRefineNote(e.target.value)}
              placeholder="Ask AI to refine (e.g. 'Make shorter and emphasize React leadership')..."
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={busy || !content.trim()}
              onClick={() => void handleRefine()}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold disabled:opacity-40"
            >
              Rewrite
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
