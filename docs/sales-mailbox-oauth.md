# Sales CRM mailboxes

The Sales CRM uses the main ShivAi API under `/api/v1/sales`. The business owner connects Gmail or Outlook in **Integrations**; provider tokens remain in the platform OAuth vault. Staff join their tenant workspace when they first open Sales CRM. Create staff under **Staff** in callshivai.com and assign a branch there; sales administrators can set their CRM role after they join.

## Staging configuration

Use main backend branch `SalesCrmAthar` and configure the API deployment:

```dotenv
SALES_MAIL_OAUTH_BASE_URL=https://staging.nodejs.callshivai.com
SALES_CRM_FRONTEND_URL=https://shivai-sales.vercel.app
GOOGLE_CLIENT_ID=<existing Google OAuth client ID>
GOOGLE_CLIENT_SECRET=<existing Google OAuth client secret>
ENCRYPTION_KEY=<existing shared OAuth vault key>
AGENT_RUNTIME_URL=<configured runtime URL>
AGENT_RUNTIME_SERVICE_TOKEN=<runtime service token>
```

Preserve the existing vault encryption key: replacing it makes existing credentials unreadable. Configure secrets only in the deployment secret store. Set `VITE_SHIVAI_API_URL=https://staging.nodejs.callshivai.com/api/v1` in the Vercel frontend project. Include `https://shivai-sales.vercel.app` in API Gateway CORS and deploy both the API and `salesScheduler` Lambda.

Before deploying, select the intended staging database and run the backend `node scripts/sync-sales-mail-indexes.cjs` to review the plan, then `node scripts/sync-sales-mail-indexes.cjs --apply` against that database. Index creation is a database change and must use the actual staging credentials; the local test database is not necessarily staging.

## Google OAuth

Enable Gmail API for the existing Google Cloud OAuth project and register this redirect URI on the client used by the backend:

```text
https://staging.nodejs.callshivai.com/api/v1/sales/mailboxes/oauth/callback/google
```

Grant `openid`, `email`, `https://www.googleapis.com/auth/gmail.readonly`, and `https://www.googleapis.com/auth/gmail.send`. Add the consenting mailbox to the app's test users while the OAuth consent screen is in testing. Production use of Gmail scopes may require Google verification. Register the localhost callback separately if testing against a local API.

## Outlook OAuth

Register an Entra web application for the supported work/personal account types and grant delegated `User.Read`, `Mail.Read`, and `Mail.Send`. Register:

```text
https://staging.nodejs.callshivai.com/api/v1/sales/mailboxes/oauth/callback/outlook
```

Set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` and `MICROSOFT_TENANT_ID` on the backend; `common` allows supported work and personal accounts. The backend repository contains `scripts/New-SalesMailMicrosoftApp.ps1` and a non-secret registration manifest. Tenant consent is performed in the browser. Shared/delegated Outlook mailboxes need a separate selection and permission flow.

## Verification

`npm run check:staging` checks public health, unauthenticated Sales and OAuth routes and browser CORS. `npm run test:staging-check` tests that checker. In the backend, run `npm run build`, `node scripts/test-sales-mailboxes.cjs`, `node scripts/test-sales-mail-setup.cjs` and `node scripts/test-sales-delivery.cjs`.

A real end-to-end check requires the account owner to connect and consent to Gmail, send a test enquiry, sync it into the inbox, process it, and explicitly approve any outgoing quotation or reply. Provider timeouts can leave delivery uncertain; the system prevents automatic retries and requires checking the mailbox Sent folder. A reconciliation workflow is still needed before retrying an uncertain delivery.
