import React, { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { BUILTIN_TEMPLATES } from '../data/templates';
import { TemplateDefinition } from '../types/resume';

interface TemplateGalleryProps {
  customTemplates: TemplateDefinition[];
  activeTemplateId?: string;
  onSelectTemplate: (template: TemplateDefinition) => void;
}

export const TemplateGallery: React.FC<TemplateGalleryProps> = ({
  customTemplates,
  activeTemplateId,
  onSelectTemplate,
}) => {
  const [search, setSearch] = useState('');
  const [docFilter, setDocFilter] = useState<'all' | 'resume' | 'cv'>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const allTemplates = useMemo(() => {
    const map = new Map<string, TemplateDefinition>();
    BUILTIN_TEMPLATES.forEach((t) => map.set(t.id, t));
    customTemplates.forEach((t) => {
      if (t.isActive) map.set(t.id, t);
      else map.delete(t.id);
    });
    return Array.from(map.values());
  }, [customTemplates]);

  const categories = useMemo(() => {
    const cats = new Set<string>(['All']);
    allTemplates.forEach((t) => cats.add(t.category));
    return Array.from(cats);
  }, [allTemplates]);

  const filtered = useMemo(() => {
    return allTemplates.filter((t) => {
      if (docFilter !== 'all' && t.docType !== 'both' && t.docType !== docFilter) return false;
      if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.recommendedFor.some((r) => r.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [allTemplates, docFilter, categoryFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Resume & CV Template Library</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Select any template to apply immediately—your existing content, sections, and history remain intact.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {(['all', 'resume', 'cv'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDocFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                docFilter === tab
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All Formats' : tab === 'resume' ? 'Resumes' : 'Academic & Pro CVs'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by role, category, or style (e.g. Data Scientist, Academic, Minimalist)..."
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {filtered.map((tpl) => {
          const isSelected = activeTemplateId === tpl.id;
          return (
            <div
              key={tpl.id}
              className={`border rounded-xl p-5 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4 transition-colors ${
                isSelected ? 'border-blue-700 ring-1 ring-blue-700' : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-3">
                {/* Structural wireframe preview */}
                <div className="h-40 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 overflow-hidden">
                  {tpl.layout === 'creative-sidebar' ? (
                    <div className="grid grid-cols-12 h-full gap-2">
                      <div className="col-span-4 rounded p-2 space-y-1.5" style={{ backgroundColor: tpl.accentColor }}>
                        <div className="h-2 w-10 bg-white/90 rounded-sm" />
                        <div className="h-1 w-8 bg-white/60 rounded-sm" />
                        <div className="h-1 w-full bg-white/30 rounded-sm mt-3" />
                        <div className="h-1 w-4/5 bg-white/30 rounded-sm" />
                      </div>
                      <div className="col-span-8 space-y-2 py-1">
                        <div className="h-1.5 w-20 bg-slate-300 dark:bg-slate-700 rounded-sm" />
                        <div className="h-1 w-full bg-slate-200 dark:bg-slate-800 rounded-sm" />
                        <div className="h-1 w-5/6 bg-slate-200 dark:bg-slate-800 rounded-sm" />
                        <div className="h-1.5 w-16 bg-slate-300 dark:bg-slate-700 rounded-sm mt-2" />
                        <div className="h-1 w-full bg-slate-200 dark:bg-slate-800 rounded-sm" />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div
                        className={`pb-2 border-b ${
                          tpl.layout === 'executive-serif' || tpl.layout === 'academic-cv' ? 'text-center flex flex-col items-center' : ''
                        }`}
                        style={{ borderColor: tpl.accentColor }}
                      >
                        <div className="h-2.5 w-28 rounded-sm" style={{ backgroundColor: tpl.accentColor }} />
                        <div className="h-1.5 w-20 bg-slate-300 dark:bg-slate-700 rounded-sm mt-1" />
                      </div>
                      <div className={tpl.layout === 'modern-split' ? 'grid grid-cols-12 gap-2 pt-1' : 'space-y-1.5 pt-1'}>
                        <div className={tpl.layout === 'modern-split' ? 'col-span-8 space-y-1.5' : 'space-y-1.5'}>
                          <div className="h-1.5 w-20 bg-slate-300 dark:bg-slate-700 rounded-sm" />
                          <div className="h-1 w-full bg-slate-200 dark:bg-slate-800 rounded-sm" />
                          <div className="h-1 w-5/6 bg-slate-200 dark:bg-slate-800 rounded-sm" />
                          <div className="h-1 w-4/6 bg-slate-200 dark:bg-slate-800 rounded-sm" />
                        </div>
                        {tpl.layout === 'modern-split' && (
                          <div className="col-span-4 space-y-1.5 border-l border-slate-200 dark:border-slate-800 pl-2">
                            <div className="h-1.5 w-10 bg-slate-300 dark:bg-slate-700 rounded-sm" />
                            <div className="h-1 w-full bg-slate-200 dark:bg-slate-800 rounded-sm" />
                            <div className="h-1 w-3/4 bg-slate-200 dark:bg-slate-800 rounded-sm" />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tpl.category} · {tpl.docType.toUpperCase()} {tpl.isPremium ? '· Pro' : '· Free'}
                  </p>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{tpl.name}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{tpl.description}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectTemplate(tpl)}
                className={`w-full py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  isSelected
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-blue-700 hover:text-white text-slate-800 dark:text-slate-100'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5" />}
                {isSelected ? 'Active Template' : 'Apply Template'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
