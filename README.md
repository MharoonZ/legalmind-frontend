# LegalMind AI — Frontend

Next.js web application for **LegalMind AI**, a Final Year Project that helps people and small businesses understand Pakistani legal documents, check contracts for risks, and generate grounded legal assistance with article-level citations.

**Related repo:** [legalmind-backend](https://github.com/MharoonZ/legalmind-backend)

## Local PDF extraction inspector

This feature was developed on `shimza-corpus-extraction` from `origin/haroon`
and is delivered through the shared `shimza` branch. To use it,
open http://localhost:3000/admin/ingest for PDF registration and
http://localhost:3000/admin/ingest/inspect for inspection. Both pages are
available only in development on a loopback hostname; the backend also
checks the connecting IP, Host and Origin. Keep both servers bound to loopback.

The inspector compares a rendered **original PDF page** with the stored machine
transcription. It shows all page outcomes, missing coverage, native/OCR/mixed
methods, OCR warnings, raw or normalized text and ordered blocks/coordinates.
On narrow screens the original and text stack vertically. Refresh updates a
running job. Completed processing means that page outcomes were recorded;
failed and needs-review pages still require attention. This screen never
approves text or marks a page blank.

Use Haroon's matching backend working branch and its
`docs/LEGAL_PDF_EXTRACTION.md` guide, including `LEGAL_INGEST_ENABLED=true` and
`CORS_ORIGINS=http://localhost:3000`. The backend database URL stays in its own
private `.env`. Only `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000` belongs in
frontend `.env.local`; the fallback already uses that address. No AI key is
needed for extraction or inspection.

```powershell
npm.cmd ci
npm.cmd run dev -- --hostname localhost
# In another terminal:
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test:e2e -- tests/legal-inspector.spec.ts tests/legal-ingest.spec.ts
```

Inspector browser tests use clearly synthetic API/image fixtures and run on
desktop and mobile Chromium. They do not establish pilot transcription accuracy.
The production build deliberately returns 404 for these local admin pages.

---

## About the project

Legal help in Pakistan is often expensive and hard to access. General AI tools also hallucinate legal references because they are not grounded in verified Pakistani law.

LegalMind AI addresses this by:

- Summarizing legal documents in clear English with statute references
- Checking uploaded contracts for risky, missing, or inconsistent clauses
- Matching findings to verified Pakistani legal provisions (article / section / page)
- Supporting document generation from reviewed templates
- Connecting users with wakeels (lawyers) through the platform

The system focuses on Pakistani law (especially contract law and curated legal domains stored in the knowledge base). It uses retrieval-augmented generation (RAG) so answers stay tied to retrieved evidence instead of free-form guessing.

**Institution:** COMSATS University Islamabad (CUI), Lahore Campus  
**Degree:** BSc (Hons.) Software Engineering — Session 2023–2027  
**Specialization:** AI, NLP, Data Science, Web Development

---

## What this repository contains

This repo is the **frontend** only:

| Area | Responsibility |
|------|----------------|
| User dashboard | Upload contracts, ask questions, view risk reports and summaries |
| Wakeel dashboard | Case handling, messaging, review of AI-assisted analysis |
| Admin dashboard | Users, wakeels, contracts, and system monitoring |
| UI & forms | Contract editors, citation views, validated forms |
| Real-time UX | Chat with wakeels and streamed AI responses (via backend) |

Business logic, RAG, OCR, and legal retrieval live in the **backend** repo.

---

## Planned tech stack (frontend)

| Layer | Technology |
|-------|------------|
| Framework | Next.js (React + TypeScript) |
| Styling / UI | Tailwind CSS, shadcn/ui |
| Forms | React Hook Form, Zod |
| Client data | TanStack Query |
| Editing / PDFs | Tiptap, PDF.js |
| Auth / files | Supabase Auth & Storage (via backend contracts) |
| Hosting (planned) | Vercel |

---

## Core product features (shared with backend)

1. Legal issue taxonomy (status, risk, drafting quality)
2. Contextual query rewriting
3. Legal case context memory
4. Contextualized legal chunks
5. Law version / amendment awareness
6. Missing-fact clarification questions
7. Smart context compression
8. Contract scenario (“what-if”) testing
9. Payment and deadline calculator
10. Evidence-based answer verification
11. Automatic re-check after contract edits

---

## Team

| Member | GitHub | Personal branch |
|--------|--------|-----------------|
| Mian Haroon Zahid (lead) | [MharoonZ](https://github.com/MharoonZ) | `haroon` |
| Abdullah Zahid | [MAbdullahZahid](https://github.com/MAbdullahZahid) | `abdullah` |
| Shimza Sajid | [ShimzaSajid](https://github.com/ShimzaSajid) | `shimza` |

**Supervisor:** Muhammad Shahid (Assistant Professor)

---

## Git workflow

1. Clone this repo and pull latest `main`
2. Check out **your** branch: `haroon` / `abdullah` / `shimza`
3. Develop and push to your branch
4. Open a **Pull Request** into `main`
5. Merge after review

Do **not** push directly to `main`.

```bash
git clone https://github.com/MharoonZ/legalmind-frontend.git
cd legalmind-frontend
git checkout <your-branch>
```

---

## Status

Sprint 1 question-and-evidence frontend is implemented with Next.js App Router,
TypeScript, and Tailwind CSS. It includes a question form, loading and error states,
supported/unsupported answers, and expandable citations. Each returned citation
shows its quotation, section, page, evidence ID, and available statute metadata.

### Run locally

Requires Node.js 20.9 or newer (developed with Node.js 24 LTS).

```bash
npm ci
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env.local`. If PowerShell blocks
npm scripts, use `npm.cmd` / `npx.cmd` instead of `npm` / `npx`.
Open http://localhost:3000. `NEXT_PUBLIC_API_BASE_URL` defaults to
`http://127.0.0.1:8000`; set it in `.env.local` to change the API address and restart
the frontend (rebuild for production). This value is public; never put secrets in
`NEXT_PUBLIC_` variables. Local environment files are ignored by Git.

Run the sibling backend on its latest `main` branch using its README:

```bash
python -m venv .venv
# Activate .venv, install requirements-dev.txt, and privately configure .env.
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload
```

Backend `CORS_ORIGINS` must include `http://localhost:3000`. If opening the frontend
at `http://127.0.0.1:3000`, allow that origin too. Set
`$env:LEGALMIND_DEBUG = 'false'` in PowerShell before starting the backend if a
machine-wide `DEBUG=release` value causes settings validation to fail. Its root `.env`
must contain Abdullah's database and AI configuration, including `DATABASE_URL`
and `OPENAI_API_KEY` (legacy alias: `LLM_API_KEY`). Never copy those secrets into
the frontend. Database migrations, corpus imports, and embedding writes require
coordination with the backend team; the frontend does not perform them.

### Updated AI API contract

The frontend sends `POST /ask` with `{ "question": "..." }` (3–500 characters after
trimming, including at least one letter or number). It validates the response
contract from backend `app/schemas/ask.py` on `main` commit `0930f4c`:

- `supported: true`: `answer`, `quote`, and `evidence_id` are strings; `section`
  and `page` are integers. Clicking the citation reveals the quotation and metadata.
- The additive `citations` array contains every supporting passage. Its first
  entry must match the four flat evidence fields. All entries are displayed;
  `section_title`, `law_name`, and `jurisdiction` are shown when provided.
- `supported: false`: `answer` is the refusal message, all four evidence fields
  are `null`, and `citations` is empty. The UI shows no citation.
- `503` means the corpus or model is unavailable, not that the question is
  unsupported. The form offers a retry. Requests time out after 120 seconds to
  allow for the backend's model timeout and retries.

The updated backend performs retrieval and calls the configured AI provider.
The client still accepts the older flat citation schema for compatibility.
Fixtures in `tests/fixtures` are only for intercepted browser tests: `ask.json`
contains the old sample, and `ai-ask.json` contains the updated backend's documented
examples. The application never substitutes these for failed API responses.

### Checks

```bash
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts the frontend and tests desktop and mobile Chromium. It covers
request payloads, loading, input validation, evidence expansion, unsupported
responses, malformed responses, HTTP/network errors, retries, and timeouts.
With the backend running, include the real browser-to-API integration test:

```powershell
$env:LEGALMIND_LIVE_API = '1'
npm.cmd run test:e2e
```

On macOS/Linux use `LEGALMIND_LIVE_API=1 npm run test:e2e`. Without this flag, the
live tests are explicitly skipped. The live test makes one actual AI request in
desktop Chromium and compares the page with that same response (AI wording may
vary between requests). All other API responses are intercepted fixtures.
These checks verify UI and integration behavior, **not legal accuracy** or
retrieval quality. A live supported-answer test must fail if the API fails;
fixture tests passing does not establish that the AI service is working.

This software assists legal understanding; it is **not** a substitute for a licensed lawyer.
