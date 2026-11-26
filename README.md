# LegalMind frontend

LegalMind is a Next.js/React/TypeScript application for cited legal AI assistance and User–Wakeel service engagements. The backend owns retrieval, authentication, permissions, versioned contracts and private data.

Delivery branch: `shimza`. Backend branch: `feature/ask` in [legalmind-backend](https://github.com/MharoonZ/legalmind-backend). See the [implementation and verification report](https://github.com/MharoonZ/legalmind-backend/blob/feature/ask/docs/PLATFORM_IMPLEMENTATION.md) for the schema, API map, security details and operational limits.

## Implemented pages

| Route | Behavior |
| --- | --- |
| `/` | Public homepage and links to AI, discovery and authentication |
| `/login`, `/register` | Dedicated authentication; User/Wakeel registration only |
| `/forgot-password`, `/reset-password` | Operator-assisted recovery and one-use reset |
| `/ask`, `/ask/{id}` | Guest or saved AI conversation, citations, follow-ups and history |
| `/dashboard` | Actions appropriate to the signed-in role |
| `/profile`, `/settings` | Personal/professional profile, verification status and password |
| `/wakeels`, `/wakeels/{id}` | Actual verified profiles, filters and completed-engagement reviews |
| `/messages`, `/messages/{id}` | Human messaging, unread state, reports and preparation requests |
| `/agreements` | Requests and service contracts |
| `/agreements/request/{conversation}` | User preparation request |
| `/agreements/new/{conversation}` | Wakeel contract draft |
| `/agreements/{id}` | Review, negotiation, immutable versions, signing, amendments and closure |
| `/cases`, `/cases/new/{agreement}`, `/cases/{id}` | Related cases, notes, dates, history and private files |
| `/notifications` | Read/unread notifications and history |
| `/admin` | User management, Wakeel verification, reported content, disputes and audit |

Guest chats stay in the browser tab's session storage, expire after twelve hours and are capped at twenty exchanges. They are not permanently recorded by /ask. Login retains the current transcript; saving or continuing it creates a private database chat. Authenticated history survives logout/login. Human messages are separate and refresh every five seconds.

Contracts always originate from the Wakeel. Users can accept, decline with a reason or request changes. Both participants sign the same immutable version before activation. Amendments require new mutual signatures, closure requires both confirmations, and disputes enter admin review. Completed engagements permit one review per participant.

The existing QA tester moved to `/inspect`. Local ingestion at `/admin/ingest` and `/admin/ingest/inspect` remains available under the backend's existing local-development restrictions. These tools are separate from platform administration.

## Run locally

Use Node.js/npm compatible with the package manifest. Install reproducibly:

```powershell
npm ci
# If .env.local does not exist, copy .env.example to .env.local.
npm run dev
```

Open `http://localhost:3000`. Set these nonsecret frontend values in `.env.local`:

```dotenv
BACKEND_URL=http://127.0.0.1:8000
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

BACKEND_URL is used by the Next.js server proxy. NEXT_PUBLIC_API_BASE_URL is retained for the local QA/ingestion tools. If /ask requires an API key, configure BACKEND_API_KEY only on the Next.js server. Database passwords and LLM credentials stay in the backend's ignored environment file.

In the backend checkout, with its virtual environment activated and existing environment configured:

```powershell
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m scripts.manage_accounts create-admin --email owner@example.com
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Create the administrator once with the actual owner's email; the command prompts privately for its password. The live migration was applied, but no administrator or sample Wakeel was created. Discovery is empty until real Wakeels register and an administrator verifies them.

The backend must allow `http://localhost:3000` in CORS_ORIGINS. Restart Next.js after changing its environment. For a production build:

```powershell
npm run build
npm start
```

Production requires HTTPS and backend production cookie/security settings. The frontend receives an HttpOnly session cookie through the same-origin proxy; browser code never receives database/provider secrets. Private APIs check authorization on the backend.

## Checks

```powershell
npm run typecheck
npm run lint
npm run build
npm run test:setup
npm test
```

The retained tool browser suite uses synthetic response fixtures. To test the complete platform, first start the isolated backend in another terminal from the backend checkout:

```powershell
python -m pip install -r requirements-dev.txt
python -m uvicorn tests.platform_server:app --host 127.0.0.1 --port 8011
```

Then run:

```powershell
npm run test:platform
```

This starts a separate frontend on port 3011. The backend test server creates a temporary SQLite database, synthetic test identities and fixture corpus with a scripted model. It never loads live credentials or inserts test users into Supabase. Restart it before repeating the suite to reset test state. Stop it after testing.

All three platform browser scenarios passed on 26 November 2026. They cover guest-to-saved chat, logout/login restoration and browser back/forward navigation; discovery, messaging, preparation, revisions, signing, completion, ratings and cases; registration and administrator access. Responsive checks cover public/private pages at 1440, 768 and 390 pixel widths. TypeScript, ESLint, the Next.js 16.4.6 production build and all 23 retained tool browser tests also passed. npm audit reported zero vulnerabilities after dependency updates. These checks do not constitute a load test or verify legal correctness.

Optional retained-tool live checks:

```powershell
npm run test:live
# Opt in to one real provider-backed AI check:
$env:LEGALMIND_LIVE_AI='1'
npm run test:live
Remove-Item Env:LEGALMIND_LIVE_AI
```

The optional AI test uses the configured provider and may incur usage charges. Live tests disable screenshots/traces. Source citations are displayed from backend evidence; unavailable/insufficient evidence stays visible. The application does not certify the legal applicability of an answer.

## Implementation

Reusable feature components live in `src/components/platform/`; typed API calls are in `src/lib/platform.ts`. `src/app/api/` proxies browser requests to FastAPI with bounded bodies and no caching. `src/app/platform.css` supplies the responsive design. The existing tester, inspector and ingestion components remain in their original modules.

Password recovery currently requires a trusted operator to verify the owner and issue a one-use link with the backend CLI. Email/SMS delivery, payments, external identity/e-signature services and malware scanning are not configured. Signatures record application consent, identity, timestamp and the exact terms digest. Messaging uses polling.

## Team and workflow

COMSATS University Islamabad, Lahore Campus; BSc Software Engineering, 2023–2027.

- Mian Haroon Zahid — [MharoonZ](https://github.com/MharoonZ), branch `haroon`
- Abdullah Zahid — [MAbdullahZahid](https://github.com/MAbdullahZahid), branch `abdullah`
- Shimza Sajid — [ShimzaSajid](https://github.com/ShimzaSajid), branch `shimza`

Supervisor: Muhammad Shahid. Push to the working branch and open a pull request into main; do not push directly to main.
