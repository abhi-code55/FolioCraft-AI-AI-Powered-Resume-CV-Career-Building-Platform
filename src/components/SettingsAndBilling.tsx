import React, { useState } from 'react';
import { Check, ShieldAlert, Trash2 } from 'lucide-react';
import { deleteAllUserData, submitSupportTicket, updateUserProfile } from '../services/firestoreService';
import { UserProfile } from '../types/resume';

interface SettingsAndBillingProps {
  profile: UserProfile | null;
  onRefreshProfile: (updated: UserProfile) => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const SettingsAndBilling: React.FC<SettingsAndBillingProps> = ({
  profile,
  onRefreshProfile,
  isDark,
  onToggleTheme,
}) => {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [targetRole, setTargetRole] = useState(profile?.targetRole || '');
  const [experienceLevel, setExperienceLevel] = useState(profile?.experienceLevel || 'Mid-Level');
  const [aiConsent, setAiConsent] = useState(profile?.aiConsent ?? true);
  const [savedMsg, setSavedMsg] = useState('');

  const [ticket, setTicket] = useState({ subject: '', category: 'Feedback', message: '' });
  const [ticketSent, setTicketSent] = useState('');
  const [confirmPurge, setConfirmPurge] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    await updateUserProfile(profile.uid, { displayName, targetRole, experienceLevel, aiConsent });
    onRefreshProfile({ ...profile, displayName, targetRole, experienceLevel, aiConsent });
    setSavedMsg('Account preferences updated.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  const handleSwitchPlan = async (plan: 'free' | 'pro') => {
    if (!profile) return;
    await updateUserProfile(profile.uid, { plan });
    onRefreshProfile({ ...profile, plan });
    setSavedMsg(`Plan updated to ${plan === 'pro' ? 'Career Pro' : 'Starter Free'}.`);
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !ticket.subject.trim() || !ticket.message.trim()) return;
    await submitSupportTicket(profile.uid, profile.email, ticket.subject, ticket.category, ticket.message);
    setTicket({ subject: '', category: 'Feedback', message: '' });
    setTicketSent('Support request submitted.');
  };

  const handlePurge = async () => {
    if (!profile) return;
    await deleteAllUserData(profile.uid);
    setConfirmPurge(false);
    setSavedMsg('All resumes, cover letters, reports, and chat records have been permanently deleted.');
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Account, Privacy & Subscription</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, AI processing consent, appearance, plan terms, and data deletion controls.
        </p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4" /> {savedMsg}
        </div>
      )}

      {/* Profile & Privacy */}
      <form onSubmit={handleSaveProfile} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Profile & Privacy Preferences</h2>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target Role</label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Experience Level</label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option>Student / Intern</option>
              <option>Fresher</option>
              <option>Mid-Level</option>
              <option>Senior / Lead</option>
              <option>Executive</option>
              <option>Academic / Researcher</option>
            </select>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
          <input type="checkbox" checked={aiConsent} onChange={(e) => setAiConsent(e.target.checked)} className="mt-0.5" />
          <span>
            Allow FolioCraft to send selected resume text to the server-side Gemini AI processor when I click Analyze, Rewrite, Match, or Ask Career Assistant. Documents are never exposed via public URLs.
          </span>
        </label>

        <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800">
          Save Preferences
        </button>
      </form>

      {/* Subscription Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-bold">Subscription Plan</h2>
        <p className="text-xs text-slate-500">
          Current Plan: <strong>{profile?.plan === 'pro' ? 'Career Pro ($14/mo preview)' : 'Starter Free ($0)'}</strong>. Cancel or downgrade anytime—your saved resumes, CVs, and export rights remain permanently accessible.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleSwitchPlan('free')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold border ${
              profile?.plan !== 'pro' ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            Starter Free
          </button>
          <button
            type="button"
            onClick={() => void handleSwitchPlan('pro')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold border ${
              profile?.plan === 'pro' ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            Enable Career Pro
          </button>
        </div>
      </div>

      {/* Support & Feedback */}
      <form onSubmit={handleSubmitTicket} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-bold">Support & Feature Feedback</h2>
        {ticketSent && <p className="text-xs text-emerald-700 dark:text-emerald-300">{ticketSent}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={ticket.subject}
            onChange={(e) => setTicket({ ...ticket, subject: e.target.value })}
            placeholder="Subject"
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select
            value={ticket.category}
            onChange={(e) => setTicket({ ...ticket, category: e.target.value })}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option>Feedback</option>
            <option>Template Request</option>
            <option>Bug Report</option>
            <option>Billing Question</option>
          </select>
        </div>
        <textarea
          rows={3}
          value={ticket.message}
          onChange={(e) => setTicket({ ...ticket, message: e.target.value })}
          placeholder="Describe your feedback or issue..."
          className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold">
          Submit Ticket
        </button>
      </form>

      {/* Data Deletion */}
      <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
          <ShieldAlert className="w-4 h-4" />
          <h2 className="text-sm font-bold">Delete My Career Data</h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Permanently erase all stored resumes, academic CVs, cover letters, analysis reports, interview sessions, and career chat histories from Firestore.
        </p>
        {!confirmPurge ? (
          <button
            type="button"
            onClick={() => setConfirmPurge(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete All Stored Documents
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handlePurge()}
              className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold"
            >
              Confirm Permanent Deletion
            </button>
            <button type="button" onClick={() => setConfirmPurge(false)} className="text-xs text-slate-500">
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
