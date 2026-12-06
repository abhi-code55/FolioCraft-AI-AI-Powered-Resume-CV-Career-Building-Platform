# FolioCraft — AI Resume, CV & Career Platform

Full-stack React + TypeScript + Express + Firebase Firestore platform for building ATS-friendly resumes, academic CVs, cover letters, and running AI-assisted resume, ATS, job match, interview, LinkedIn, and skill gap diagnostics.

## Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: Server-side Gemini API key (`@google/genai` using `gemini-4-hydrogen`). Never exposed to browser code.
- `APP_URL`: Runtime deployment URL.

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide icons, jsPDF, docx.
- **Backend**: Express (`server.ts`) on port `3000` with rate limiting, in-memory Multer upload parsing (`unpdf`, `mammoth`), Firebase ID token verification (`firebase-admin`), and server-side Gemini routes (`/api/ai/*`).
- **Database & Auth**: Firebase Authentication (Google Sign-In) & Cloud Firestore with hardened `firestore.rules` and schema blueprint in `firebase-blueprint.json`.

## Testing Instructions
1. Run TypeScript type check: `npm run lint`
2. Lint Firestore security rules: `npx eslint firestore.rules`
3. Build production bundle: `npm run build`
4. Start development server: `npm run dev` (serves on `http://localhost:3000`).

## Deployment Instructions
1. Set `GEMINI_API_KEY` in your hosting environment secrets.
2. Deploy Firestore security rules (`firestore.rules`).
3. Build client bundle with `npm run build`.
4. Start production server with `npm start` (`node server.ts` or `tsx server.ts` depending on Node TypeScript stripping support).
