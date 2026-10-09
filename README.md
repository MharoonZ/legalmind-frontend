# LegalMind frontend

This Next.js/React/TypeScript app currently provides a development-only legal-PDF ingestion and review UI. The old 30-section Contract Act question form and `/ask` tests have been removed. The new search and question-answering interface will be built after the approved corpus is chunked and indexed.

## Run locally

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:3000/admin/ingest`. The backend must run locally on `127.0.0.1:8000` with `LEGAL_INGEST_ENABLED=true`, `ENVIRONMENT=development`, and the database migrated to head. Set `NEXT_PUBLIC_API_BASE_URL` in `.env.local` if the backend address differs. Never place credentials in a `NEXT_PUBLIC_` variable.

The screen registers legal PDFs and shows persisted page extraction, legal structure, audit findings, and approval controls. Upload queues work; the backend extraction and structure workers must run separately. The UI is loopback-only and has no production authentication.

## Checks

```powershell
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

See the [backend repository](https://github.com/MharoonZ/legalmind-backend) for the API, workers, schema, and migration instructions. Approval makes a revision eligible for Phase B; this frontend does not perform chunking, embeddings, or legal question answering.
