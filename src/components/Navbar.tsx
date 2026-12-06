import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  onOpenWorkspace: (initialTab?: string) => void;
  onSignIn: () => void;
  isSignedIn: boolean;
  userName?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenWorkspace,
  onSignIn,
  isSignedIn,
  userName,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const scrollTo = (id: string) => {
    setMobileOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          FolioCraft
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => scrollTo('capabilities')}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Builder
          </button>
          <button
            type="button"
            onClick={() => scrollTo('diagnostics')}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Analyzer
          </button>
          <button
            type="button"
            onClick={() => onOpenWorkspace('mock-interview')}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Mock Interview
          </button>
          <button
            type="button"
            onClick={() => scrollTo('templates')}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => scrollTo('pricing')}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => scrollTo('faq')}
            className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            FAQ
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => (isSignedIn ? onOpenWorkspace('dashboard') : onSignIn())}
            className="hidden md:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isSignedIn ? `Open Studio (${userName?.split(' ')[0] || 'Account'})` : 'Open Studio'}
          </button>

          <button
            type="button"
            aria-label="Toggle Menu"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-6 py-4 space-y-3">
          <button type="button" onClick={() => scrollTo('capabilities')} className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            Builder
          </button>
          <button type="button" onClick={() => scrollTo('diagnostics')} className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            Analyzer
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenWorkspace('mock-interview');
            }}
            className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Mock Interview
          </button>
          <button type="button" onClick={() => scrollTo('templates')} className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            Templates
          </button>
          <button type="button" onClick={() => scrollTo('pricing')} className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            Pricing
          </button>
          <button type="button" onClick={() => scrollTo('faq')} className="block w-full text-left py-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            FAQ
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              if (isSignedIn) onOpenWorkspace('dashboard');
              else onSignIn();
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-blue-700 text-white text-sm font-medium"
          >
            {isSignedIn ? 'Open Studio' : 'Sign In & Open Studio'}
          </button>
        </div>
      )}
    </header>
  );
};
