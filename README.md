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

Project setup phase. Application scaffolding will be added next.

This software assists legal understanding; it is **not** a substitute for a licensed lawyer.
