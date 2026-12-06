import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { saveAs } from 'file-saver';
import { ResumeDocument } from '../types/resume';

function safeFileSlug(title: string): string {
  return (title || 'document')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'document';
}

export function exportResumeToPdf(resume: ResumeDocument) {
  const format = resume.themeConfig.pageSize === 'Letter' ? 'letter' : 'a4';
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = resume.themeConfig.margins === 'narrow' ? 36 : resume.themeConfig.margins === 'wide' ? 60 : 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(32);
    y += 10;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(title.toUpperCase(), margin, y);
    y += 5;
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.75);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 13;
  };

  const addWrappedText = (text: string, size = 10, bold = false, color: [number, number, number] = [30, 41, 59], indent = 0) => {
    if (!text.trim()) return;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(text, maxWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(size + 5);
      pdf.text(line, margin + indent, y);
      y += size + 4;
    }
  };

  // Header
  const p = resume.personalInfo;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(19);
  pdf.setTextColor(15, 23, 42);
  pdf.text(p.fullName || resume.title || 'Candidate Name', margin, y);
  y += 20;

  if (p.professionalTitle) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(p.professionalTitle, margin, y);
    y += 16;
  }

  const location = [p.city, p.state, p.country].filter(Boolean).join(', ');
  const contactParts = [p.email, p.phone, location, p.linkedin, p.github, p.portfolio].filter(Boolean);
  if (contactParts.length > 0) {
    addWrappedText(contactParts.join('  •  '), 9, false, [71, 85, 105]);
  }

  const renderSection = (key: string) => {
    if (key === 'summary' && resume.summary.trim()) {
      addSectionHeading('Professional Summary');
      addWrappedText(resume.summary, 10);
    }

    if (key === 'workExperience' && resume.workExperience.length > 0) {
      addSectionHeading('Work Experience');
      for (const exp of resume.workExperience) {
        ensureSpace(36);
        addWrappedText(`${exp.jobTitle} — ${exp.company}`, 10.5, true, [15, 23, 42]);
        const meta = [exp.location, exp.employmentType, `${exp.startDate} – ${exp.current ? 'Present' : exp.endDate}`].filter(Boolean).join('  |  ');
        if (meta) addWrappedText(meta, 9, false, [100, 116, 139]);
        for (const r of exp.responsibilities) addWrappedText(`• ${r}`, 9.5, false, [30, 41, 59], 8);
        for (const a of exp.achievements) addWrappedText(`• ${a}`, 9.5, false, [30, 41, 59], 8);
        if (exp.impact) addWrappedText(`Impact: ${exp.impact}`, 9.5, false, [30, 41, 59], 8);
        y += 6;
      }
    }

    if (key === 'internships' && resume.internships.length > 0) {
      addSectionHeading('Internship Experience');
      for (const intern of resume.internships) {
        ensureSpace(32);
        addWrappedText(`${intern.role} — ${intern.company}`, 10.5, true, [15, 23, 42]);
        const meta = [intern.duration, `${intern.startDate} – ${intern.endDate}`].filter(Boolean).join('  |  ');
        if (meta) addWrappedText(meta, 9, false, [100, 116, 139]);
        for (const r of intern.responsibilities) addWrappedText(`• ${r}`, 9.5, false, [30, 41, 59], 8);
        if (intern.projectWork) addWrappedText(`Project Work: ${intern.projectWork}`, 9.5, false, [30, 41, 59], 8);
        if (intern.toolsUsed) addWrappedText(`Tools: ${intern.toolsUsed}`, 9, false, [71, 85, 105], 8);
        y += 6;
      }
    }

    if (key === 'projects' && resume.projects.length > 0) {
      addSectionHeading('Projects');
      for (const proj of resume.projects) {
        ensureSpace(30);
        addWrappedText(`${proj.name}${proj.technologies ? ` (${proj.technologies})` : ''}`, 10.5, true, [15, 23, 42]);
        if (proj.description) addWrappedText(proj.description, 9.5, false, [30, 41, 59]);
        for (const a of proj.achievements) addWrappedText(`• ${a}`, 9.5, false, [30, 41, 59], 8);
        const links = [proj.githubUrl, proj.liveDemoUrl].filter(Boolean).join('  |  ');
        if (links) addWrappedText(links, 8.5, false, [100, 116, 139]);
        y += 5;
      }
    }

    if (key === 'education' && resume.education.length > 0) {
      addSectionHeading('Education');
      for (const edu of resume.education) {
        ensureSpace(28);
        addWrappedText(`${edu.degree}${edu.major ? ` in ${edu.major}` : ''} — ${edu.institution}`, 10.5, true, [15, 23, 42]);
        const meta = [edu.startDate && edu.endDate ? `${edu.startDate} – ${edu.endDate}` : edu.graduationYear, edu.gpa ? `GPA: ${edu.gpa}` : '', edu.percentage ? `Score: ${edu.percentage}` : '']
          .filter(Boolean)
          .join('  |  ');
        if (meta) addWrappedText(meta, 9, false, [100, 116, 139]);
        if (edu.coursework) addWrappedText(`Relevant Coursework: ${edu.coursework}`, 9.5, false, [30, 41, 59]);
        if (edu.achievements) addWrappedText(`Achievements: ${edu.achievements}`, 9.5, false, [30, 41, 59]);
        y += 5;
      }
    }

    if (key === 'skills' && resume.skills.length > 0) {
      addSectionHeading('Skills');
      const grouped = new Map<string, string[]>();
      for (const s of resume.skills) {
        const arr = grouped.get(s.category) || [];
        arr.push(s.name);
        grouped.set(s.category, arr);
      }
      grouped.forEach((names, cat) => {
        addWrappedText(`${cat}: ${names.join(', ')}`, 9.5, false, [30, 41, 59]);
      });
    }

    if (key === 'certifications' && resume.certifications.length > 0) {
      addSectionHeading('Certifications');
      for (const cert of resume.certifications) {
        addWrappedText(`${cert.name} — ${cert.issuer}${cert.issueDate ? ` (${cert.issueDate})` : ''}`, 9.5, false, [30, 41, 59]);
      }
    }

    if (key === 'customSections' && resume.customSections.length > 0) {
      for (const sec of resume.customSections) {
        if (sec.items.length === 0) continue;
        addSectionHeading(sec.title);
        for (const item of sec.items) {
          addWrappedText(`${item.heading}${item.subheading ? ` — ${item.subheading}` : ''}${item.date ? ` (${item.date})` : ''}`, 10, true, [15, 23, 42]);
          if (item.description) addWrappedText(item.description, 9.5, false, [30, 41, 59]);
          y += 4;
        }
      }
    }
  };

  resume.sectionOrder.forEach(renderSection);

  // Page numbering
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(148, 163, 184);
    pdf.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 20, { align: 'right' });
  }

  pdf.save(`${safeFileSlug(resume.title)}.pdf`);
}

export async function exportResumeToDocx(resume: ResumeDocument) {
  const p = resume.personalInfo;
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      children: [new TextRun({ text: p.fullName || resume.title || 'Candidate Name', bold: true, size: 32, font: 'Calibri' })],
      spacing: { after: 60 },
    })
  );

  if (p.professionalTitle) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: p.professionalTitle, size: 22, color: '475569', font: 'Calibri' })],
        spacing: { after: 80 },
      })
    );
  }

  const location = [p.city, p.state, p.country].filter(Boolean).join(', ');
  const contact = [p.email, p.phone, location, p.linkedin, p.github, p.portfolio].filter(Boolean).join('  |  ');
  if (contact) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: contact, size: 19, color: '64748B', font: 'Calibri' })],
        spacing: { after: 180 },
      })
    );
  }

  const addHeading = (label: string) => {
    children.push(
      new Paragraph({
        text: label.toUpperCase(),
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 80 },
        border: {
          bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 6 },
        },
      })
    );
  };

  for (const key of resume.sectionOrder) {
    if (key === 'summary' && resume.summary.trim()) {
      addHeading('Professional Summary');
      children.push(new Paragraph({ children: [new TextRun({ text: resume.summary, size: 21, font: 'Calibri' })], spacing: { after: 120 } }));
    }
    if (key === 'workExperience' && resume.workExperience.length > 0) {
      addHeading('Work Experience');
      for (const exp of resume.workExperience) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${exp.jobTitle} — ${exp.company}`, bold: true, size: 22, font: 'Calibri' }),
              new TextRun({ text: `   (${exp.startDate} – ${exp.current ? 'Present' : exp.endDate})`, size: 20, color: '64748B', font: 'Calibri' }),
            ],
            spacing: { before: 80, after: 40 },
          })
        );
        for (const r of exp.responsibilities) {
          children.push(new Paragraph({ text: r, bullet: { level: 0 }, spacing: { after: 30 } }));
        }
        for (const a of exp.achievements) {
          children.push(new Paragraph({ text: a, bullet: { level: 0 }, spacing: { after: 30 } }));
        }
        if (exp.impact) {
          children.push(new Paragraph({ children: [new TextRun({ text: `Impact: ${exp.impact}`, italics: true, size: 20, font: 'Calibri' })], spacing: { after: 60 } }));
        }
      }
    }
    if (key === 'internships' && resume.internships.length > 0) {
      addHeading('Internship Experience');
      for (const intern of resume.internships) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${intern.role} — ${intern.company}`, bold: true, size: 22, font: 'Calibri' }),
              new TextRun({ text: `   (${intern.startDate} – ${intern.endDate})`, size: 20, color: '64748B', font: 'Calibri' }),
            ],
            spacing: { before: 80, after: 40 },
          })
        );
        for (const r of intern.responsibilities) {
          children.push(new Paragraph({ text: r, bullet: { level: 0 }, spacing: { after: 30 } }));
        }
      }
    }
    if (key === 'projects' && resume.projects.length > 0) {
      addHeading('Projects');
      for (const proj of resume.projects) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: proj.name, bold: true, size: 22, font: 'Calibri' }),
              new TextRun({ text: proj.technologies ? ` | ${proj.technologies}` : '', size: 20, color: '475569', font: 'Calibri' }),
            ],
            spacing: { before: 60, after: 30 },
          })
        );
        if (proj.description) children.push(new Paragraph({ text: proj.description, spacing: { after: 30 } }));
        for (const a of proj.achievements) children.push(new Paragraph({ text: a, bullet: { level: 0 }, spacing: { after: 30 } }));
      }
    }
    if (key === 'education' && resume.education.length > 0) {
      addHeading('Education');
      for (const edu of resume.education) {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${edu.degree}${edu.major ? ` in ${edu.major}` : ''} — ${edu.institution}`, bold: true, size: 22, font: 'Calibri' }),
              new TextRun({ text: `   ${edu.graduationYear || edu.endDate}`, size: 20, color: '64748B', font: 'Calibri' }),
            ],
            spacing: { before: 60, after: 30 },
          })
        );
        if (edu.gpa || edu.coursework) {
          children.push(new Paragraph({ text: [edu.gpa ? `GPA: ${edu.gpa}` : '', edu.coursework ? `Coursework: ${edu.coursework}` : ''].filter(Boolean).join(' | '), spacing: { after: 50 } }));
        }
      }
    }
    if (key === 'skills' && resume.skills.length > 0) {
      addHeading('Skills');
      const grouped = new Map<string, string[]>();
      for (const s of resume.skills) {
        const arr = grouped.get(s.category) || [];
        arr.push(s.name);
        grouped.set(s.category, arr);
      }
      grouped.forEach((names, cat) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${cat}: `, bold: true, size: 21, font: 'Calibri' }),
              new TextRun({ text: names.join(', '), size: 21, font: 'Calibri' }),
            ],
            spacing: { after: 40 },
          })
        );
      });
    }
    if (key === 'certifications' && resume.certifications.length > 0) {
      addHeading('Certifications');
      for (const cert of resume.certifications) {
        children.push(new Paragraph({ text: `${cert.name} — ${cert.issuer} (${cert.issueDate})`, bullet: { level: 0 }, spacing: { after: 30 } }));
      }
    }
    if (key === 'customSections' && resume.customSections.length > 0) {
      for (const sec of resume.customSections) {
        if (sec.items.length === 0) continue;
        addHeading(sec.title);
        for (const item of sec.items) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: `${item.heading}${item.subheading ? ` — ${item.subheading}` : ''}`, bold: true, size: 21, font: 'Calibri' })],
              spacing: { before: 50, after: 20 },
            })
          );
          if (item.description) children.push(new Paragraph({ text: item.description, spacing: { after: 40 } }));
        }
      }
    }
  }

  const docFile = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(docFile);
  saveAs(blob, `${safeFileSlug(resume.title)}.docx`);
}

export function exportTextDocumentToPdf(title: string, subtitle: string, body: string) {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 52;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(15, 23, 42);
  pdf.text(title, margin, y);
  y += 20;

  if (subtitle) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(subtitle, margin, y);
    y += 18;
  }

  pdf.setDrawColor(226, 232, 240);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 20;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5);
  pdf.setTextColor(30, 41, 59);
  const paragraphs = body.split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      y += 10;
      continue;
    }
    const wrapped = pdf.splitTextToSize(para, maxWidth) as string[];
    for (const line of wrapped) {
      if (y + 16 > pageHeight - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(line, margin, y);
      y += 15;
    }
  }

  pdf.save(`${safeFileSlug(title)}.pdf`);
}

export async function exportTextDocumentToDocx(title: string, subtitle: string, body: string) {
  const paragraphs: Paragraph[] = [
    new Paragraph({
      children: [new TextRun({ text: title, bold: true, size: 28, font: 'Calibri' })],
      spacing: { after: 60 },
      alignment: AlignmentType.LEFT,
    }),
  ];
  if (subtitle) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: subtitle, size: 21, color: '64748B', font: 'Calibri' })],
        spacing: { after: 200 },
      })
    );
  }
  for (const line of body.split('\n')) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: line, size: 22, font: 'Calibri' })],
        spacing: { after: 120 },
      })
    );
  }
  const docFile = new Document({ sections: [{ children: paragraphs }] });
  const blob = await Packer.toBlob(docFile);
  saveAs(blob, `${safeFileSlug(title)}.docx`);
}
