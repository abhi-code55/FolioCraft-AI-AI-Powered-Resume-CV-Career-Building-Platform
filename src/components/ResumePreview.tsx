import React from 'react';
import { BUILTIN_TEMPLATES } from '../data/templates';
import { ResumeDocument, SectionKey, TemplateLayout } from '../types/resume';

interface ResumePreviewProps {
  resume: ResumeDocument;
  zoom?: number;
}

export const ResumePreview: React.FC<ResumePreviewProps> = ({ resume, zoom = 100 }) => {
  const tpl = BUILTIN_TEMPLATES.find((t) => t.id === resume.templateId) || BUILTIN_TEMPLATES[0];
  const layout: TemplateLayout = tpl.layout;
  const accent = resume.themeConfig.accentColor || tpl.accentColor || '#1D4ED8';
  const p = resume.personalInfo;

  const fontStyle: React.CSSProperties = {
    fontFamily:
      resume.themeConfig.fontFamily === 'Georgia'
        ? 'Georgia, "Times New Roman", serif'
        : resume.themeConfig.fontFamily === 'JetBrains Mono'
        ? '"JetBrains Mono", monospace'
        : resume.themeConfig.fontFamily === 'DM Sans'
        ? '"DM Sans", sans-serif'
        : '"Plus Jakarta Sans", sans-serif',
  };

  const baseSizeClass =
    resume.themeConfig.fontSize === 'compact'
      ? 'text-[10.5px] leading-[1.4]'
      : resume.themeConfig.fontSize === 'relaxed'
      ? 'text-[12px] leading-[1.6]'
      : 'text-[11px] leading-[1.48]';

  const paddingClass =
    resume.themeConfig.margins === 'narrow'
      ? 'p-7'
      : resume.themeConfig.margins === 'wide'
      ? 'p-12'
      : 'p-9';

  const gapClass =
    resume.themeConfig.spacing === 'tight'
      ? 'space-y-3'
      : resume.themeConfig.spacing === 'airy'
      ? 'space-y-6'
      : 'space-y-4';

  const location = [p.city, p.state, p.country].filter(Boolean).join(', ');
  const contactItems = [p.email, p.phone, location, p.linkedin, p.github, p.portfolio, p.website, p.otherLinks].filter(Boolean);

  const renderSectionContent = (key: SectionKey) => {
    switch (key) {
      case 'summary':
        if (!resume.summary.trim()) return null;
        return (
          <section key={key}>
            <SectionHeading title="Professional Summary" accent={accent} layout={layout} />
            <p className="text-slate-700 whitespace-pre-line">{resume.summary}</p>
          </section>
        );

      case 'workExperience':
        if (!resume.workExperience.length) return null;
        return (
          <section key={key}>
            <SectionHeading title="Work Experience" accent={accent} layout={layout} />
            <div className="space-y-3">
              {resume.workExperience.map((exp) => (
                <div key={exp.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-bold text-slate-900">
                      {exp.jobTitle || 'Role'} {exp.company ? `· ${exp.company}` : ''}
                    </h4>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {exp.startDate} – {exp.current ? 'Present' : exp.endDate}
                    </span>
                  </div>
                  {(exp.location || exp.employmentType) && (
                    <p className="text-[10px] text-slate-500 mb-1">
                      {[exp.location, exp.employmentType].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                    {exp.responsibilities.filter(Boolean).map((r, i) => (
                      <li key={`r-${i}`}>{r}</li>
                    ))}
                    {exp.achievements.filter(Boolean).map((a, i) => (
                      <li key={`a-${i}`} className="font-medium text-slate-800">{a}</li>
                    ))}
                  </ul>
                  {exp.impact && (
                    <p className="text-[10px] text-slate-600 mt-1">
                      <span className="font-semibold">Impact:</span> {exp.impact}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case 'internships':
        if (!resume.internships.length) return null;
        return (
          <section key={key}>
            <SectionHeading title="Internship Experience" accent={accent} layout={layout} />
            <div className="space-y-2.5">
              {resume.internships.map((intern) => (
                <div key={intern.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-bold text-slate-900">
                      {intern.role} {intern.company ? `· ${intern.company}` : ''}
                    </h4>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {intern.startDate} – {intern.endDate} {intern.duration ? `(${intern.duration})` : ''}
                    </span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700 mt-0.5">
                    {intern.responsibilities.filter(Boolean).map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  {intern.projectWork && <p className="text-[10px] text-slate-700 mt-0.5"><span className="font-semibold">Project:</span> {intern.projectWork}</p>}
                  {intern.toolsUsed && <p className="text-[10px] text-slate-500">Tools: {intern.toolsUsed}</p>}
                </div>
              ))}
            </div>
          </section>
        );

      case 'projects':
        if (!resume.projects.length) return null;
        return (
          <section key={key}>
            <SectionHeading title="Projects" accent={accent} layout={layout} />
            <div className="space-y-2.5">
              {resume.projects.map((proj) => (
                <div key={proj.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-bold text-slate-900">
                      {proj.name} {proj.role ? `· ${proj.role}` : ''}
                    </h4>
                    <span className="text-[10px] text-slate-500">{proj.duration || proj.projectType}</span>
                  </div>
                  {proj.technologies && (
                    <p className="text-[10px] font-medium text-slate-600">{proj.technologies}</p>
                  )}
                  {proj.description && <p className="text-slate-700 mt-0.5">{proj.description}</p>}
                  {proj.achievements.filter(Boolean).length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700 mt-0.5">
                      {proj.achievements.filter(Boolean).map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  )}
                  {(proj.githubUrl || proj.liveDemoUrl) && (
                    <p className="text-[9.5px] text-slate-500 mt-0.5">
                      {[proj.githubUrl, proj.liveDemoUrl].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );

      case 'education':
        if (!resume.education.length) return null;
        return (
          <section key={key}>
            <SectionHeading title="Education" accent={accent} layout={layout} />
            <div className="space-y-2.5">
              {resume.education.map((edu) => (
                <div key={edu.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-bold text-slate-900">
                      {edu.degree}
                      {edu.major ? ` in ${edu.major}` : ''}
                      {edu.institution ? ` · ${edu.institution}` : ''}
                    </h4>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {edu.startDate && edu.endDate ? `${edu.startDate} – ${edu.endDate}` : edu.graduationYear}
                    </span>
                  </div>
                  {(edu.gpa || edu.percentage || edu.specialization) && (
                    <p className="text-[10px] text-slate-600">
                      {[edu.specialization, edu.gpa ? `GPA: ${edu.gpa}` : '', edu.percentage ? `Score: ${edu.percentage}` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  {edu.coursework && <p className="text-[10px] text-slate-600">Coursework: {edu.coursework}</p>}
                  {edu.achievements && <p className="text-[10px] text-slate-700">{edu.achievements}</p>}
                </div>
              ))}
            </div>
          </section>
        );

      case 'skills': {
        if (!resume.skills.length) return null;
        const groups = new Map<string, string[]>();
        resume.skills.forEach((s) => {
          const arr = groups.get(s.category) || [];
          arr.push(s.name);
          groups.set(s.category, arr);
        });
        return (
          <section key={key}>
            <SectionHeading title="Skills" accent={accent} layout={layout} />
            <div className="space-y-1">
              {Array.from(groups.entries()).map(([cat, names]) => (
                <p key={cat} className="text-slate-700">
                  <span className="font-semibold text-slate-900">{cat}: </span>
                  {names.join(', ')}
                </p>
              ))}
            </div>
          </section>
        );
      }

      case 'certifications':
        if (!resume.certifications.length) return null;
        return (
          <section key={key}>
            <SectionHeading title="Certifications" accent={accent} layout={layout} />
            <ul className="space-y-1 text-slate-700">
              {resume.certifications.map((cert) => (
                <li key={cert.id}>
                  <span className="font-semibold text-slate-900">{cert.name}</span>
                  {cert.issuer ? ` — ${cert.issuer}` : ''}
                  {cert.issueDate ? ` (${cert.issueDate})` : ''}
                </li>
              ))}
            </ul>
          </section>
        );

      case 'customSections':
        if (!resume.customSections.length) return null;
        return (
          <React.Fragment key={key}>
            {resume.customSections.map((sec) =>
              sec.items.length === 0 ? null : (
                <section key={sec.id}>
                  <SectionHeading title={sec.title} accent={accent} layout={layout} />
                  <div className="space-y-2">
                    {sec.items.map((item) => (
                      <div key={item.id}>
                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="font-semibold text-slate-900">
                            {item.heading}
                            {item.subheading ? ` · ${item.subheading}` : ''}
                          </h4>
                          {item.date && <span className="text-[10px] text-slate-500">{item.date}</span>}
                        </div>
                        {item.description && <p className="text-slate-700 mt-0.5">{item.description}</p>}
                      </div>
                    ))}
                  </div>
                </section>
              )
            )}
          </React.Fragment>
        );
    }
  };

  const isSidebarLayout = layout === 'creative-sidebar' || layout === 'modern-split';
  const sidebarSections: SectionKey[] = ['skills', 'education', 'certifications'];
  const mainSections = resume.sectionOrder.filter((s) => !isSidebarLayout || !sidebarSections.includes(s));
  const sideSections = resume.sectionOrder.filter((s) => isSidebarLayout && sidebarSections.includes(s));

  return (
    <div className="w-full flex justify-center overflow-x-auto py-2">
      <div
        id="printable-document"
        style={{
          ...fontStyle,
          width: resume.themeConfig.pageSize === 'Letter' ? '816px' : '794px',
          minHeight: resume.themeConfig.pageSize === 'Letter' ? '1056px' : '1123px',
          transform: `scale(${zoom / 100})`,
          transformOrigin: 'top center',
        }}
        className={`bg-white text-slate-900 shadow-sm border border-slate-200 ${baseSizeClass} ${
          layout === 'creative-sidebar' ? '' : paddingClass
        } transition-transform`}
      >
        {layout === 'creative-sidebar' ? (
          <div className="grid grid-cols-12 min-h-[1123px]">
            <aside className="col-span-4 text-white p-7 space-y-5" style={{ backgroundColor: accent }}>
              {resume.themeConfig.showPhoto && p.photoUrl && (
                <img
                  src={p.photoUrl}
                  alt={p.fullName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-lg object-cover border border-white/30"
                />
              )}
              <div>
                <h1 className="text-xl font-bold leading-tight">{p.fullName || 'Your Name'}</h1>
                {p.professionalTitle && <p className="text-xs opacity-90 mt-1">{p.professionalTitle}</p>}
              </div>
              <div className="space-y-1 text-[10px] opacity-90 border-t border-white/20 pt-3">
                {contactItems.map((c, i) => (
                  <p key={i} className="break-all">{c}</p>
                ))}
              </div>
              <div className="space-y-4 pt-2 [&_*]:text-white/95 [&_h3]:text-white [&_h3]:border-white/30">
                {sideSections.map(renderSectionContent)}
              </div>
            </aside>
            <main className={`col-span-8 p-8 ${gapClass}`}>
              {mainSections.map(renderSectionContent)}
            </main>
          </div>
        ) : (
          <div className={gapClass}>
            {/* Document Header */}
            <header
              className={`pb-3 ${
                layout === 'executive-serif' || layout === 'academic-cv'
                  ? 'text-center border-b border-slate-300'
                  : 'border-b-2'
              }`}
              style={{
                borderColor: layout === 'executive-serif' || layout === 'academic-cv' ? '#CBD5E1' : accent,
              }}
            >
              <div className="flex items-center justify-between gap-4">
                <div className={layout === 'executive-serif' || layout === 'academic-cv' ? 'w-full' : ''}>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {p.fullName || 'Your Name'}
                  </h1>
                  {p.professionalTitle && (
                    <p className="text-sm font-medium mt-0.5" style={{ color: accent }}>
                      {p.professionalTitle}
                    </p>
                  )}
                  {resume.docType === 'cv' && resume.cvCategory && (
                    <p className="text-[10px] text-slate-500 mt-0.5">{resume.cvCategory}</p>
                  )}
                </div>
                {resume.themeConfig.showPhoto && p.photoUrl && layout !== 'executive-serif' && (
                  <img
                    src={p.photoUrl}
                    alt={p.fullName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                )}
              </div>
              {contactItems.length > 0 && (
                <p className="text-[10px] text-slate-600 mt-2">
                  {contactItems.join('  ·  ')}
                </p>
              )}
            </header>

            {layout === 'modern-split' ? (
              <div className="grid grid-cols-12 gap-6 pt-1">
                <div className="col-span-8 space-y-4">{mainSections.map(renderSectionContent)}</div>
                <div className="col-span-4 space-y-4 border-l border-slate-200 pl-5">
                  {sideSections.map(renderSectionContent)}
                </div>
              </div>
            ) : (
              <div className={gapClass}>{resume.sectionOrder.map(renderSectionContent)}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const SectionHeading: React.FC<{ title: string; accent: string; layout: TemplateLayout }> = ({
  title,
  accent,
  layout,
}) => (
  <h3
    className={`text-[11px] font-bold tracking-wider uppercase pb-1 mb-2 border-b ${
      layout === 'minimal-editorial' ? 'border-slate-200' : 'border-slate-300'
    }`}
    style={{ color: layout === 'ats-classic' ? '#0F172A' : accent }}
  >
    {title}
  </h3>
);
