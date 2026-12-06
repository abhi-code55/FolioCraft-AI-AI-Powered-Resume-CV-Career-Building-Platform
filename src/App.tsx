import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Compass,
  FileCheck2,
  FileText,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Mic,
  Moon,
  Settings,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AnalyzerHub } from './components/AnalyzerHub';
import { CareerToolsHub } from './components/CareerToolsHub';
import { CoverLetterStudio } from './components/CoverLetterStudio';
import { DashboardOverview } from './components/DashboardOverview';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { MockInterviewStudio } from './components/MockInterviewStudio';
import { Navbar } from './components/Navbar';
import { ResumeBuilder } from './components/ResumeBuilder';
import { SettingsAndBilling } from './components/SettingsAndBilling';
import { TemplateGallery } from './components/TemplateGallery';
import { createEmptyResume, createSampleResume } from './data/templates';
import { auth, googleAuthProvider } from './lib/firebase';
import { checkServerHealth } from './services/aiService';
import {
  ADMIN_EMAIL,
  ensureUserProfile,
  saveResumeDoc,
  subscribePublicTemplates,
  subscribeUserActivity,
  subscribeUserChats,
  subscribeUserCoverLetters,
  subscribeUserInterviews,
  subscribeUserReports,
  subscribeUserResumes,
} from './services/firestoreService';
import {
  ActivityLogRecord,
  AnalysisReportRecord,
  CareerChatRecord,
  CoverLetterDocument,
  InterviewSeedContext,
  InterviewSessionRecord,
  ResumeDocument,
  TemplateDefinition,
  UserProfile,
} from './types/resume';

type WorkspaceTab =
  | 'dashboard'
  | 'builder'
  | 'templates'
  | 'analyzer'
  | 'mock-interview'
  | 'cover-letters'
  | 'career-tools'
  | 'settings'
  | 'admin';

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [isDark, setIsDark] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState('');

  const [aiConfigured, setAiConfigured] = useState(true);
  const [resumes, setResumes] = useState<ResumeDocument[]>([]);
  const [coverLetters, setCoverLetters] = useState<CoverLetterDocument[]>([]);
  const [reports, setReports] = useState<AnalysisReportRecord[]>([]);
  const [interviewSessions, setInterviewSessions] = useState<InterviewSessionRecord[]>([]);
  const [interviewSeed, setInterviewSeed] = useState<InterviewSeedContext | null>(null);
  const [chats, setChats] = useState<CareerChatRecord[]>([]);
  const [activities, setActivities] = useState<ActivityLogRecord[]>([]);
  const [customTemplates, setCustomTemplates] = useState<TemplateDefinition[]>([]);

  const [activeResume, setActiveResume] = useState<ResumeDocument>(() => createSampleResume('guest'));
  const [savingResume, setSavingResume] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useEffect(() => {
    void checkServerHealth().then((h) => setAiConfigured(h.aiConfigured));
    const unsubTemplates = subscribePublicTemplates(setCustomTemplates);
    return () => unsubTemplates();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const prof = await ensureUserProfile(user);
          setProfile(prof);
          setActiveResume((prev) => ({
            ...prev,
            userId: user.uid,
            personalInfo: {
              ...prev.personalInfo,
              fullName: prev.personalInfo.fullName || prof.displayName,
              email: prev.personalInfo.email || prof.email,
            },
          }));
        } catch (err) {
          console.error('Profile sync error:', err);
        }
      } else {
        setProfile(null);
        setResumes([]);
        setCoverLetters([]);
        setReports([]);
        setInterviewSessions([]);
        setChats([]);
        setActivities([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !authUser) return;
    const u1 = subscribeUserResumes(authUser.uid, (docs) => {
      setResumes(docs);
      if (docs.length > 0) {
        setActiveResume((prev) => (prev.id ? docs.find((d) => d.id === prev.id) || prev : docs[0]));
      }
    });
    const u2 = subscribeUserCoverLetters(authUser.uid, setCoverLetters);
    const u3 = subscribeUserReports(authUser.uid, setReports);
    const u4 = subscribeUserChats(authUser.uid, setChats);
    const u5 = subscribeUserActivity(authUser.uid, setActivities);
    const u6 = subscribeUserInterviews(authUser.uid, setInterviewSessions);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
    };
  }, [authReady, authUser]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setViewMode('workspace');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setViewMode('landing');
  };

  const handleEnterWorkspace = (tab?: string, docType?: 'resume' | 'cv', templateId?: string) => {
    if (docType) {
      const next = createEmptyResume(authUser?.uid || 'guest', docType);
      if (templateId) next.templateId = templateId;
      setActiveResume(next);
    } else if (templateId) {
      setActiveResume((prev) => ({ ...prev, templateId }));
    }
    if (tab) setActiveTab(tab as WorkspaceTab);
    setViewMode('workspace');
  };

  const handleSaveResume = async (docToSave: ResumeDocument): Promise<string> => {
    if (!authUser) return '';
    setSavingResume(true);
    try {
      const savedId = await saveResumeDoc(authUser.uid, docToSave);
      if (!docToSave.id && savedId) {
        setActiveResume((prev) => ({ ...prev, id: savedId, userId: authUser.uid }));
      }
      return savedId;
    } finally {
      setSavingResume(false);
    }
  };

  const handleCreateNewDocument = async (docType: 'resume' | 'cv', useSample = false) => {
    const uid = authUser?.uid || 'guest';
    const next = useSample ? createSampleResume(uid) : createEmptyResume(uid, docType);
    if (authUser && !next.personalInfo.fullName) {
      next.personalInfo.fullName = profile?.displayName || '';
      next.personalInfo.email = profile?.email || '';
    }
    setActiveResume(next);
    setActiveTab('builder');
    if (authUser && useSample) {
      await handleSaveResume(next);
    }
  };

  const handleCreateTailoredCopy = async (base: ResumeDocument, jobTitle: string, companyName: string) => {
    const uid = authUser?.uid || 'guest';
    const tailored: ResumeDocument = {
      ...base,
      id: '',
      userId: uid,
      title: `${base.title} — ${jobTitle}${companyName ? ` @ ${companyName}` : ''}`,
      targetJobTitle: jobTitle,
      isTailored: true,
      parentResumeId: base.id || undefined,
    };
    setActiveResume(tailored);
    setActiveTab('builder');
    if (authUser) {
      await handleSaveResume(tailored);
    }
  };

  const isAdmin =
    Boolean(authUser?.email === ADMIN_EMAIL && authUser?.emailVerified) ||
    profile?.role === 'admin';

  const navItems: { id: WorkspaceTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'builder', label: 'Resume & CV Builder', icon: <FileText className="w-4 h-4" /> },
    { id: 'templates', label: 'Template Gallery', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'analyzer', label: 'Resume Analyzer & ATS', icon: <FileCheck2 className="w-4 h-4" /> },
    { id: 'mock-interview', label: 'AI Mock Interview', icon: <Mic className="w-4 h-4" /> },
    { id: 'cover-letters', label: 'Cover Letters', icon: <Mail className="w-4 h-4" /> },
    { id: 'career-tools', label: 'Career & Skill Gaps', icon: <Compass className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & Plan', icon: <Settings className="w-4 h-4" /> },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin Console', icon: <Shield className="w-4 h-4" /> });
  }

  return (
    <ErrorBoundary>
      {viewMode === 'landing' ? (
        <div className="min-h-screen flex flex-col">
          <Navbar
            isSignedIn={Boolean(authUser)}
            userName={profile?.displayName || authUser?.displayName || undefined}
            onOpenWorkspace={(t) => handleEnterWorkspace(t || 'dashboard')}
            onSignIn={() => void handleSignIn()}
          />
          {authError && (
            <div className="max-w-[1280px] mx-auto px-6 pt-3 w-full">
              <p className="text-xs text-red-600 dark:text-red-400">{authError}</p>
            </div>
          )}
          <LandingPage
            isSignedIn={Boolean(authUser)}
            isDark={isDark}
            onToggleTheme={() => setIsDark(!isDark)}
            onSignIn={() => void handleSignIn()}
            onEnterWorkspace={handleEnterWorkspace}
          />
        </div>
      ) : (
        <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:w-[252px] shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('landing')}
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-white"
              >
                FolioCraft
              </button>
              <button
                type="button"
                onClick={() => setIsDark(!isDark)}
                title="Toggle Dark Mode"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    activeTab === item.id
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {authUser ? (
                <>
                  <div className="text-xs">
                    <p className="font-semibold truncate">{profile?.displayName || authUser.displayName}</p>
                    <p className="text-slate-500 truncate">{authUser.email}</p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setViewMode('landing')}
                      className="flex-1 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1"
                    >
                      <Home className="w-3.5 h-3.5" /> Home
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex-1 py-1.5 px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center justify-center gap-1 text-red-600"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="w-full py-2 px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" /> Sign In to Save
                </button>
              )}
            </div>
          </aside>

          {/* Main Viewport */}
          <div className="flex-1 flex flex-col min-w-0">
            <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(!mobileNavOpen)}
                  className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Open Navigation"
                >
                  {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
                <span className="text-xs text-slate-500 truncate">
                  Workspace / <strong className="text-slate-900 dark:text-white">{navItems.find((n) => n.id === activeTab)?.label}</strong>
                </span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {!authUser && (
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Sign In with Google
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewMode('landing')}
                  className="lg:hidden text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Home
                </button>
              </div>
            </header>

            {mobileNavOpen && (
              <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                      activeTab === item.id ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300' : ''
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsDark(!isDark)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </div>
            )}

            <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
              {authError && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}

              {activeTab === 'dashboard' && (
                <DashboardOverview
                  profile={profile}
                  resumes={resumes}
                  coverLetters={coverLetters}
                  reports={reports}
                  interviewSessions={interviewSessions}
                  activities={activities}
                  onCreateNew={(dt, sample) => void handleCreateNewDocument(dt, sample)}
                  onOpenResume={(doc) => {
                    setActiveResume(doc);
                    setActiveTab('builder');
                  }}
                  onNavigateTab={(t) => setActiveTab(t as WorkspaceTab)}
                />
              )}

              {activeTab === 'builder' && (
                <ResumeBuilder
                  resume={activeResume}
                  userId={authUser?.uid}
                  onChangeResume={setActiveResume}
                  onSave={handleSaveResume}
                  saving={savingResume}
                  aiConfigured={aiConfigured}
                  isSignedIn={Boolean(authUser)}
                  onRequestSignIn={() => void handleSignIn()}
                  onOpenTemplates={() => setActiveTab('templates')}
                />
              )}

              {activeTab === 'templates' && (
                <TemplateGallery
                  customTemplates={customTemplates}
                  activeTemplateId={activeResume.templateId}
                  onSelectTemplate={(tpl) => {
                    setActiveResume((prev) => ({
                      ...prev,
                      templateId: tpl.id,
                      docType: tpl.docType === 'cv' ? 'cv' : tpl.docType === 'resume' ? 'resume' : prev.docType,
                      themeConfig: {
                        ...prev.themeConfig,
                        accentColor: tpl.accentColor,
                      },
                    }));
                    setActiveTab('builder');
                  }}
                />
              )}

              {activeTab === 'analyzer' && (
                <AnalyzerHub
                  resumes={resumes}
                  activeResume={activeResume}
                  reports={reports}
                  userId={authUser?.uid}
                  aiConfigured={aiConfigured}
                  onCreateTailoredCopy={handleCreateTailoredCopy}
                  onStartMockInterview={(seed) => {
                    setInterviewSeed(seed);
                    setActiveTab('mock-interview');
                  }}
                />
              )}

              {activeTab === 'mock-interview' && (
                <MockInterviewStudio
                  resumes={resumes}
                  activeResume={activeResume}
                  userId={authUser?.uid}
                  aiConfigured={aiConfigured}
                  sessions={interviewSessions}
                  seedContext={interviewSeed}
                  onClearSeed={() => setInterviewSeed(null)}
                  onNavigateAnalyzer={() => setActiveTab('analyzer')}
                />
              )}

              {activeTab === 'cover-letters' && (
                <CoverLetterStudio
                  resumes={resumes}
                  activeResume={activeResume}
                  coverLetters={coverLetters}
                  userId={authUser?.uid}
                  aiConfigured={aiConfigured}
                  onRequestSignIn={() => void handleSignIn()}
                />
              )}

              {activeTab === 'career-tools' && (
                <CareerToolsHub
                  resumes={resumes}
                  activeResume={activeResume}
                  userId={authUser?.uid}
                  aiConfigured={aiConfigured}
                  aiConsentDefault={profile?.aiConsent ?? true}
                  chats={chats}
                  onOpenMockInterview={() => setActiveTab('mock-interview')}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsAndBilling
                  profile={profile}
                  onRefreshProfile={setProfile}
                  isDark={isDark}
                  onToggleTheme={() => setIsDark(!isDark)}
                />
              )}

              {activeTab === 'admin' && isAdmin && (
                <AdminDashboard customTemplates={customTemplates} />
              )}
            </main>
          </div>
        </div>
      )}
    </ErrorBoundary>
  );
}
