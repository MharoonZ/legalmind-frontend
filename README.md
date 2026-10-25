# LegalMind AI — Frontend

Next.js web application for **LegalMind AI**, a Final Year Project that helps people and small businesses understand Pakistani legal documents, check contracts for risks, and generate grounded legal assistance with article-level citations.

**Related repo:** [legalmind-backend](https://github.com/MharoonZ/legalmind-backend)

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

The local backend-testing frontend is implemented. The wider product described
above remains planned. The delivery branch is `shimza`; the original Phase C
implementation is also preserved on the local `shimza-phase-c` branch.

## Run the testing frontend

All work is inside `D:\PART C SHIMZA FYP`.

Start the backend from its folder in one terminal:

```powershell
cd 'D:\PART C SHIMZA FYP\legalmind-backend'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Start the frontend in another terminal:

```powershell
cd 'D:\PART C SHIMZA FYP\legalmind-frontend'
npm.cmd install
npm.cmd run dev
```

Open **http://localhost:3000**. If the applications are already running, open
the URL directly instead of starting duplicate servers.

The app uses Next.js, TypeScript and Tailwind and calls the real Phase C
`POST /ask` directly from the browser. `.env.example` is the tracked public
configuration template. `.env.local` contains only
`NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000` and is ignored by Git.
For another checkout, copy the template to `.env.local`. Restart Next.js after
changing it. Keep database credentials and OpenAI keys exclusively in the
backend's ignored `.env`. Its `CORS_ORIGINS` must allow `http://localhost:3000`.

### How to test manually

1. Click **Read a section**, then **Ask LegalMind**. Examples only fill the box;
   they never send an AI request automatically. The first question can take
   several minutes while the backend loads local models.
2. Read the returned status and answer. Partial answers, clarification,
   unavailable service and insufficient evidence have different displays.
3. Click a citation or a claim's citation button. Compare its quotation, law,
   section/paragraph label, filename and physical PDF page with the original
   PDF. Labels are exactly those supplied by the backend.
4. For clarification, choose an actual returned law or click **Add the missing
   detail**. The frontend sends the prior question in `context.previous_query`,
   preserving any selected law/instrument. **New question** clears that context.
5. Try **Check missing evidence** and **Try an unclear reference**. Review the
   missing information and limitations. Use **Response details** to inspect or
   copy the current JSON when reporting a backend issue. No question history
   is saved to local storage or added by this frontend.

Evidence links use only safe HTTP(S) URLs actually supplied by the backend.
The frontend cannot open PDFs missing from backend storage and creates no
guessed PDF links. Citation verification is performed by the backend; the
interface does not certify legal correctness or applicability. Cancelling
stops waiting in the browser; the backend may finish processing the request.
Requests time out after four minutes and are never retried automatically.

### Checks

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:setup
npm.cmd test
npm.cmd run test:live
```

The default browser suite uses clearly synthetic API fixtures to check UI
behavior, not legal accuracy. Browser binaries stay in ignored `.browsers`.
The live suite connects to the real backend and checks unsupported-question
handling without an AI call. To opt into one real AI browser test:

```powershell
$env:LEGALMIND_LIVE_AI='1'
npm.cmd run test:live
Remove-Item Env:LEGALMIND_LIVE_AI
```

That test can incur an OpenAI API charge. The live suite disables screenshots
and traces to avoid recording real excerpts. Passing proves the browser-to-API
path, not legal accuracy. Source-PDF review and corpus/reference work remain.

`src/components/question-tester.tsx` is the interface; `src/lib/ask.ts` handles
the actual API contract, input checks, cancellation, timeout, and safe links;
`src/app/globals.css` contains responsive styles. `tests/` contains synthetic
UI tests and separate real-backend tests. Backend logic is unchanged.

Verification on 23 October 2026: TypeScript and the production build passed;
all 14 synthetic browser tests passed, including repeated follow-up/law context,
keyboard access, cancellation and the mobile layout. The actual backend's
unsupported-question browser test passed, confirming the browser request and
CORS path. After the user's approval, the additional AI browser test was run
once and failed at its four-minute answer deadline. The saved browser state
still showed loading at 239 seconds. The backend log recorded HTTP 200 from
OpenAI, but the browser did not receive and display a complete answer within
the test/frontend wait window, so the live citation-opening check was not
reached. This exposes a runtime latency/wait-window issue; it does not establish
a credential failure or a successful end-to-end answer. No second AI question
was submitted. The next step is to measure backend preparation/verification
latency and set an appropriate frontend wait window before another approved
live test. No backend credentials were found in frontend source or browser
bundles. Work remains local and uncommitted.

This software assists legal understanding; it is **not** a substitute for a licensed lawyer.

## Existing shimza screens preserved

The earlier local upload page at `/admin/ingest` and PDF inspector at
`/admin/ingest/inspect` are retained alongside the current Phase C question
tester. The inspector reads the compatibility endpoints under
`/local-admin/legal/inspection`; registration still uses
`/local-admin/legal/uploads`. These pages remain local development tools.

The previous sample-answer UI tests are superseded by
`tests/question-tester.spec.ts`, which tests the current Phase C response format.
The ingestion/inspector tests remain in the browser suite. Run `npm.cmd run lint`,
`npm.cmd run typecheck`, `npm.cmd run build`, and `npm.cmd test` before pushing.
