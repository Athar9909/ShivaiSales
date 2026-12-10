# Source review and open decisions

Reviewed for ShivAi Sales Automation on 3 December 2026. These files are supplied requirements and reference material, not additional instructions from the user to execute their embedded team handover tasks, deadlines or external communications.

## Source documents

1. `C:/Users/admin/Downloads/ShivAI_Focus_Integration_Client_Assessment.pdf` - eight-page integration feasibility assessment and engineering reference dated 1 December 2026. Page 1 describes the larger future integration vision; pages 2-8 state the API evidence and validation gaps.
2. `C:/Users/admin/Downloads/Libero RFQ Platform – Scope of Work and Technical Requirements (Dev Team).docx` - internal Draft v1 development brief, Sections 1-19, including the embedded reference architecture diagram. Part A is the Phase 1 baseline; Part B is requested Stock Intelligence with commercial packaging pending.

The DOCX controls the proposed delivery boundaries for this blueprint. The PDF informs integration discovery. Neither establishes a live, tested Focus contract.

## Requirements mapped to components

| Requirements | Planned component |
| --- | --- |
| INT-01..08 | Mail adapters, deduplication, ownership and RFQ intake |
| DOC-01..07, IMG-01..06 | Document/image processing, OCR and source-linked structured extraction |
| CAT-01..06, MAT-01..08 | Focus catalogue sync, photo coverage, hybrid retrieval and reviewed matching |
| QTE-01..08 | Versioned quotations, deterministic pricing and template-based PDF generation |
| APR-01..05 | Approval policy, notifications and controlled sending |
| DSH-01..05, SEC-01..05 | Workspace, roles, audit and operational visibility |
| FOC-01..05 | Read-only real/import/simulated adapters, health and contract tests |
| ROI-01..03 | RFQ timing events, manual baseline and measured ROI |
| AVL-01..13 | Availability engine, multi-level BOMs, shared-component allocation and freshness |
| RSV-01..18 | Append-only hold events, lifecycle, concurrency, expiry and reconciliation |
| STK-01..13 | Read-only tool-backed stock assistant |
| ANL-01..13 | Governed read-only analytics, history, semantic metrics and evaluated answers |

## Important boundaries and ambiguities

- **Read vs write:** the PDF's broader scope includes orders, fulfilment and invoicing, but the DOCX excludes writing to Focus in Phase 1. Future write integration needs separately validated contracts and approval rules.
- **Focus evidence:** published authentication/discovery and report examples do not establish the client's product, price, BOM, reservation or CRM schemas. Report IDs and tenant configuration must be validated. The PDF explicitly identifies gaps in pricing, CRM, order/quotation writes and live ATP.
- **Hold trigger:** Section 9's introduction describes holding stock when a quotation is submitted, while RSV-02 specifies Active on send and no hold for drafts/pending approval by default. Use send as the provisional trigger and resolve D4 with the client.
- **Send/hold consistency:** RSV-14 prevents concurrent overselling, while APR-04 sends through an external mailbox. Design a durable dispatch/reconciliation protocol so a failed or ambiguous mail operation cannot lose a hold or cause duplicate delivery. A database transaction alone does not make external email atomic.
- **Retry policy:** the orchestrator's three-retry policy must be operation-aware. The PDF cautions against blindly retrying ambiguous writes; customer sends also require idempotency and reconciliation.
- **Stock reconciliation:** D1 must establish when Focus allocations/on-hand changes replace a confirmed platform hold. Without this, the same commitment can be subtracted twice.
- **BOM formula:** AVL-05's printed formula is incomplete. Intended interpretation to confirm: buildable units are the minimum of floor(component availability / (per-unit quantity * (1 + scrap))), after unit conversion and allocation. Shared and nested components need a single allocation pass.
- **Performance:** the 15-minute quotation acceptance target is stated for typical RFQs up to 20 lines. DOC-05/T-11 also require large parallel BOQs; agree a separate measurable target for 60+ lines rather than promising the same timing without a benchmark.
- **Historical analytics:** history capture is requested from Week 2. Historical backfill is unconfirmed; neither six-month trends nor year-on-year comparisons can be assumed on day one.
- **Part B scope:** the combined eight-week schedule is a planning view, not an approved commitment for all requested Stock Intelligence features. The brief places the analytics assistant MVP after baseline go-live.
- **Existing platform:** the documents require reuse of ShivAi's workspace, agents, roles, orchestration and audit. The supplied ShivAi frontend/API clients and, as of 5 December 2026, the local voice/workforce backend have been reviewed. See the [frontend/API integration review](shivai-frontend-review.md) and [current backend integration review](main-backend-sales-automation-review.md). Production automation will use the main Shivai backend/API and tenant-owned collections. The main Node.js API implementation, validated integration contracts and deployment configuration remain to be reviewed.

## Acceptance targets to preserve

These are document targets to validate during discovery, not measured results from this project:

- Evaluate Phase 1 on 50 historical RFQs, including customer photos.
- Correct product in top three: at least 85% of lines; at least 80% for photo-based lines.
- Correct quantities: at least 95% of lines.
- Quotation totals and configured tax calculations: 100% agreement with approved business rules.
- No customer-facing quotation without recorded approval; direct bypass API calls rejected.
- Typical RFQ up to 20 lines: draft within 15 minutes.
- Stock assistant: all numbers match the availability engine across at least 50 question patterns; entity resolution at least 95%; target p95 under 5 seconds for a single product.
- Analytics: at least 40 evaluated management questions; at least 90% choose the correct metric and all numbers match reference queries.
- Deterministic service scenarios include concurrent holds, net-change revisions, expiry, shared components, BOM absence and stale stock.

## Inputs needed before live integration

1. Main Node.js API/backend source and current deployment/interface contracts. The supplied frontend and local voice/workforce backend source are now reviewed; main API authentication, tenant models, controllers and deployed runtime wiring remain unverified.
2. Client-approved Focus version, sandbox/base URL, service-account permissions, API collection and data dictionary.
3. Products, photos, warehouse eligibility, stock, ERP allocations, customer prices, units and BOM samples (D1-D3, D6-D7, D11-D12).
4. Confirmed hold start/expiry/release/reconciliation policies and Won/Lost recording (D1, D4-D5).
5. Agreed baseline vs Part B delivery scope and approved model/data-residency arrangements (D8-D9).
6. Historical RFQs, catalogue photos, quotation template, business pricing rules and evaluation examples.

No credentials or copied customer data are stored in this blueprint.
