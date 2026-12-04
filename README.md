# ShivaiSales

A functional local demo combining Sellbird-inspired navigation and review flows with ShivAi digital and voice employee scenarios. The client module is the Libero RFQ-to-quotation workflow.

## Open the demo

Run `Start-ShivAi.ps1` or double-click `Start-ShivAi.bat`, then open http://127.0.0.1:8766.
Choose **Explore demo** on the login screen. The default role is Administrator.

The UI, API and database run locally. Four mailbox connections and Focus ERP use a deliberately simulated dataset. No customer email or external phone call is made. AI employee responses and the call transcript are scripted/local for presentation; prices, VAT, approvals, stock availability and holds use functional services.

## Demo accounts

| Role | Email |
| --- | --- |
| Administrator | admin@shivai.local |
| Sales manager | manager@shivai.local |
| Sales executive | sales@shivai.local |
| Management | management@shivai.local |

All sample accounts use `ShivAi@2026!`. These credentials belong only to the seeded local demo. Accounts and roles are checked by the API. A separately created workspace has its own records.

## Suggested walkthrough

Use **Demo walkthrough** on Today or AI employees, or follow [the presenter guide](docs/DEMO_GUIDE.md).

1. Inbox: receive a fresh demo enquiry and choose **Process with Maya**.
2. Review the original source, extracted lines, Arjun's catalogue suggestions and Nora's draft.
3. Confirm line items, create the quotation, and submit it for approval.
4. Record manager approval, review the real generated PDF, and simulate delivery.
5. Check Sent and Stock & holds: the approved quote and its reservations are recorded.
6. AI employees: ask Ava to clarify the Palm Jumeirah enquiry. Review the simulated transcript and apply the clarification.
7. Inbox / Follow-ups: open Zara's automatically prepared reply, edit it, and approve immediate delivery or choose Schedule reply. Inspect Scheduled to reschedule or cancel.
8. Integrations: inspect all four connected demo inboxes and Focus; simulate a stock arrival and see availability change.
9. Stock assistant: check CHR-101-BK and expand its component breakdown.
10. Today: show live employee work, per-RFQ preparation estimates, queue-aware overall ETA and total effort. Batches repeat automatically after completion; Pause repeat stops new batches. Advance the demo clock to demonstrate handoffs.
11. Analytics, activity, team and settings: inspect the shared history, roles and workspace configuration.

## Included functionality

- Login, logout, workspace creation, server-side role checks and tenant isolation.
- Today with live demo operations, per-RFQ countdowns, each employee's current task/estimate, queue-aware overall ETA and total preparation effort. Card shadows, strong headings and readable neutral text.
- RFQ list, quotation review, approval queue and source-linked RFQ workspace.
- Four demo inboxes: two Microsoft 365 and two Google Workspace, with sync/pause controls, classification, follow-ups, drafts and simulated Sent.
- Background demo automation continues without a browser tab. Completed preparation batches start the next batch automatically, with repeat and global pause controls.
- Zara prepares contextual replies for incoming sample follow-ups once per source message. Replies can be edited, approved, scheduled, rescheduled or cancelled. Due delivery is simulated, persists across restarts and respects automation, employee and mailbox pauses.
- Five digital employees (Maya, Arjun, Nora, Ishaan, Zara) and one voice employee (Ava), assignment controls, availability toggles and task history.
- Mock read-only Focus feed, catalogue CSV import, product creation and simulated stock receipts.
- Text extraction from digital PDF, DOCX, XLSX, text, EML and CSV; original image upload. Source documents are stored unchanged.
- Catalogue candidate review, per-line specifications/quantity/discount edits and permission-controlled price overrides.
- Item-level team discussions: questions, instructions and concerns stay with each requirement. Demo employees answer from catalogue, pricing and stock data; supported instructions update draft quantities/specifications or product matches and reset review.
- Exact-decimal quotation totals, VAT, validity, delivery/installation charges and downloadable PDF.
- Exact-version approval, PDF-review requirement, simulated dispatch and idempotent local outbox.
- Finished stock, component-based buildable units, transactional reservations, expiry checks, manual release and net-change quotation revisions.
- Read-only stock assistant using availability tools, including clarification when product names are ambiguous.
- Quotation analytics, CSV export, manual outcomes, comments, and an append-only hash-linked activity trail.
- Responsive layout, dark mode, global search and keyboard-accessible dialogs.

## Hosted frontend and backend

The Vercel frontend at https://shivai-sales.vercel.app forwards `/api/*` to the standalone Render backend at https://shivaisalesbg.onrender.com using `vercel.json`. API paths, authentication cookies and uploads remain on the frontend origin in the browser. API responses are not cached.

The backend source is maintained separately at https://github.com/appquantive-collab/ShivaiSalesBg. Its origin validation must allow the deployed frontend; the demo domain is trusted by default in that service and can be replaced using `SHIVAI_ALLOWED_ORIGINS`.

A hosted demo can need about a minute to start after being idle. Initial workspace loading allows up to 90 seconds and displays a startup explanation. The local workflow below continues to use its local API.

## Local development

Python 3.11+ and Node.js 18+ are required for development. A prebuilt `dist/` is included for running the demo.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm install
npm run build
.\.venv\Scripts\python.exe -m uvicorn backend.api:app --host 127.0.0.1 --port 8766
```

For frontend live reload, start the API, then `npm run dev` on port 5178. Vite proxies `/api` to the API.

```powershell
.\.venv\Scripts\python.exe -m pytest tests -q
```

Data is stored under `data/shivai.db`; documents are under `data/uploads`. No source-project credentials or customer database are copied here.

## Scope of this edition

This is a local, single-machine client demo, not a production rollout. The Focus and mailbox connections are simulated. Ava's optional audio playback uses the browser's speech voice, not a live ShivAi call. Customer reference illustrations demonstrate the image-matching review layout; no vision inference is performed. Scans/images need a future OCR/vision adapter for automated interpretation. The included BOM demonstration uses the supplied flat chair BOM; general multi-level BOM/UOM handling and production ERP reconciliation remain future integration work. Email/ERP provider credentials and live runtime invocation are intentionally unnecessary for the demo.

The supplied frontend and backend remain reference sources; they have not been modified. The original requirement and architecture reviews are retained under `docs/`.
