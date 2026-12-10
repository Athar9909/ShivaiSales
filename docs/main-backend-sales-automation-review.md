# Shivai sales automation in the main backend

Review date: 5 December 2026. Architecture decision: one Shivai backend and main API, with tenant-owned sales automation collections.

**Review status: implementation proposal supported by a static review of the local voice/workforce backend, main frontend API clients, and sales demo. The main Node.js API implementation has not yet been located. Its authentication middleware, tenant models, controllers, database configuration, and deployed behavior remain unverified. This document is not a completed audit of that missing repository.**

## 1. Decision and scope

Build sales automation as a module inside the main Shivai backend. The automation frontend uses the same Shivai API base, login/session, tenant identity, roles, agent configuration, documents, and integration accounts wherever those existing contracts support the workflow. Add the missing sales routes and business services to that backend.

Store automation settings and business records under the owning tenant. Do not introduce a second sales identity system, a second authoritative customer database, or a separately exposed sales backend. The current Python/SQLite demo remains a reference implementation until the main backend module replaces it.

Reuse the existing workforce coordinator and AI runtime as internal platform components after repairing the integration gaps in Section 4. Background execution belongs to the main platform's worker infrastructure. A worker role can run the same platform code independently of HTTP request lifetimes; it does not require a new sales API or a separately owned sales database.

The proposed MongoDB design follows the inspected runtime's actual storage technology. The main API's database connection and schema conventions must be checked before implementing models. The earlier blueprint's PostgreSQL suggestion is superseded as a default recommendation; there is no evidence that a new database engine is necessary.

Phase 1 covers intake, extraction, catalogue matching, deterministic prices and finished-stock availability, human review, exact-version approval, PDF generation, and controlled delivery. Full multi-level BOM intelligence and management analytics remain separately scoped extensions. Focus stays read-only in Phase 1.

## 2. What was reviewed

| Source | Local source / revision | What this establishes |
| --- | --- | --- |
| Voice and workforce backend | `C:/Users/admin/Desktop/ShivAI/Shivai-voice-calling-platform`, commit `127740ab05b89f6359febed68c06a0e732c7f413` | Actual coordinator, tasks, employee registry, event replay, execution pipeline, Mongo stores, workflow engines, and Gmail delivery code. |
| Main Shivai frontend | `C:/Users/admin/Desktop/ShivAI/shivai-calling-frontend`, commit `c27d5173eb86b0f6d12496e42618fa2fb86c3d96` | Main API request shapes and intended auth, staff/sub-tenant, role, document, app, and agent contracts. These clients do not prove server enforcement. |
| Current sales demo | `C:/Users/admin/shivai`, especially `backend/`, `src/api.ts`, and `docs/` | Working local business flow, current demo endpoints, quotation/hold rules, simulated employees and mailboxes, and migration scope. |
| Earlier requirement reviews | [Source review](source-review.md), [initial blueprint](initial-blueprint.md), [frontend review](shivai-frontend-review.md) | Client scope, acceptance targets, and unresolved Focus/hold rules. Original PDF/DOCX interpretations were reused from these reviews. |
| Main Node.js API | Service identified by frontend configuration and backend documentation as the API behind `nodejs.callshivai.com` | Implementation unavailable during this review. Existing route claims below remain client evidence unless independently present in the inspected backend. |

This was a read-only source review of the reference repositories. No production APIs, databases, credentials, mailboxes, phone calls, or model providers were exercised. Runtime defects below are static findings, not reproduced failures in a running environment.

## 3. Target arrangement

```mermaid
flowchart TD
    UI[Sales automation frontend] --> API[Main Shivai API]
    API --> AUTH[Existing identity, tenant scope and permissions]
    AUTH --> SALES[Sales module controllers and services]
    SALES --> DATA[(Main platform database: tenant-owned sales records)]
    SALES --> FILES[Existing document and object storage services]
    SALES --> JOB[Existing workforce coordinator and task services]
    JOB --> RUN[Existing AI runtime with real sales capability handlers]
    RUN --> SALES
    SALES --> MAIL[Shared mailbox integration adapters]
    SALES --> ERP[Read-only Focus adapter]
    SALES --> OUTBOX[Durable approved dispatch outbox]
    OUTBOX --> MAIL
```

All browser requests go through the main API. Within one backend process, controllers, capabilities, and workers call the same business services directly rather than making HTTP calls back to themselves. If existing platform components run in another process, use the platform's authenticated internal transport and carry the same validated tenant scope.

The main API owns permissions and business writes. The coordinator assigns work. The runtime interprets documents and requests governed tools. Neither an LLM prompt nor an employee display name grants permission to approve a quotation or send customer mail.

## 4. Findings in the existing workforce backend

The inspected code contains useful foundations, but its current wiring does not establish a reliable autonomous RFQ pipeline.

| ID | Confirmed source finding | Required change before sales automation |
| --- | --- | --- |
| R1 | `kernel/src/index.ts` composes employee/task/event/workflow routes, coordinator, and runtime in one Express host. The inspected bootstrap does not install authentication middleware before these routes. Several handlers accept `orgId`, `tenantId`, `actor`, or `approvedBy` from the caller. | Mount relevant functions behind the main API's verified authentication and authorization. Resolve actors and tenant access on the server. Do not expose these internal routes directly to the sales browser. This is a finding about this host, not proof that the uninspected main API has the same issue. |
| R2 | `TaskService.assignTask` persists the execution contract ID on the task but publishes an assignment payload without `executionId`. `TaskAssignedHandler` returns immediately if that payload field is absent. | Publish a versioned assignment event with the required IDs, or have the handler load the scoped task and obtain the contract ID from it. Add a test from actual assignment through runtime start. |
| R3 | The handler creates a new `runtime_executions` document, then passes the assignment's execution contract ID into `ExecutionPipeline.run`. The pipeline uses that parameter as the `_id` of runtime execution records. | Separate `executionContractId`, `runtimeExecutionId`, and `attemptId`. Update runtime state and journal records using the actual runtime execution ID, and load the contract through its own ID/task reference. |
| R4 | The runtime pipeline finalizes runtime records. Its task-assigned handler publishes `ExecutionCompleted` after any normally returned pipeline result, without checking `result.success` or escalation. There is no call there to task start/complete/fail. The injected process-manager contract exposes only create/assign. | Wire runtime outcomes into task lifecycle transitions. Publish completion only for validated success. Distinguish escalation, retryable failure, permanent failure, cancellation, and success. Make these transitions idempotent. |
| R5 | The coordinator's task-completed handler updates assignment status only. The workflow engine exposes `advance`, but this inspected event composition does not connect task completion to it. `advance` itself marks the current workflow step complete without verifying its task succeeded. | Add a scoped outcome handler that validates the corresponding task and advances exactly once. A direct advance request must not bypass task success or human review. |
| R6 | `EventReplayAdapter.replay` stores the batch's last event offset before the worker executes handlers. `EventWorker` swallows handler exceptions; its interval can start another tick while a previous one is still running. | Acknowledge successfully handled events, persist failures for retry, prevent overlapping consumption, and use leases/claims for multiple worker instances. A crash must not skip unfinished work. |
| R7 | The autonomous runtime's `capabilityGatewayAdapter.ts` returns an echo marked `_stub: true`. Its business validator always passes. The default execution contract has no required output fields and uses `validator_pass`. | Implement real sales capabilities and server validators. A structured LLM answer alone must not satisfy extraction, matching, pricing, review, or dispatch completion. |
| R8 | The coordinator's execution planner delegates one goal to one workflow run. Its selected workforce workflow engine follows `next[0]` only. Other planner/business-workflow packages exist but are not proof that this path supports parallel BOQ processing. | Start with a sequential, explicit sales workflow. Implement bounded line/page child tasks and a completion barrier before enabling parallel preparation. Do not claim existing parallel orchestration is production ready. |
| R9 | Runtime scope uses `orgId` as an ObjectId, other workflow stores use string `tenantId`, and voice/main-facing agent records use `tenant_id`. The autonomous runtime reads `employees`; older voice/workflow code reads `agents`. | Add an explicit tenant/org and agent/employee mapping. Validate ownership at every boundary. Confirm which employee aggregate is authoritative in the main backend before changing or migrating either model. |
| R10 | Multiple implementations store differently shaped documents in `workflow_runs`: workforce runs use `orgId/currentStep`; conversational runs use `tenantId/currentStepId/pendingApproval`. | Identify the deployed owner. Use an explicit engine discriminator with enforced schemas and scoped indexes, or separate internal run collections within the same database. Do not point sales at an arbitrary implementation merely because collection names match. |
| R11 | The older Gmail service loads `integrations` by tenant/provider; newer workflow code resolves `services`, `integrationconfigs`, and `oauthcredentials`. | Confirm the main backend's canonical integration store and reuse its credential service. A provider-only tenant lookup cannot select among multiple connected Gmail mailboxes. Add explicit mailbox/account identity. |
| R12 | AI profiles have an empty `requireApprovalFor` list. The conversational workflow approve route accepts an `approvedBy` body value. Neither demonstrates exact-quotation-version financial approval. | Add dedicated sales approval records and server checks tied to immutable content. Enforce the same policy at the business-service and capability boundaries. |

Source references with line anchors are listed in Section 15. These changes are required integration work; the presence of package names and architecture documents does not establish that they are already deployed or complete.

## 5. Tenant collections and ownership

### Meaning of a collection under a tenant

Use separate sales collections in the main platform database, with an immutable owning `tenant_id` on every document. This is logical ownership under the tenant. Avoid embedding all RFQs, messages, quotations, task history, and attachments in one growing tenant document.

The proposed module anchor is `sales_automations`, with one configuration record per tenant and automation key, for example `libero-rfq`. Its proposed fields are:

```json
{
  "tenant_id": "<resolved by the main backend>",
  "automation_key": "libero-rfq",
  "schema_version": 1,
  "enabled": true,
  "execution_mode": "simulation",
  "employee_bindings": {
    "intake": "<existing platform identity>",
    "matching": "<existing platform identity>",
    "quotation": "<existing platform identity>",
    "stock": "<existing platform identity>",
    "followup": "<existing platform identity>"
  },
  "mailbox_connection_ids": [],
  "focus_connection_id": null,
  "workflow_key": "sales.rfq.prepare",
  "policy_version": 1
}
```

This is a proposed schema, not a current API payload. It stores references to platform employees, connections, and approved policies. Secrets stay in the platform credential service. Live mode is enabled only when the relevant integrations and checks pass.

### Proposed business records

| Collection | Purpose and key fields | Index / invariant |
| --- | --- | --- |
| `sales_automations` | Tenant configuration, feature enablement, employee bindings, policy/version and connection references | Unique `(tenant_id, automation_key)`. |
| `sales_rfqs` | Customer/contact reference, source/thread, owner, status, current revision and latest quote reference | Unique `(tenant_id, rfq_number)`; indexes beginning with tenant for owner/status/date lists. |
| `sales_rfq_lines` | Requirement, normalized quantity/UOM/specifications, source references, candidate choices, review state, line revision | Unique `(tenant_id, rfq_id, line_key)`; foreign references must resolve in the same tenant. |
| `sales_source_links` | Links to existing platform document IDs and message attachments; content hash, OCR/extraction version, page/cell/region references | Index `(tenant_id, rfq_id)`; deduplicate processing by source identity and version without losing multiple source occurrences. |
| `sales_messages` | Mailbox connection, provider message/thread IDs, direction, RFQ link, draft revision and approval reference | Unique `(tenant_id, mailbox_connection_id, provider_message_id)` for ingested messages. Cross-inbox RFQ correlation is a separate rule. |
| `sales_quotes` | Immutable versioned line/pricing/tax/availability snapshot, PDF artifact/hash, validity, content digest and status | Unique `(tenant_id, rfq_id, version)`; atomic version allocation. |
| `sales_approvals` | Quote/draft revision, digest, policy version, decision, verified actor and timestamp | Index `(tenant_id, quote_id, version, digest)`; immutable decisions. |
| `sales_stock_balances` | Cached ERP stock by item, warehouse and snapshot; ERP allocation, platform reserved quantities and freshness | Unique `(tenant_id, item_id, warehouse_id)` or the validated ERP equivalent; version used for guarded allocation. |
| `sales_holds` | Current hold state, RFQ/quote/dispatch references, warehouse/item/component quantities, expiry and reconciliation references | Scoped active-hold indexes. Update with balance guards in the same transaction. |
| `sales_hold_events` | Append-only transitions: pending dispatch, activation, expiry, release, confirmation and reconciliation | Unique scoped operation/event ID; never use TTL deletion as the release mechanism. |
| `sales_dispatches` | Recipient/mailbox, approved immutable payload, PDF digest, idempotency key, delivery state, attempts and provider IDs | Unique `(tenant_id, idempotency_key)`; one dispatch intent for the same approved delivery action. |
| `sales_line_discussions` | Item questions, concerns and instructions, author, assigned employee, request ID, proposed/applied change and source revision | Unique `(tenant_id, line_id, request_id)`; accepted edits invalidate dependent review/quote state. |
| Existing task/event/journal stores | Execution state, assignments, structured tool outcomes, cost and correlation | Reuse after R1-R10; no second sales-specific task runner. Add a tenant-scoped RFQ progress projection only if needed. |
| Existing audit service, or `sales_audit_events` if insufficient | Business actor, employee/task, before/after revisions, decisions and dispatch/hold references | Durable append-only access policy; no credential payloads or raw hidden model reasoning. |

Reuse existing customer/contact and catalogue records if the main API provides suitable tenant-owned models. Otherwise add `sales_customer_links`, `sales_catalogue_items`, and, when in scope, BOM/history snapshots keyed to validated ERP identifiers. A customer link points to the authoritative platform contact; it is not a new login or tenant.

These are logical entity boundaries, not a requirement to create every collection on day one. Start with the vertical slice's collections and reuse verified platform equivalents. If one physical collection is a strict requirement, use typed sales records with a schema discriminator and type-specific partial unique indexes; the same consistency and authorization rules still apply. Confirm that constraint before implementation rather than conflating it with tenant ownership.

### Scope rules

- Resolve the effective tenant through the existing server-side identity/membership logic. Staff acting-context parameters are a request to act in a tenant, and require authorization; they are not proof of ownership.
- Keep `sub_tenant_id` separate when the main backend uses it. Apply permitted visibility on lists, details, files, events, exports, stock-holder information, and tools. A parent tenant ID alone may not grant access to every sub-tenant record.
- Use the main backend's canonical tenant ID type. Convert to legacy `orgId`/`tenantId` only in a tested adapter. Do not assume an organization ObjectId and a tenant ID identify the same security boundary.
- Every repository read, update, aggregation, lookup, job resume, and object-download authorization must include validated ownership. Validate customer, mailbox, document, employee, and product references in that scope.
- Workers use a scoped service principal with a capability allowlist. Record both the initiating person and executing employee. Do not copy the demo's fabricated administrator actor into production.
- A guessed record ID or a browser-supplied `tenant_id`, `actor`, `approvedBy`, or role never expands access.

## 6. Existing API reuse versus additions

All public paths proposed here are relative to the existing main API version root. Final naming follows that repository's routing conventions after review. A missing row in this review does not prove an API is absent; inventory the main repository before adding a duplicate.

| Capability | Evidence of an existing surface | Integration decision |
| --- | --- | --- |
| Login/profile/session refresh | Main frontend calls `/auth/login`, `/auth/me`, `/auth/refresh-token` | Reuse main identity; replace the demo's cookie session/signup flow in production. Server implementation still to inspect. |
| Tenant/staff/roles | Main frontend tenant, sub-tenant, staff, role clients and acting-context helpers | Reuse identity and membership. Add sales grants through the actual permission system and enforce business-role rules server-side. |
| Agent management | Main frontend `/agents`, agent configuration and creation clients; runtime has `employees` | Reuse platform identities/configuration after the agent/employee ownership mapping is verified. Agent creation is not a background RFQ-run API. |
| Documents | Main frontend `/documents` and `/agent-documents/:agentId` | Reuse storage/upload authorization. Add RFQ source linkage, OCR/extraction results and provenance. Do not make each RFQ attachment globally shared agent knowledge by default. |
| Integration accounts/OAuth | Existing main clients and actual voice backend credential consumers | Reuse verified credential storage/refresh. Extend for specific mailbox selection, ingestion cursors, subscriptions, health and approved sending. |
| Goals/tasks/executions | Actual internal runtime routes `/goals`, `/tasks`, `/jobs/:id`, `/executions/:id` | Reuse internal services after repairs. The browser calls scoped main-API sales commands, not unauthenticated runtime routes. |
| Workflow definitions and versions | Actual workforce and conversational workflow stores | Select one sales execution owner and pin its workflow version. Do not create a third competing orchestration implementation. |
| Contacts/catalogue/notifications/audit | Frontend or adjacent backend evidence varies | Inspect the main API before choosing adapters or adding missing domain storage. Call/campaign history alone is not a sales audit ledger. |

### Proposed sales routes

| Method and relative path | Responsibility / permission boundary |
| --- | --- |
| `GET /sales/bootstrap` | Small scoped user/module configuration and dashboard summary; paginate detailed resources separately. |
| `GET/PATCH /sales/automation` | View/update this tenant's configuration; administrative grants for updates. |
| `GET/POST /sales/rfqs` | List accessible RFQs or create one; verify customer/owner references. |
| `GET/PATCH /sales/rfqs/:id` | Scoped detail and permitted edits using expected revision. |
| `POST /sales/rfqs/:id/prepare` | Create or return an idempotent preparation job; `202` plus run ID/status URL. |
| `POST /sales/rfqs/:id/source-links` | Attach an already authorized document/message to this RFQ. |
| `POST/PATCH /sales/rfqs/:id/lines[/:lineId]` | Add/edit a line, with version conflict checks and review invalidation. Implement as separate concrete routes. |
| `POST /sales/rfqs/:id/lines/:lineId/review` | Record a human review against the current line revision. |
| `GET/POST /sales/rfqs/:id/lines/:lineId/discussions` | Item-specific instructions/questions/concerns; asynchronous employee response and safe application of edits. |
| `POST /sales/rfqs/:id/quotes` | Deterministic quotation snapshot from permitted current inputs. |
| `POST /sales/quotes/:id/submit` | Freeze and submit this quote/version for approval. |
| `POST /sales/quotes/:id/decisions` | Approve/reject using verified human identity, policy and exact digest. |
| `GET /sales/quotes/:id/pdf` | Authorized retrieval of the artifact for that exact version. |
| `POST /sales/quotes/:id/pdf-review` | Explicitly record review of the exact artifact digest. Download alone is not proof of review. |
| `POST /sales/quotes/:id/dispatches` | Explicit authorized send intent; recheck approval, PDF, validity, recipient/mailbox, stock and idempotency. |
| `GET /sales/dispatches/:id` | Authoritative accepted/sent/failed/uncertain delivery state. |
| `POST /sales/replies/:id/decisions` | Approve the exact follow-up body, recipient, mailbox and attachment revision. |
| `POST/PATCH/DELETE /sales/replies/:id/schedule` | Schedule/reschedule/cancel an approved reply with revision checks. |
| `GET /sales/catalogue`, `POST /sales/catalogue/imports` | Search authorized catalogue snapshots; permitted asynchronous imports. |
| `POST /sales/focus/syncs` | Queue a tenant-owned read-only sync; require integration administration. |
| `GET /sales/availability`, `GET /sales/holds` | Shared deterministic availability and permitted hold visibility. |
| `POST /sales/holds/:id/release` | Authorized release command with reason and audit event. |
| `POST /sales/assistants/stock/queries` | Tool-backed, read-only stock answer with as-of/source metadata. |
| `GET /sales/runs/:id`, `GET /sales/activity` | Tenant/RFQ-scoped progress and audit; optional authorized SSE/WebSocket updates. |
| `GET /sales/analytics`, `GET /sales/exports/rfqs` | Governed metrics and export under the same row visibility. |

Mailbox webhooks are provider callback routes in the main backend, not ordinary browser commands. Validate provider subscription signatures/tokens and map the stored subscription to its owning connection/tenant; do not trust tenant IDs in arbitrary callback payloads.

Mutating commands carry an idempotency key and, when editing existing content, an expected revision. Reuse the main API error envelope; distinguish permission failure, missing/inaccessible resource, stale revision, invalid transition, throttling, and unavailable integration. UI retries must query command status after a timeout before issuing a new side effect.

### Proposed sales permissions

Register grants such as `sales.rfq.read`, `sales.rfq.edit`, `sales.quote.create`, `sales.quote.price_override`, `sales.quote.approve`, `sales.quote.send`, `sales.reply.approve`, `sales.reply.schedule`, `sales.hold.release`, `sales.analytics.read`, `sales.export`, and `sales.integration.manage`. These names are proposals; adapt them to the actual main permission registry rather than assuming that its current CRUD grants express financial approval.

| Business role | Proposed baseline |
| --- | --- |
| Administrator | Configure tenant automation, integrations and employee assignments; commercial actions still obey explicit approval policy. |
| Sales manager | Review permitted team RFQs, exercise granted overrides, approve within policy and authorize sends; self-approval rules require an explicit policy. |
| Sales executive | Create/edit assigned RFQs, review lines, prepare/submit quotes and send an already approved version when granted; cannot grant their own approval. |
| Management | Read authorized business/analytics views and permitted exports; mutation rights require a separate grant. |
| AI worker principal | Only assigned task capabilities and scoped service operations; cannot impersonate a manager or originate a human send authorization. |

Map these business roles to the existing tenant/staff role system. Account kinds such as main tenant, sub-tenant or staff do not by themselves establish a sales approval role.

## 7. How the multi-agent architecture works

### Platform components and employee responsibilities

The sales employees are configured platform identities with limited capabilities. They cooperate through durable RFQ records, tasks, and events. They do not need unrestricted conversations with each other or separate backends.

| Component / employee | Responsibility | Allowed outputs and tools |
| --- | --- | --- |
| Coordinator | Select the next ready task, choose a qualified enabled employee, enforce concurrency/budgets and route human handoffs | Read workflow/task state; assign work; no authority to approve or dispatch quotes. |
| Maya: intake and extraction | Classify incoming enquiry, extract English/Arabic requirements, preserve source locations and uncertainty | Read assigned messages/documents; write a validated extraction proposal. No commercial commitment. |
| Arjun: catalogue matching | Rank catalogue candidates by text/specifications and, when implemented, images; explain differences | Tenant-scoped catalogue search and candidate proposals; no invented SKU or automatic human-review flag. |
| Nora: quotation preparation | Assemble the reviewed/proposed line set and request deterministic pricing, tax, availability and PDF generation | Draft quotation service; no manager approval or autonomous customer send. |
| Ishaan: stock assistant | Explain finished-stock/BOM availability, holds and freshness | Read-only availability tools; no ERP write or manual stock mutation. |
| Zara: follow-ups | Prepare contextual replies, reminders and clarification requests | Draft/revise replies; scheduling and delivery use explicit approved commands. |
| Ava: voice clarification, optional | Collect missing specifications through the existing voice platform | Read a scoped clarification task; submit structured proposed changes with transcript/source links for review. Live calling requires the existing authorized call flow. |
| Human salesperson/manager | Review matches/specifications, exercise permitted price overrides, approve and explicitly authorize send | Verified business commands according to grants and approval policy. |

Names are UI labels and are not hard-coded authorization roles. Multiple employee instances can fulfill the same capability when tenant policy permits.

### End-to-end example

1. A validated mailbox callback/poll fetches a message using that tenant's existing connection. Persist its provider identity once. Correlate an RFQ thread separately from raw-message deduplication.
2. Create/update the RFQ and durably enqueue a preparation command with its tenant, RFQ revision, workflow version, source references and correlation ID. Return promptly to the frontend.
3. The sales workflow creates an intake/extraction task. The coordinator selects Maya using capability, department and workload policies already represented in the platform code. Enforce employee availability and concurrency in a claim operation rather than relying on a workload score alone.
4. The runtime loads the employee profile and an immutable, step-specific execution contract. Maya can read the assigned documents and return schema-validated lines with provenance, confidence and missing fields.
5. Commit accepted extraction results only if the RFQ/source revision still matches. Complete the task and publish its outcome through the repaired task/event path. A failed or uncertain extraction opens a human handoff.
6. Arjun receives matching tasks referring to those durable lines. Matching tasks can run independently per line after bounded fan-out is implemented. A completion barrier waits for each required line to resolve, be flagged for review, or be explicitly omitted by a person.
7. Nora calls the shared pricing and availability services and creates a draft quote. Calculations, taxes, rounding, warehouse eligibility, and holds are deterministic server logic. A draft does not create an active stock hold under the provisional send-trigger policy.
8. The workflow persists `waiting_review`. The salesperson sees the original sources, proposed matches/differences, prices, stock timestamps, concerns, and unresolved lines. Human changes create new revisions and invalidate dependent results.
9. On submission, create/pin an immutable quote version and PDF. A manager records a decision for that exact content according to policy. The workflow can wait across restarts without keeping a request or LLM loop open.
10. A permitted person reviews the PDF and explicitly authorizes dispatch. The main service revalidates the exact approved payload and records the stock commitment plus outbox intent consistently. The dispatch worker sends through the selected existing mailbox adapter.
11. Provider confirmation finalizes delivery and activates/finalizes holds according to the agreed policy. Ambiguous responses enter reconciliation. Zara can draft subsequent replies; each outgoing revision follows the applicable human approval policy.
12. Progress, task outcomes, decisions, pricing snapshots, holds, and dispatch state remain queryable through the main API by authorized tenant users.

```mermaid
sequenceDiagram
    participant M as Mail ingestion
    participant A as Main API sales module
    participant C as Coordinator and task services
    participant R as AI employee runtime
    participant S as Shared sales business services
    participant H as Salesperson / manager
    participant D as Dispatch worker
    M->>A: Verified message and connection identity
    A->>C: Durable RFQ preparation command
    C->>R: Scoped task and execution contract
    R->>S: Extract, search catalogue, request draft
    S-->>C: Validated outcomes and revision references
    C-->>A: Waiting for human review
    H->>A: Review, submit, approve exact version
    H->>A: Explicit send authorization
    A->>S: Validate and commit hold + dispatch intent
    D->>S: Claim approved dispatch
    D->>M: Send through selected mailbox
    D->>S: Confirm result or reconcile uncertainty
```

### Task and result contract

Each task needs a validated scope; RFQ/line/source revision references; workflow and tool/schema versions; assigned employee; initiating actor; allowed capabilities; deadline and cost/token/call limits; idempotency identity; and explicit completion criteria. Keep large files in existing object storage, referenced by authorized IDs.

Results contain structured fields, evidence references, unresolved questions, confidence/validation status, consumed budget, and proposed changes. The main service decides whether those changes can be committed. Source revisions prevent a late-running agent from overwriting a human edit.

Use distinct IDs for the job, workflow run, task, execution contract, runtime execution and retry attempt. Correlation IDs join the workflow for observability; they do not grant access or replace idempotency keys.

Define capability schemas explicitly, for example `sales.sources.extract`, `sales.catalogue.search`, `sales.quote.draft`, `sales.availability.read`, `sales.reply.draft`, and `sales.clarification.propose`. The runtime's current one-capability contract may be retained for small step-specific tasks; a quotation task needing several tools needs an explicit allowed set. Validate the intersection of tenant entitlement, employee grant, task contract and caller/service authority on every tool invocation.

## 8. Durable execution, retries, and parallel work

Persist RFQ state independently from the task and dispatch state. Suggested RFQ stages are `received`, `extracting`, `matching`, `drafting`, `waiting_review`, `waiting_approval`, `ready_to_send`, and `sent`, with explicit `needs_human`, `failed`, and `cancelled` paths. Dispatch has its own states in Section 10. UI labels are projections, not the source of truth.

Use the existing task engine after repairing its lifecycle. For the first release, a sequential path is sufficient to establish correctness. Add bounded child tasks for large BOQs without introducing a second orchestrator. The parent tracks the expected child set and accepted source revision; it proceeds only after a durable barrier confirms all required children have a valid outcome.

Claim jobs atomically with an owner, lease expiry, attempt count and fencing token. Heartbeat long tasks; another worker can reclaim expired work safely. Apply compare-and-set state/revision guards to task transitions and business writes. The current check-then-update task transitions need this before multiple instances execute them.

Write business state and the event/outbox intent together through supported database transactions or a proven recoverable aggregate/outbox scheme. Do not publish an event and hope a later unrelated write succeeds. Verify that the actual Mongo deployment supports the chosen transaction approach before implementing multi-record stock allocation.

Event consumption needs acknowledgement after durable handling, replay-safe handlers, bounded retry/backoff and a persistent failed-work queue. Use explicit event sequencing or broker offsets; ObjectId ordering by itself should not be treated as a reliable cross-writer commit sequence.

Retry safe reads and schema-constrained interpretation within the agreed budget. Reuse the same stable operation identity when retrying a write. Customer send uncertainty goes to reconciliation rather than blind resending. A task retry creates a new attempt with traceable lineage and does not rewrite a successful historical attempt. Pausing automation prevents new claims; cancellation/revoked grants are rechecked before tool side effects.

## 9. Pricing, stock, and Focus changes

Move the demo's useful business invariants into main-backend services; do not move the SQLite storage implementation wholesale.

- Prices, tax, discounts, charges, validity, rounding and totals use explicit fixed-point/decimal arithmetic and approved business rules. Store the rule and source versions with each immutable quote.
- Cache tenant-specific Focus catalogue, prices, stock, eligible warehouses and later BOMs through a common read-only adapter contract supporting validated live data, imports and simulation. Preserve source IDs, snapshot time, sync status and errors.
- Agree freshness limits. The quote and stock assistant use the same availability result, including as-of time, assumptions and stale-data status. Missing data is not zero stock and is not permission to invent an answer.
- Compute finished availability net of ERP commitments and applicable platform holds. Establish which ERP commitments already represent platform reservations before subtracting both.
- Allocate within a transaction using versioned stock/balance guards or equivalent serialized allocation. Two transactions that only read balances and insert independent hold documents can both succeed; a shared guarded balance write is needed to prevent overselling.
- Revisions reserve/release the net change against the existing RFQ commitment. A replacement quote must not temporarily release all stock and rebook it without a safe transactional replacement rule.
- Implement expiry/release/confirmation as explicit transitions with ledger events. A scheduler performs expiry even when nobody opens the app.
- For multi-level BOM scope, normalize units, scrap, warehouse eligibility and shared-component allocation; detect cycles and missing BOMs. One allocation pass must account for components shared by several lines.

The client's actual Focus routes, report IDs, authentication, response schemas, price rules and reconciliation semantics remain unvalidated. This review does not invent a live Focus contract.

## 10. Approval and external delivery consistency

Bind approval to the quote ID/version and a digest covering all customer-visible content and commercial terms: lines, quantities, prices, tax, totals, validity, recipient, selected mailbox, message body and attachment/PDF hashes as applicable. If sending details are assembled after quotation approval, freeze them in a separately approved dispatch payload under the agreed policy. Do not silently extend a price-only approval to changed recipients or attachments.

Require an authenticated actor and server-side approval policy. A quotation edit, material source correction, price change, attachment change or reply edit invalidates the affected approval/review and scheduled send. Scheduled work rechecks validity, unchanged digest, grants, tenant/employee/mailbox pause state and integration health at execution time.

Use a durable dispatch state machine:

```text
pending -> claimed -> accepted/sent
                 -> retryable_failed
                 -> uncertain -> reconciled_sent / reconciled_not_sent / needs_human
pending -> cancelled
```

Agree whether the provider's acceptance or confirmed sent-mail record constitutes `sent`; neither should be described as proof that the customer read the message.

1. Before contacting the mail provider, transactionally validate the approved payload, reserve the necessary stock through a pending-dispatch commitment, create the unique outbox intent and append its audit event. Pending commitments reduce availability while delivery is unresolved.
2. The worker claims the intent and uses a stable provider correlation identity where supported. Persist request/attempt metadata without leaking access tokens.
3. On verified acceptance, finalize the quote/dispatch and activate the commercial hold according to the agreed trigger. On a definitive non-send, release or retain the pending commitment according to retry policy.
4. On timeout or ambiguous acknowledgement, retain the pending commitment and reconcile provider state before retry/release. If the provider lacks a reliable reconciliation mechanism, require human resolution.

No database transaction can make an external email operation atomic. The local demo's single transaction is safe for simulated sending only; it must be replaced by this durable protocol for real delivery.

## 11. Concrete engineering work packages

Main-repository paths below are responsibilities to locate, not asserted filenames in an unseen repository. Runtime paths are relative to the inspected voice backend's `shivai-os/` folder unless otherwise stated.

| Priority | Work package | Where the change belongs | Acceptance evidence |
| --- | --- | --- | --- |
| P0 | Verify main tenant/auth/permission contracts and deployment | Main API route bootstrap, middleware, tenant/user/staff/role models and deployment config | Trace real identity to an effective tenant; reject cross-tenant and forged-actor requests. |
| P0 | Define sales module boundary, tenant/org and agent/employee adapters | Main backend module registration; `kernel/src/registry/`, `kernel/src/adapters/` | One authoritative identity mapping and one public API root. |
| P0 | Repair assignment and runtime ID wiring | `kernel/src/tasks/taskService.ts`, `services/ai-runtime/src/handlers/taskAssigned.handler.ts`, execution/journal repositories and contract types | An assigned task starts exactly one traceable runtime execution and updates the correct record. |
| P0 | Wire runtime outcomes, task transitions and workflow advancement | Runtime handler, process-manager contract, coordinator task outcome handlers, workflow engine | Validated success advances once; failure/escalation/cancel does not become success. |
| P0 | Repair event delivery and worker claims | `packages/runtime/src/eventWorker.ts`, `kernel/src/adapters/eventReplayAdapter.ts`, event repositories/indexes | Crash/restart/replay and two-worker tests preserve work without duplicate effects. |
| P0 | Replace stubs and permissive validators | `kernel/src/adapters/capabilityGatewayAdapter.ts`, execution contract producer, runtime business validator | Each tool calls a real authorized service; invalid or missing evidence fails completion. |
| P1 | Add tenant-owned sales models and indexes | Main API data layer/migrations | Scoped uniqueness, optimistic revisions and cross-reference validation. |
| P1 | RFQ commands, documents and line discussions | Main API sales controllers/services and existing document service | Manual/message RFQ to source-linked review, with idempotent instructions and stale-result rejection. |
| P1 | Deterministic quotes, PDF and approvals | Main API quotation/pricing services and existing file store | Exact totals; immutable versions; approval and explicit PDF review checks. |
| P1 | Focus imports/read-only sync and finished-stock holds | Main API integration adapters, availability/allocation services | Freshness handling and concurrent allocation tests pass. |
| P1 | Mail ingestion, replies, scheduling and dispatch outbox | Main credential/mail adapters, callbacks and platform workers | Multiple mailboxes, duplicate callbacks, revoked connections and uncertain sends handled correctly. |
| P1 | Frontend conversion to main API | This repository's `src/api.ts`, bootstrap/auth state and sales command callers | Uses main auth/session/tenant transport; production proxy no longer points at the demo Render API. |
| P1 | Progress, observability and operations | Existing platform task/event APIs and operational dashboards | One RFQ trace from source through delivery; persistent pauses, failure handling and actionable alerts. |
| P2 | Parallel page/line preparation | Existing selected workflow/task engine | Bounded concurrency and barrier remain correct under edits, failures and restarts. |
| P2 | Full BOM stock assistant and governed analytics | Shared availability/metrics services and capability registry | Required UOM/shared-component/freshness and numeric-answer evaluations pass. |

Do not estimate these work packages as simple collection/CRUD additions. The runtime wiring, provider integrations and commercial consistency controls are material parts of the work.

## 12. Rollout and demo migration

1. Complete the main API source review and confirm canonical models, identifiers, permission extension points, integration store and deployment/worker facilities. Resolve the missing evidence in Section 14.
2. Repair the workforce foundations and register real sales capabilities behind main-backend authorization. Validate them using simulated providers without customer delivery.
3. Build one tenant-enabled vertical slice: manual RFQ/document -> extraction -> matching -> deterministic draft -> human review -> approval -> PDF -> simulated outbox. Keep the feature disabled for other tenants.
4. Add validated Focus read-only import/live sync and one real mailbox in a controlled tenant. Exercise approvals, reservations, reconciliation and recovery before expanding access.
5. Convert the sales frontend to the main API and main login/session. Update `vercel.json` and API configuration only as part of that implementation; the current deployment still uses the demo backend.
6. Import only explicitly approved business data if needed. Demo users, passwords, sessions, mock mailboxes, scripted employee runs, fabricated audit events and invented stock are not production migrations. If real records are migrated later, preserve ID mapping, ownership and source lineage, reconcile counts/totals, and avoid replaying old send jobs.
7. Enable tenant-by-tenant after acceptance. Roll back by disabling new automation claims and sends while preserving durable records and reconciling in-flight dispatches. Disabling the feature must not discard commitments or duplicate work on resume.

If the main API uses short-lived/serverless requests, do not transplant the runtime's `setInterval` loops into request handlers. Use the main platform's existing durable queue/worker deployment or extend that infrastructure. The public sales API remains part of the main backend in either deployment arrangement.

## 13. Validation required before live enablement

This documentation change does not execute these checks; they are the implementation acceptance plan.

| Area | Required scenarios |
| --- | --- |
| Tenant and roles | Two tenants and sub-tenants; forged IDs/actor fields; staff acting scope; files, exports, event streams, searches and tools; revoked or paused access. |
| Agent lifecycle | Real assign event starts execution; correct contract/runtime/attempt IDs; task start and outcome; no false completion; workflow advances once; no qualified employee creates a visible handoff. |
| Recovery | Crash after business commit, before event acknowledgement, during model execution, after provider acceptance and before dispatch confirmation; restart, replay, competing workers and expired leases. |
| Review/versioning | Human edits during extraction/matching; late agent results; outdated reviews/approvals/PDFs; scheduled reply edited or permission revoked before delivery. |
| Financial correctness | Approved tax/rounding/discount/charge cases; price override grants; immutable quote snapshots and digest verification. |
| Stock | Concurrent RFQs for limited stock; net-change revision; expiry without browser activity; ERP reconciliation; shared components/UOM when included. |
| Mail | Several same-provider mailboxes; duplicate/out-of-order callbacks; cursor/subscription renewal; expired OAuth; idempotent send intents; ambiguous provider responses. |
| Model quality | The requirement review calls for 50 historical RFQs: quantity accuracy at least 95%, correct product in top three at least 85% and photo-based top-three at least 80%. These are targets, not current measured results. |
| Performance and assistants | Typical RFQ up to 20 lines targets a draft within 15 minutes. Benchmark 60+ line BOQs separately. Stock numbers must equal the shared engine; preserve the earlier evaluation targets when that scope is enabled. |

Track queue age, stage durations, failed/dead-letter jobs, stale leases, assignment failures, model/tool cost, stale ERP data, expiring subscriptions, pending commitments and uncertain dispatches. ETA should be an estimate based on real queue/stage behavior; the demo's scripted countdowns are not production measurements.

## 14. Decisions and evidence still needed

| Item | Needed to finalize implementation |
| --- | --- |
| Main Node.js API repository | Local folder or accessible repository so the review can identify exact model/controller/middleware changes instead of conceptual insertion points. |
| Existing database and deployments | Main connection/database names without secrets, canonical schema conventions, transaction support, migrations/index ownership, queue/worker topology and deployment region. |
| Canonical identity | Tenant vs org vs sub-tenant IDs, staff membership enforcement, authoritative `agents` vs `employees` aggregate, and which runtime is deployed. |
| Permission system | How business grants are registered and checked; sales-manager approval, self-approval/separation policy, overrides, stock-holder visibility and service principals. |
| Physical collection constraint | Whether the request means a tenant-owned sales module with separate entity collections, as proposed, or strictly one physical collection. |
| Focus contract and hold policy | Validated tenant-specific read APIs/samples; send/submit hold trigger; expiry, confirmation, release, warehouse selection and ERP replacement rules. |
| Mailbox delivery | Canonical credential adapter, Gmail/Microsoft account scopes, shared mailbox rules, provider webhook and reconciliation support. |
| Data and scope | Approved customer data, templates and pricing/tax rules; baseline versus BOM/analytics scope; hosting/inference and retention requirements. |

The main source review can continue without connecting live customer systems. These are source/contract gaps, not a request for production credentials.

## 15. Source evidence for the runtime findings

Paths below are relative to `C:/Users/admin/Desktop/ShivAI/Shivai-voice-calling-platform/`. Line numbers describe the reviewed local revision.

| Reference | Source anchor | Observation |
| --- | --- | --- |
| V01 | `shivai-os/kernel/src/index.ts:147` | Runtime/workforce routes composed in one host; inspect the preceding bootstrap for the absent auth middleware. |
| V02 | `shivai-os/kernel/src/tasks/taskService.ts:280`, `:304` | Assignment persists the execution ID but omits it from the event payload. |
| V03 | `shivai-os/services/ai-runtime/src/handlers/taskAssigned.handler.ts:23`, `:29`, `:85`, `:95` | Requires that missing payload field; mixes execution identifiers; publishes completion without checking returned success. |
| V04 | `shivai-os/services/ai-runtime/src/pipeline.ts:75` and final result handling | Uses the supplied execution ID for runtime record updates; finalizes runtime state, not task state. |
| V05 | `shivai-os/packages/contracts/src/processManager.contract.ts` | Runtime-facing process interface only creates and assigns tasks. |
| V06 | `shivai-os/services/coordinator/src/handlers/taskCompleted.handler.ts` | Assignment status update without workflow advancement. |
| V07 | `shivai-os/kernel/src/workflow/workflowEngine.ts:103`, `:136` | Unguarded manual advancement relative to task success; sequential `next[0]`. |
| V08 | `shivai-os/kernel/src/adapters/eventReplayAdapter.ts:29`, `:42` | Advances event offset while fetching, before handlers acknowledge completion. |
| V09 | `shivai-os/packages/runtime/src/eventWorker.ts:23`, `:42` | Interval consumption, sequential handlers within a tick, swallowed errors and possible overlapping ticks. |
| V10 | `shivai-os/kernel/src/adapters/capabilityGatewayAdapter.ts:48` | Echo/stub capability output. |
| V11 | `shivai-os/services/ai-runtime/src/stages/businessValidator.stage.ts:22` | Always-pass business validation. |
| V12 | `shivai-os/kernel/src/adapters/executionContractFactory.ts:32`, `:40` | Default validator-pass completion and no required fields. |
| V13 | `shivai-os/services/coordinator/src/handlers/stepStarted.handler.ts:86` | One allowed capability per task; default budgets defined in this handler. |
| V14 | `shivai-os/services/coordinator/src/planner/executionPlanner.ts` | Delegation to a single workforce workflow; other planner packages are separate code paths. |
| V15 | `shivai-os/kernel/src/adapters/aiProfileAdapter.ts`, `kernel/src/registry/employeeRegistry.ts` | Employee aggregate projection and runtime grants; approval list empty. |
| V16 | `shivai-os/kernel/src/businessWorkflow/types.ts`, `kernel/src/store/indexes.ts`, `workflow-engine/src/store/mongo.ts` | Multiple workflow schemas and identifier conventions. |
| V17 | `workflow-service/src/services/database.ts:110`, `:277`, `:300`; `workflow-engine/src/store/mongo.ts:262` | Older integrations and newer integration-config/OAuth stores coexist. |
| V18 | `shivai-os/kernel/src/routes/workflowRuns.ts:42`; `kernel/src/routes/tasks.ts`; `services/coordinator/src/api/routes.ts` | Caller-supplied actor/scope fields in inspected internal routes. |
| V19 | `workflow-engine/src/server.ts:61`, `workflow-engine/src/auth/authorization.ts` | Separate workflow engine has service authentication and tenant/agent checks; do not generalize the kernel auth finding to every backend component. |

Main frontend evidence is in `src/services/authAPI.ts`, `actingContext.ts`, `rolesAPI.ts`, `workflowAPI.ts`, `agentAPI.ts`, and `skillAppsAPI.ts` under its own repository. In particular, acting-context code uses parent-tenant/sub-tenant request parameters, whereas skill-app clients describe tenant resolution from the token. The main server must establish which contracts apply to sales.

Sales-demo evidence is in `backend/api.py`, `auth.py`, `db.py`, `automation.py`, `domain.py`, `runtime.py`, `followups.py`, `line_discussions.py`, and `src/api.ts`. The demo's rules-based processing, local administrator actor, SQLite transactions and simulated email semantics are reference behavior, not verified main-backend implementations.
