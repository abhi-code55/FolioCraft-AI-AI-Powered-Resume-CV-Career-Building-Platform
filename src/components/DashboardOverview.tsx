import React, { useState } from 'react';
import { Copy, Download, Edit3, FileSearch, FileText, Mic, Plus, Trash2 } from 'lucide-react';
import { exportResumeToDocx, exportResumeToPdf } from '../services/exportService';
import {
  deleteAnalysisReport,
  deleteCoverLetterDoc,
  deleteInterviewSession,
  deleteResumeDoc,
  saveResumeDoc,
} from '../services/firestoreService';
import {
  ActivityLogRecord,
  AnalysisReportRecord,
  CoverLetterDocument,
  InterviewSessionRecord,
  ResumeDocument,
  UserProfile,
} from '../types/resume';

interface DashboardOverviewProps {
  profile: UserProfile | null;
  resumes: ResumeDocument[];
  coverLetters: CoverLetterDocument[];
  reports: AnalysisReportRecord[];
  interviewSessions: InterviewSessionRecord[];
  activities: ActivityLogRecord[];
  onCreateNew: (docType: 'resume' | 'cv', useSample?: boolean) => void;
  onOpenResume: (doc: ResumeDocument) => void;
  onNavigateTab: (tab: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  profile,
  resumes,
  coverLetters,
  reports,
  interviewSessions,
  activities,
  onCreateNew,
  onOpenResume,
  onNavigateTab,
}) => {
  const [docFilter, setDocFilter] = useState<'all' | 'resume' | 'cv' | 'tailored'>('all');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');

  const filteredDocs = resumes.filter((r) => {
    if (docFilter === 'resume') return r.docType === 'resume' && !r.isTailored;
    if (docFilter === 'cv') return r.docType === 'cv';
    if (docFilter === 'tailored') return Boolean(r.isTailored);
    return true;
  });

  const latestScore = reports[0]?.overallScore;

  const handleDuplicate = async (doc: ResumeDocument) => {
    if (!profile) return;
    await saveResumeDoc(profile.uid, {
      ...doc,
      id: '',
      title: `${doc.title} (Copy)`,
    });
  };

  const handleRenameSubmit = async (doc: ResumeDocument) => {
    if (!profile || !renameVal.trim()) return;
    await saveResumeDoc(profile.uid, { ...doc, title: renameVal.trim() });
    setRenameId(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Welcome back{profile?.displayName ? `, ${profile.displayName}` : ''}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {profile?.targetRole ? `Target Role: ${profile.targetRole} · ` : ''}
            Plan: {profile?.plan === 'pro' ? 'Career Pro' : 'Starter Free'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onCreateNew('resume', false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> New Resume
          </button>
          <button
            type="button"
            onClick={() => onCreateNew('cv', false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Plus className="w-4 h-4" /> New Academic CV
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('mock-interview')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Mic className="w-4 h-4 text-blue-700 dark:text-blue-400" /> AI Mock Interview
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('analyzer')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileSearch className="w-4 h-4 text-blue-700 dark:text-blue-400" /> Analyze Resume
          </button>
          <button
            type="button"
            onClick={() => onCreateNew('resume', true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            Load Sample Resume
          </button>
        </div>
      </div>

      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
        <div className="p-5 space-y-1">
          <p className="text-xs text-slate-500">Resumes & CVs</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{resumes.length}</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-slate-500">Cover Letters</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{coverLetters.length}</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-slate-500">Diagnostic Reports</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{reports.length}</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-slate-500">Mock Interviews</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{interviewSessions.length}</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-slate-500">Latest Analysis Score</p>
          <p className="font-mono text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
            {typeof latestScore === 'number' ? `${latestScore}/100` : '—'}
          </p>
        </div>
      </div>

      {/* Documents Manager */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">My Documents</h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {[
              { id: 'all', label: 'All' },
              { id: 'resume', label: 'Resumes' },
              { id: 'cv', label: 'CVs' },
              { id: 'tailored', label: 'Job-Specific' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDocFilter(f.id as typeof docFilter)}
                className={`px-3 py-1 text-xs font-medium rounded-md ${
                  docFilter === f.id ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <FileText className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400">No documents in this category yet.</p>
            <button
              type="button"
              onClick={() => onCreateNew('resume', true)}
              className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
            >
              Create From Sample Resume
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredDocs.map((doc) => (
              <div key={doc.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {renameId === doc.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        className="px-2 py-1 text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameSubmit(doc)}
                        className="text-xs font-semibold text-blue-700"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenResume(doc)}
                        className="text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 truncate block"
                      >
                        {doc.title}
                      </button>
                      <p className="text-xs text-slate-500">
                        {doc.docType.toUpperCase()}
                        {doc.cvCategory ? ` · ${doc.cvCategory}` : ''}
                        {doc.isTailored ? ' · Tailored Version' : ''}
                        {doc.targetJobTitle ? ` · ${doc.targetJobTitle}` : ''}
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenResume(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => exportResumeToPdf(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportResumeToDocx(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    DOCX
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDuplicate(doc)}
                    title="Duplicate"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameId(doc.id);
                      setRenameVal(doc.title);
                    }}
                    className="px-2 py-1.5 text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => profile && void deleteResumeDoc(profile.uid, doc.id, doc.title)}
                    className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950 rounded-lg"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Diagnostic Reports & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Saved Analysis & ATS Reports</h3>
            <button type="button" onClick={() => onNavigateTab('analyzer')} className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Run New Check
            </button>
          </div>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500">No saved reports yet.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {reports.slice(0, 8).map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-slate-500">{r.reportType.replace('_', ' ')}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold tabular-nums">{r.overallScore}/100</span>
                    <button type="button" onClick={() => void deleteAnalysisReport(r.id)} className="text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Mock Interviews, Cover Letters & Activity</h3>
            <button type="button" onClick={() => onNavigateTab('mock-interview')} className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              Open Interview Studio
            </button>
          </div>
          {interviewSessions.slice(0, 4).map((sess) => (
            <div key={sess.id} className="py-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => onNavigateTab('mock-interview')}
                className="text-left hover:text-blue-700 dark:hover:text-blue-400 truncate"
              >
                <span className="font-semibold">{sess.targetRole}</span> · {sess.category}
              </button>
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-mono font-bold tabular-nums">{sess.averageScore || 0}/100</span>
                <button type="button" onClick={() => void deleteInterviewSession(sess.id)} className="text-red-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
          {coverLetters.slice(0, 3).map((cl) => (
            <div key={cl.id} className="py-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 text-xs">
              <span>{cl.title} · {cl.companyName}</span>
              <button type="button" onClick={() => void deleteCoverLetterDoc(cl.id)} className="text-red-600">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {activities.slice(0, 5).map((act) => (
            <div key={act.id} className="py-1.5 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>{act.action}: <strong className="text-slate-800 dark:text-slate-200">{act.resourceTitle}</strong></span>
              <span>{act.resourceType}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
