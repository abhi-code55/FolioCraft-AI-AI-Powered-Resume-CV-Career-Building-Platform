import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!getApps().length && firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id') {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getApps().length ? getAuth() : null;

interface AuthRequest extends Request {
  authUser?: DecodedIdToken | null;
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a moment before trying again.' },
});

app.use('/api', apiLimiter);

// Optional Firebase ID token verification middleware
async function attachAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ') && adminAuth) {
    const token = header.slice(7).trim();
    if (token) {
      try {
        req.authUser = await adminAuth.verifyIdToken(token);
      } catch {
        req.authUser = null;
      }
    }
  }
  next();
}

app.use('/api', attachAuth);

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function handleAiError(res: Response, error: unknown, fallbackMessage: string) {
  console.error('Gemini API error:', error);
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return res.status(403).json({
      error: 'The configured Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
      demoMode: true,
    });
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return res.status(429).json({
      error: 'AI request rate limit reached. Please wait a moment and try again.',
    });
  }
  return res.status(500).json({ error: fallbackMessage });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = ['.pdf', '.docx', '.txt'];
    const allowedMime = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'application/octet-stream',
    ];
    if (allowedExt.includes(ext) && (allowedMime.includes(file.mimetype) || ext === '.txt')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Please upload a PDF, DOCX, or TXT file.'));
    }
  },
});

app.get('/api/health', (_req: Request, res: Response) => {
  const ai = getAiClient();
  res.json({
    status: 'ok',
    aiConfigured: Boolean(ai),
  });
});

// Upload and extract resume text (+ optional AI structured parsing)
app.post('/api/upload/parse', (req: Request, res: Response) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload validation failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided.' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    let extractedText = '';

    try {
      if (ext === '.pdf') {
        const result = await extractText(new Uint8Array(req.file.buffer), { mergePages: true });
        extractedText = typeof result.text === 'string' ? result.text : '';
      } else if (ext === '.docx') {
        const result = await mammoth.extractRawText({ buffer: req.file.buffer });
        extractedText = result.value || '';
      } else if (ext === '.txt') {
        extractedText = req.file.buffer.toString('utf-8');
      }

      extractedText = extractedText.replace(/\r\n/g, '\n').trim();
      if (!extractedText) {
        return res.status(422).json({
          error: 'Could not extract selectable text from this file. If it is a scanned image PDF, please paste your resume text directly or upload a text-based PDF/DOCX.',
        });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.json({
          fileName: req.file.originalname,
          fileSize: req.file.size,
          fileType: ext.replace('.', '').toUpperCase(),
          extractedText: extractedText.slice(0, 30000),
          structured: null,
          aiConfigured: false,
        });
      }

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Parse the following resume text into structured JSON fields. Strictly extract ONLY facts present in the text. Do NOT invent or fabricate any companies, dates, degrees, or metrics.\n\nRESUME TEXT:\n${extractedText.slice(0, 24000)}`,
        config: {
          systemInstruction: 'You are an accurate resume parser. Extract only information explicitly present in the provided text. Leave missing fields as empty strings or empty arrays.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              personalInfo: {
                type: Type.OBJECT,
                properties: {
                  fullName: { type: Type.STRING },
                  professionalTitle: { type: Type.STRING },
                  email: { type: Type.STRING },
                  phone: { type: Type.STRING },
                  city: { type: Type.STRING },
                  state: { type: Type.STRING },
                  country: { type: Type.STRING },
                  linkedin: { type: Type.STRING },
                  github: { type: Type.STRING },
                  portfolio: { type: Type.STRING },
                },
              },
              summary: { type: Type.STRING },
              workExperience: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    company: { type: Type.STRING },
                    jobTitle: { type: Type.STRING },
                    location: { type: Type.STRING },
                    startDate: { type: Type.STRING },
                    endDate: { type: Type.STRING },
                    responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              education: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    institution: { type: Type.STRING },
                    degree: { type: Type.STRING },
                    major: { type: Type.STRING },
                    startDate: { type: Type.STRING },
                    endDate: { type: Type.STRING },
                    gpa: { type: Type.STRING },
                  },
                },
              },
              projects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    technologies: { type: Type.STRING },
                    description: { type: Type.STRING },
                    achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              skills: { type: Type.ARRAY, items: { type: Type.STRING } },
              certifications: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    issuer: { type: Type.STRING },
                    issueDate: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const structured = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        fileName: req.file.originalname,
        fileSize: req.file.size,
        fileType: ext.replace('.', '').toUpperCase(),
        extractedText: extractedText.slice(0, 30000),
        structured,
        aiConfigured: true,
      });
    } catch (error) {
      return handleAiError(res, error, 'Failed to parse uploaded document.');
    }
  });
});

// 1. AI Summary Generator & Rewriter
app.post('/api/ai/summary', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI API is not configured. Add GEMINI_API_KEY in Secrets to enable AI summary generation.',
      demoMode: true,
    });
  }

  const { currentSummary, targetRole, style, tone, length, resumeContext } = req.body ?? {};
  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Generate 2 distinct professional resume summary options grounded ONLY in the user's real background.\nTarget Role: ${String(targetRole || 'Not specified')}\nStyle: ${String(style || 'Experienced Professional')}\nTone: ${String(tone || 'Professional')}\nLength: ${String(length || 'Concise (3-4 sentences)')}\nCurrent Summary: ${String(currentSummary || '')}\nResume Context: ${JSON.stringify(resumeContext || {}).slice(0, 8000)}`,
      config: {
        systemInstruction: 'You are an expert career writer. Never invent experience, years, titles, or metrics not supported by the user input. If helpful metrics are missing, suggest placeholders like [X%] clearly.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            options: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  text: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to generate summary.');
  }
});

// 2. AI Resume Text / Bullet / Section Improver
app.post('/api/ai/improve-text', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI API is not configured. Running in manual editing mode.',
      demoMode: true,
    });
  }

  const { originalText, contextType, style, targetJobDescription } = req.body ?? {};
  if (!originalText || typeof originalText !== 'string') {
    return res.status(400).json({ error: 'originalText is required.' });
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Improve the following ${String(contextType || 'resume')} text in "${String(style || 'Professional')}" style.\n${targetJobDescription ? `Target Job Description:\n${String(targetJobDescription).slice(0, 4000)}\n` : ''}\nORIGINAL TEXT:\n${originalText.slice(0, 6000)}`,
      config: {
        systemInstruction: 'Rewrite for stronger action verbs, grammar, clarity, conciseness, and ATS relevance. NEVER fabricate credentials, employers, or numbers. Where measurable impact is suggested, use explicit bracketed placeholders like [X%] or [$Y] and note them in verificationNotes so the user verifies before accepting.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            improvedText: { type: Type.STRING },
            bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            changesSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
            verificationNotes: { type: Type.STRING },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to improve text.');
  }
});

// 3. AI Skill Recommendations
app.post('/api/ai/skills-suggest', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { targetRole, existingSkills, jobDescription } = req.body ?? {};
  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Recommend relevant skills to highlight or learn for target role: ${String(targetRole || 'Software Engineer')}.\nExisting Skills: ${JSON.stringify(existingSkills || []).slice(0, 2000)}\nJob Description: ${String(jobDescription || '').slice(0, 4000)}`,
      config: {
        systemInstruction: 'Return categorized skill suggestions. Distinguish clearly between skills likely adjacent to existing ones and new skills to learn.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to suggest skills.');
  }
});

// 4. AI Resume Generation from Minimal Information
app.post('/api/ai/generate-from-minimal', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { name, education, skills, projects, experience, careerGoal, targetJob, docType } = req.body ?? {};
  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Build an editable ${docType === 'cv' ? 'CV' : 'Resume'} draft strictly from these user-provided facts:\nName: ${String(name || '')}\nTarget Job: ${String(targetJob || '')}\nCareer Goal: ${String(careerGoal || '')}\nEducation: ${String(education || '')}\nSkills: ${String(skills || '')}\nProjects: ${String(projects || '')}\nExperience/Internships: ${String(experience || '')}`,
      config: {
        systemInstruction: 'Create a structured, editable resume draft using ONLY the facts provided by the user. Never invent employers, certifications, degrees, or metrics. Use bracketed placeholders like [Metric] only where appropriate for the user to fill in.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            professionalTitle: { type: Type.STRING },
            summary: { type: Type.STRING },
            workExperience: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  company: { type: Type.STRING },
                  jobTitle: { type: Type.STRING },
                  responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            projects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  technologies: { type: Type.STRING },
                  description: { type: Type.STRING },
                  achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            education: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  institution: { type: Type.STRING },
                  degree: { type: Type.STRING },
                  graduationYear: { type: Type.STRING },
                },
              },
            },
            skills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to generate resume draft.');
  }
});

// 5. AI Resume Analyzer (13-dimension breakdown)
app.post('/api/ai/analyze-resume', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI API is not configured. Resume analysis requires a configured server-side GEMINI_API_KEY.',
      demoMode: true,
    });
  }

  const { resumeText, targetRole } = req.body ?? {};
  if (!resumeText || typeof resumeText !== 'string') {
    return res.status(400).json({ error: 'resumeText is required.' });
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze this resume thoroughly for target role "${String(targetRole || 'General Professional')}".\n\nRESUME:\n${resumeText.slice(0, 22000)}`,
      config: {
        systemInstruction: 'Provide an honest, evidence-based resume evaluation. Score every dimension from 0 to 100 based strictly on the provided resume content. Include a clear disclaimer that ATS and resume scores are algorithmic estimates, not guarantees of employer screening outcomes.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.NUMBER },
            careerLevel: { type: Type.STRING },
            disclaimer: { type: Type.STRING },
            breakdown: {
              type: Type.OBJECT,
              properties: {
                atsCompatibility: { type: Type.NUMBER },
                formatting: { type: Type.NUMBER },
                summary: { type: Type.NUMBER },
                skills: { type: Type.NUMBER },
                workExperience: { type: Type.NUMBER },
                projects: { type: Type.NUMBER },
                education: { type: Type.NUMBER },
                achievements: { type: Type.NUMBER },
                keywords: { type: Type.NUMBER },
                grammar: { type: Type.NUMBER },
                readability: { type: Type.NUMBER },
                impact: { type: Type.NUMBER },
                completeness: { type: Type.NUMBER },
              },
            },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            sectionFeedback: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  section: { type: Type.STRING },
                  status: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
              },
            },
            actionableRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to analyze resume.');
  }
});

// 6. Dedicated ATS Resume Checker
app.post('/api/ai/ats-check', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'Gemini AI API is not configured. ATS verification requires GEMINI_API_KEY.',
      demoMode: true,
    });
  }

  const { resumeText, fileType, targetRole } = req.body ?? {};
  if (!resumeText || typeof resumeText !== 'string') {
    return res.status(400).json({ error: 'resumeText is required.' });
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Perform an ATS (Applicant Tracking System) structural and parsing audit.\nFile Format: ${String(fileType || 'Structured Editor / PDF')}\nTarget Role: ${String(targetRole || 'General')}\n\nRESUME TEXT:\n${resumeText.slice(0, 22000)}`,
      config: {
        systemInstruction: 'Audit headings, section presence (Contact, Summary, Education, Skills, Experience, Projects, Certifications, Achievements), date formatting consistency, potential parsing hazards (tables, multi-column artifacts, non-standard characters, missing headings), and keyword coverage. Clearly note that ATS scores are estimates and not employer screening guarantees.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            atsScore: { type: Type.NUMBER },
            disclaimer: { type: Type.STRING },
            recognizedSections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  section: { type: Type.STRING },
                  present: { type: Type.BOOLEAN },
                  details: { type: Type.STRING },
                },
              },
            },
            parsingHazards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  issue: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  fix: { type: Type.STRING },
                },
              },
            },
            keywordDensityNotes: { type: Type.STRING },
            dateConsistencyCheck: { type: Type.STRING },
            headingAudit: { type: Type.STRING },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to run ATS check.');
  }
});

// 7. Job Description Resume Matcher
app.post('/api/ai/job-match', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { resumeText, jobDescription, jobTitle, companyName } = req.body ?? {};
  if (!resumeText || !jobDescription) {
    return res.status(400).json({ error: 'Both resumeText and jobDescription are required.' });
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Compare the candidate's resume against this target job.\nCompany: ${String(companyName || 'Not specified')}\nJob Title: ${String(jobTitle || 'Not specified')}\n\nJOB DESCRIPTION:\n${String(jobDescription).slice(0, 10000)}\n\nRESUME:\n${String(resumeText).slice(0, 18000)}`,
      config: {
        systemInstruction: 'Compare required/preferred skills, qualifications, experience, and keywords honestly. Never invent experience. Provide actionable section-specific tailoring suggestions.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matchScore: { type: Type.NUMBER },
            disclaimer: { type: Type.STRING },
            matchingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            relevantExperience: { type: Type.ARRAY, items: { type: Type.STRING } },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            sectionRecommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  section: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                },
              },
            },
            tailoringSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to match resume against job description.');
  }
});

// 8. AI Cover Letter Generator
app.post('/api/ai/cover-letter', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { resumeText, jobTitle, companyName, jobDescription, hiringManager, industry, experienceLevel, tone, letterType, existingContent, refineInstruction } = req.body ?? {};
  try {
    const prompt = existingContent && refineInstruction
      ? `Refine this cover letter according to: "${String(refineInstruction)}".\nTone: ${String(tone || 'Professional')}\n\nEXISTING COVER LETTER:\n${String(existingContent).slice(0, 10000)}`
      : `Write a tailored ${String(letterType || 'Professional')} cover letter.\nJob Title: ${String(jobTitle || '')}\nCompany: ${String(companyName || '')}\nHiring Manager: ${String(hiringManager || 'Hiring Team')}\nIndustry: ${String(industry || '')}\nExperience Level: ${String(experienceLevel || '')}\nTone: ${String(tone || 'Professional')}\n\nJOB DESCRIPTION:\n${String(jobDescription || '').slice(0, 8000)}\n\nCANDIDATE RESUME:\n${String(resumeText || '').slice(0, 14000)}`;

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        systemInstruction: 'Write an authentic, specific cover letter grounded strictly in the candidate’s actual resume facts and the target job description. Never fabricate roles, degrees, or achievements.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            content: { type: Type.STRING },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to generate cover letter.');
  }
});

// 9. LinkedIn Profile Assistant
app.post('/api/ai/linkedin', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { headline, about, experience, skills, projects, education, certifications, targetRole } = req.body ?? {};
  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Audit and generate improved LinkedIn profile copy for target role "${String(targetRole || '')}".\nHeadline: ${String(headline || '')}\nAbout: ${String(about || '')}\nExperience: ${String(experience || '')}\nProjects: ${String(projects || '')}\nEducation: ${String(education || '')}\nCertifications: ${String(certifications || '')}\nSkills: ${String(skills || '')}`,
      config: {
        systemInstruction: 'Evaluate profile completeness and generate copy-ready LinkedIn headline options, an About narrative, experience/project rewrites, skill suggestions, and content post ideas strictly grounded in user-provided info. State clearly that suggestions are for manual copy-paste into LinkedIn.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            completenessScore: { type: Type.NUMBER },
            headlineSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            aboutSection: { type: Type.STRING },
            experienceHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
            skillSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            profileImprovements: { type: Type.ARRAY, items: { type: Type.STRING } },
            contentIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to generate LinkedIn recommendations.');
  }
});

// 10. AI Mock Interview Platform (Generate questions, rubric evaluation, follow-up probes, and session debrief)
app.post('/api/ai/interview', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const {
    mode,
    category,
    targetRole,
    companyName,
    difficulty,
    questionCount,
    focusAreas,
    resumeText,
    jobDescription,
    question,
    userAnswer,
    followUpQuestion,
    followUpAnswer,
    sessionSummaryPayload,
  } = req.body ?? {};

  try {
    if (mode === 'evaluate') {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Evaluate this mock interview answer thoroughly.\nCategory: ${String(category || 'Behavioral')}\nDifficulty: ${String(difficulty || 'Mid-Level')}\nTarget Role: ${String(targetRole || '')}\nCompany: ${String(companyName || 'Not specified')}\nQuestion: ${String(question || '')}\nCandidate Resume Context: ${String(resumeText || '').slice(0, 5000)}\nCandidate Answer: ${String(userAnswer || '')}`,
        config: {
          systemInstruction:
            'You are a senior hiring panelist conducting a realistic mock interview. Score the answer 0-100 overall and across 4 rubric dimensions (clarity, relevance, starStructure, depth). List specific strengths, actionable improvements, communication coaching tips, an improved sample framing strictly grounded in the candidate’s real resume context (never invent credentials or metrics), and one realistic follow-up probing question based directly on what they answered.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.NUMBER },
              rubric: {
                type: Type.OBJECT,
                properties: {
                  clarity: { type: Type.NUMBER },
                  relevance: { type: Type.NUMBER },
                  starStructure: { type: Type.NUMBER },
                  depth: { type: Type.NUMBER },
                },
              },
              feedback: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
              communicationTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvedAnswer: { type: Type.STRING },
              followUpQuestion: { type: Type.STRING },
            },
          },
        },
      });
      return res.json(JSON.parse((response.text ?? '{}').trim()));
    }

    if (mode === 'followup') {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Evaluate the candidate's follow-up response.\nTarget Role: ${String(targetRole || '')}\nOriginal Question: ${String(question || '')}\nInitial Answer: ${String(userAnswer || '').slice(0, 2000)}\nFollow-Up Probe: ${String(followUpQuestion || '')}\nFollow-Up Answer: ${String(followUpAnswer || '')}`,
        config: {
          systemInstruction:
            'Assess whether the candidate directly addressed the interviewer follow-up probe with clarity, concrete technical/behavioral detail, and ownership. Return a score (0-100), concise diagnostic feedback, and one crisp takeaway.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.NUMBER },
              feedback: { type: Type.STRING },
              takeaway: { type: Type.STRING },
            },
          },
        },
      });
      return res.json(JSON.parse((response.text ?? '{}').trim()));
    }

    if (mode === 'summary') {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Generate an end-of-interview debrief for target role "${String(targetRole || 'Candidate')}" (${String(category || 'Interview')}, ${String(difficulty || 'Mid-Level')}).\nSession Q&A Data:\n${JSON.stringify(sessionSummaryPayload || []).slice(0, 14000)}`,
        config: {
          systemInstruction:
            'Synthesize performance across all answered mock interview questions into an honest, practical hiring-panel debrief with readinessBand (e.g. "Interview Ready", "Close — Polish Needed", "Early Prep"), overallVerdict, topStrengths, priorityPracticeAreas, and concrete next-step drills.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              readinessBand: { type: Type.STRING },
              overallVerdict: { type: Type.STRING },
              topStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              priorityPracticeAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });
      return res.json(JSON.parse((response.text ?? '{}').trim()));
    }

    const count = Math.min(8, Math.max(3, Number(questionCount) || 5));
    const focusNote = Array.isArray(focusAreas) && focusAreas.length > 0
      ? `\nResume Gaps / Priority Focus Areas to Probe:\n- ${focusAreas.slice(0, 8).join('\n- ')}`
      : '';

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Generate ${count} realistic mock interview questions for category "${String(category || 'Technical Interview')}" at "${String(difficulty || 'Mid-Level')}" level for role "${String(targetRole || 'Software Engineer')}".\nCompany: ${String(companyName || 'Not specified')}${focusNote}\nResume Context: ${String(resumeText || '').slice(0, 8000)}\nJob Description: ${String(jobDescription || '').slice(0, 5000)}`,
      config: {
        systemInstruction:
          'Act as an experienced interviewer. Tailor questions directly to the candidate’s resume projects/experience, target role, difficulty level, job description, and any highlighted skill gaps. Include focusArea, STAR coaching tip, and a concise sample answer approach without fabricating candidate credentials.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  focusArea: { type: Type.STRING },
                  starTip: { type: Type.STRING },
                  sampleApproach: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    return res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to run interview preparation.');
  }
});

// 11. Career Skill Gap Analyzer
app.post('/api/ai/skill-gap', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { resumeText, targetJob, jobDescription } = req.body ?? {};
  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Analyze skill gaps for target job "${String(targetJob || '')}".\nJob Description:\n${String(jobDescription || '').slice(0, 8000)}\n\nCandidate Resume:\n${String(resumeText || '').slice(0, 14000)}`,
      config: {
        systemInstruction: 'Categorize existing and missing skills into Beginner, Intermediate, and Advanced levels, identify priority gaps, and suggest realistic learning paths, projects, and certifications.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            readinessScore: { type: Type.NUMBER },
            existingSkills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  level: { type: Type.STRING },
                },
              },
            },
            missingSkills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  targetLevel: { type: Type.STRING },
                },
              },
            },
            skillsToImprove: { type: Type.ARRAY, items: { type: Type.STRING } },
            learningPaths: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  phase: { type: Type.STRING },
                  focus: { type: Type.STRING },
                  resources: { type: Type.STRING },
                  duration: { type: Type.STRING },
                },
              },
            },
            projectSuggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  skillsCovered: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            certificationSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
        },
      },
    });
    res.json(JSON.parse((response.text ?? '{}').trim()));
  } catch (error) {
    handleAiError(res, error, 'Failed to analyze skill gaps.');
  }
});

// 12. Conversational AI Career Assistant
app.post('/api/ai/career-chat', async (req: Request, res: Response) => {
  const ai = getAiClient();
  if (!ai) {
    return res.status(503).json({ error: 'Gemini AI API is not configured.', demoMode: true });
  }

  const { messages, resumeContext, jobDescription, includeContext } = req.body ?? {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array is required.' });
  }

  try {
    const contextHeader =
      includeContext && (resumeContext || jobDescription)
        ? `User consented context:\nResume: ${String(resumeContext || '').slice(0, 8000)}\nTarget JD: ${String(jobDescription || '').slice(0, 4000)}\n\n`
        : '';

    const transcript = messages
      .slice(-12)
      .map((m: { role: string; content: string }) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${String(m.content).slice(0, 3000)}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `${contextHeader}Conversation:\n${transcript}\n\nRespond to the user's latest message clearly, practically, and concisely.`,
      config: {
        systemInstruction: 'You are FolioCraft Career Strategist. Help with resumes, academic/professional CVs, job search strategy, skill development, project ideas, and interview prep. Never fabricate credentials or exaggerate results.',
      },
    });
    res.json({ reply: response.text || 'I could not generate a response. Please try rephrasing your question.' });
  } catch (error) {
    handleAiError(res, error, 'Career Assistant failed to respond.');
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
