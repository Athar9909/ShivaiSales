# ShivAi Sales Automation CRM

The web app for ShivAi's Sales Automation CRM: enquiries (RFQs) from email, catalogue matching, quotations with approval, PDF, stock holds, and a team of AI employees.

It has no backend of its own. Everything runs on the main ShivAi API (`shivAi-com-backend`, module `src/modules/sales`, routes under `/api/v1/sales`), with the same accounts and tenants as callshivai.com.

## How it fits together

| Piece | Where |
| --- | --- |
| Sign-in and sign-up | ShivAi `/auth/login` and `/auth/register` |
| Sales data (RFQs, quotes, catalogue, holds, inbox, employees) | `sales_*` MongoDB collections in the main API |
| Mailboxes | Gmail and Outlook OAuth in the main API (`/sales/mailboxes`); see [docs/sales-mailbox-oauth.md](docs/sales-mailbox-oauth.md) |
| Inbox sync, scheduled replies, follow-up drafts | `salesScheduler` Lambda in the main API, every 5 minutes |
| AI employees | Registered with agent-runtime (`Shivai-voice-calling-platform/agent-runtime`) under the tenant |
| Ava (voice employee) | A ShivAi voice agent created in the tenant's account on first sign-in |

The first time an account owner opens the app (`POST /sales/session`), the main API creates the workspace, the six AI employees and Ava's voice agent. Staff of that owner join the same workspace. Sub-tenants get their own.

## Local development

Requires Node.js 18+ and a running main API.

```powershell
npm install
$env:VITE_SHIVAI_API_URL = "http://localhost:8080/api/v1"   # or the staging API
npm run dev                                                 # http://127.0.0.1:5178
```

The main API must allow this origin in CORS. Port 5178 is the one configured for local development.

## Build and deploy

```powershell
npm run build
```

Set `VITE_SHIVAI_API_URL` (and `VITE_SHIVAI_SALES_APP_ID` once the app exists in the ShivAi app catalogue) in the Vercel project. `vercel.json` only builds the static app; API calls go straight to the main API.

## Checks

- `npm run build`: type check and production build.
- `npm run check:staging`: mailbox setup check against staging.
- `npm run test:staging-check`: tests for that check.
