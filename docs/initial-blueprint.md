# ShivAi Sales Automation

> Historical initial blueprint. The 5 December 2026 decision is to implement automation within the main Shivai backend and main API, using tenant-owned collections. The local voice/workforce runtime has now been inspected. See the [current backend integration review](main-backend-sales-automation-review.md), which supersedes the separate sales-backend/default PostgreSQL proposals and records the main Node.js API source review still pending.

A sales automation platform combining Sellbird's workflow patterns with ShivAi agents and a Libero RFQ-to-quotation module.

Status: initial project blueprint, with the supplied ShivAi React/TypeScript frontend and API clients reviewed. No sales application, live integration, or model provider has been configured yet. Backend/runtime contracts are the next dependency.

## Intended workflow

1. Receive an enquiry from an authorised Microsoft 365 or Google Workspace mailbox.
2. Classify and deduplicate the message, create an RFQ, and assign an owner.
3. Extract requirements and reference images from email and attachments, preserving source references and flagging uncertainty.
4. Search the catalogue by text, attributes and images; explain candidates and specification differences.
5. Call deterministic pricing and availability services to prepare a versioned draft quotation.
6. Let the salesperson review each line; route approval according to configured rules.
7. Generate the reviewed PDF and send only on an authorised user's explicit action with recorded approval for that version.
8. Record the send, manage stock holds, and capture outcomes and ROI events.

The stock and management assistants use governed tools over the same underlying records and services.

## What we reuse

| Source | Useful foundation | Required adaptation |
| --- | --- | --- |
| Sellbird orchestration | State-driven steps, retries, budgets, human handoff | Durable plans and queued jobs per RFQ; parallel work per line |
| Sellbird mailbox integrations | Gmail/Microsoft adapters, threading and message tracking | Up to three authorised shared sales inboxes; RFQ classification and cross-inbox deduplication |
| Sellbird Outbox | Draft review, approval gates and send tracking | Version-specific quotation approval, role checks and explicit Send; no autonomous customer sending |
| Sellbird dashboard | Review queues, status, activity and configuration patterns | RFQ workspace, original documents, source links, image comparisons and quotation editor |
| Sellbird agent boundaries | Restricted tools, cost tracking and model-provider abstraction | ShivAi platform agents and permissions, subject to inspecting the actual implementation |
| ShivAi frontend | React/TypeScript dashboard, auth/tenant/role clients, agent management and document library | Reuse selected components; verify backend contracts and distinguish API clients from local/mock features |
| Libero scope | Client requirements, stock rules and acceptance targets | Client-specific module and configuration within the reusable platform |

Reuse initially means adapting concepts and inspecting candidate components. No credentials, mailbox tokens, customer records or database from the existing Sellbird workspace belong in this new project by default. Retain attribution and notices for any source code later reused.

## Proposed agents and services

The document's reference architecture groups work into an Intake Agent, Quote Agent, Stock Assistant and Analytics Assistant, coordinated by one orchestrator. Extraction and matching can be separate internal steps where useful; this is not a commitment to an additional agent framework.

Agents share one RFQ record rather than messaging each other. The orchestrator selects the next step, enforces budgets and permissions, and routes unresolved work to a named person.

All business calculations come from deterministic services: pricing, VAT and rounding; stock availability; multi-level BOM allocation; stock holds; and analytics metrics. Models interpret requests, rank candidates, draft descriptions and explain tool results.

## Implementation boundaries

- Focus integration is read-only in Phase 1, behind real, CSV/Excel and simulated adapters with the same contract.
- API routes in the assessment are documentation-derived, not validated against the client's tenant. No endpoint or response schema is to be invented.
- Customer messages require recorded server-side approval and an explicit authorised Send action.
- Roles: administrator, management, sales manager and sales executive. Authorisation applies at the API and tool boundaries.
- Extraction includes English/Arabic documents, OCR, spreadsheets, Word documents and image-only requirements.
- Quote, stock assistant and analytics use one availability engine and reservation ledger.
- Transactional stock allocation must prevent simultaneous quotes from promising the same units.
- Quotation versions, source references, model/tool runs, approvals and business events must be auditable.
- UAE hosting and inference/data-retention arrangements require confirmation before selecting providers.

The scope recommends PostgreSQL for transactional records, object storage for files, a text/image search index and queued workers. These remain architecture candidates until the ShivAi backend and agent runtime are inspected. Sellbird's local storage and dashboard token are not sufficient by themselves for the multi-user deployment in the brief.

## Scope and next steps

Phase 1 baseline is intake through approved quotation delivery, plus finished-stock availability net of holds. Full BOM stock intelligence, stock chat and management analytics are a distinct requested workstream whose delivery scope must be confirmed. Design their interfaces and history capture early.

The first useful implementation slice is a simulated RFQ: mock email and attachment -> extracted lines with sources -> catalogue candidates -> deterministic quote -> review and approval. A simulated Focus adapter keeps development independent of client credentials.

Frontend source identified: `C:/Users/admin/Desktop/ShivAI/shivai-calling-frontend`. See the [frontend/API integration review](docs/shivai-frontend-review.md) for reusable components, mock boundaries and backend contracts still needed. The [source review and open decisions](docs/source-review.md) tracks the client requirements.
