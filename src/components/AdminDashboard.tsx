import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Shield, Trash2 } from 'lucide-react';
import { BUILTIN_TEMPLATES } from '../data/templates';
import {
  adminDeleteTemplate,
  adminUpdateTicket,
  adminUpsertTemplate,
  fetchAdminDashboardData,
} from '../services/firestoreService';
import {
  ActivityLogRecord,
  AnalysisReportRecord,
  ResumeDocument,
  SupportTicketRecord,
  TemplateDefinition,
  UserProfile,
} from '../types/resume';

interface AdminDashboardProps {
  customTemplates: TemplateDefinition[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ customTemplates }) => {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [reports, setReports] = useState<AnalysisReportRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [err, setErr] = useState('');

  const [newTpl, setNewTpl] = useState<TemplateDefinition>({
    id: '',
    name: '',
    category: 'Modern',
    docType: 'resume',
    layout: 'modern-split',
    accentColor: '#1D4ED8',
    isPremium: false,
    isActive: true,
    description: '',
    recommendedFor: ['All Roles'],
  });

  const loadData = async () => {
    setLoading(true);
    setErr('');
    try {
      const data = await fetchAdminDashboardData();
      setUsers(data.users);
      setResumes(data.resumes);
      setReports(data.reports);
      setTickets(data.tickets);
      setLogs(data.logs);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load admin telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTpl.name.trim()) return;
    const id = (newTpl.id || newTpl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).replace(/^-|-$/g, '');
    await adminUpsertTemplate({ ...newTpl, id });
    setNewTpl({
      id: '',
      name: '',
      category: 'Modern',
      docType: 'resume',
      layout: 'modern-split',
      accentColor: '#1D4ED8',
      isPremium: false,
      isActive: true,
      description: '',
      recommendedFor: ['All Roles'],
    });
  };

  const cvCount = resumes.filter((r) => r.docType === 'cv').length;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold">Platform Admin Console</h1>
            <p className="text-xs text-slate-500">Role-verified governance for users, templates, analytics, and support triage.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {err && <p className="text-xs text-red-600">{err}</p>}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
        <div className="p-5">
          <p className="text-xs text-slate-500">Registered Users</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{loading ? '—' : users.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Resumes</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{loading ? '—' : resumes.length - cvCount}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Academic / Pro CVs</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{loading ? '—' : cvCount}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">AI Analysis Runs</p>
          <p className="font-mono text-2xl font-bold tabular-nums">{loading ? '—' : reports.length}</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Open Tickets</p>
          <p className="font-mono text-2xl font-bold tabular-nums">
            {loading ? '—' : tickets.filter((t) => t.status !== 'resolved').length}
          </p>
        </div>
      </div>

      {/* Template Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold">Template Management ({BUILTIN_TEMPLATES.length + customTemplates.length} total)</h2>
        <form onSubmit={handleSaveTemplate} className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Template Name</label>
            <input
              type="text"
              value={newTpl.name}
              onChange={(e) => setNewTpl({ ...newTpl, name: e.target.value })}
              placeholder="e.g. Executive Monograph"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Category</label>
            <input
              type="text"
              value={newTpl.category}
              onChange={(e) => setNewTpl({ ...newTpl, category: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Layout</label>
            <select
              value={newTpl.layout}
              onChange={(e) => setNewTpl({ ...newTpl, layout: e.target.value as TemplateDefinition['layout'] })}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="ats-classic">ATS Classic</option>
              <option value="modern-split">Modern Split</option>
              <option value="minimal-editorial">Minimal Editorial</option>
              <option value="executive-serif">Executive Serif</option>
              <option value="tech-grid">Tech Grid</option>
              <option value="academic-cv">Academic CV</option>
              <option value="creative-sidebar">Creative Sidebar</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Access</label>
            <select
              value={newTpl.isPremium ? 'pro' : 'free'}
              onChange={(e) => setNewTpl({ ...newTpl, isPremium: e.target.value === 'pro' })}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="free">Free</option>
              <option value="pro">Pro</option>
            </select>
          </div>
          <button type="submit" className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold">
            <Plus className="w-3.5 h-3.5" /> Add Template
          </button>
        </form>

        {customTemplates.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
            {customTemplates.map((t) => (
              <div key={t.id} className="py-2 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">{t.name}</span> · {t.category} · {t.isPremium ? 'Pro' : 'Free'} · {t.isActive ? 'Active' : 'Disabled'}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void adminUpsertTemplate({ ...t, isActive: !t.isActive })}
                    className="text-blue-700 hover:underline"
                  >
                    {t.isActive ? 'Disable' : 'Enable'}
                  </button>
                  <button type="button" onClick={() => void adminDeleteTemplate(t.id)} className="text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Support Tickets & User Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-bold">Support & Feedback Queue</h3>
          {tickets.length === 0 ? (
            <p className="text-xs text-slate-500">No support tickets submitted yet.</p>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t.subject}</span>
                  <select
                    value={t.status}
                    onChange={(e) => void adminUpdateTicket(t.id, e.target.value as SupportTicketRecord['status'], t.adminNote || '')}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="open">Open</option>
                    <option value="in_review">In Review</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <p className="text-slate-600 dark:text-slate-400">{t.userEmail} · {t.category}</p>
                <p className="text-slate-700 dark:text-slate-300">{t.message}</p>
              </div>
            ))
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="text-sm font-bold">Registered Users & Security Audit Log</h3>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {users.map((u) => (
              <div key={u.uid} className="py-2 flex items-center justify-between">
                <span>{u.displayName} ({u.email})</span>
                <span className="font-mono text-slate-500">{u.role} · {u.plan}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3 max-h-48 overflow-y-auto space-y-1 text-xs text-slate-500">
            {logs.slice(0, 15).map((l) => (
              <p key={l.id}>{l.action} — {l.resourceTitle} ({l.resourceType})</p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
