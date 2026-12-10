# ShivAi frontend and API integration review

> Follow-up, 5 December 2026: the local voice/workforce backend is now available and has been inspected. See the [main backend sales automation review](main-backend-sales-automation-review.md). Production sales automation will live within the main Shivai backend and main API. The main Node.js API implementation remains unavailable; the earlier access status below is historical.

Reviewed 3 December 2026, from the local source supplied by the user:
`C:/Users/admin/Desktop/ShivAI/shivai-calling-frontend`.

This is a static source review. API clients and frontend documents show intended requests, not confirmation that the deployed APIs satisfy those contracts. No remote APIs were called, agents created, mail sent or credentials copied.

## Frontend foundation

The package uses React 18, TypeScript 5, Vite 5, Tailwind CSS 3, React Router 7, Axios, Lucide icons and Framer Motion. It contains an authenticated dashboard, sidebar, AI employee management, tenant/staff permissions, a document library, app modules and integration screens.

Use this frontend's React/TypeScript conventions for the new sales workspace. Adapt the Sellbird workflow and review patterns into that workspace rather than assuming its local dashboard and storage are the required multi-user architecture.

## Reuse map and evidence

| Capability | Inspected source | Reuse assessment |
| --- | --- | --- |
| Authentication and session refresh | `src/contexts/AuthContext.tsx`, `src/services/authAPI.ts`, `src/services/subTenantsAPI.ts` | Existing Bearer-token clients and profile normalization. Profile requests use `/auth/me`. Backend auth/session contracts need validation. |
| Tenant and staff scope | `src/services/actingContext.ts`, `src/services/agentAPI.ts`, `src/services/subTenantsAPI.ts` | Reusable identity/scope concepts; standardize request scoping against the backend before using them for RFQs. |
| Roles and permissions | `src/permissions/registry.ts`, `src/permissions/TenantPermissionsContext.tsx`, `src/permissions/usePermission.ts`, `src/components/PermissionRoute.tsx`, `src/services/rolesAPI.ts` | Existing fine-grained UI grants and role clients. Add sales permissions and enforce them on the server. |
| Agent identity and configuration | `src/services/agentAPI.ts`, `src/ClientDashboard/Employees/` | Agent listing, configuration, creation, knowledge-base attachment, prompt generation, sessions and transcripts have client implementations. Business-task execution is a separate contract. |
| Document library | `src/services/workflowAPI.ts`, `src/ClientDashboard/Workflows/Workflows.tsx` | `/documents` CRUD and `/agent-documents/:agentId` assignment clients are useful foundations. RFQ-specific extraction with source coordinates, OCR and image matching still needs a pipeline. |
| Conversational agent sessions | `src/services/liveKitService.ts` | A LiveKit connection requests a token and exchanges voice/typed chat. This does not establish a durable, structured background RFQ task API. |
| Agent knowledge-base progress | `src/ClientDashboard/Employees/agents/realAgentDataSource.ts`, `src/services/knowledgeBaseSocket.ts` | Existing progress WebSocket patterns; verify authentication, events and ownership before adapting to RFQ jobs. |
| Contacts and activity | `src/services/contactsAPI.ts`, `src/services/commandCenterAPI.ts` | API-backed contacts/call history exist as clients; RFQ/customer mapping and immutable sales audit events need their own contracts. |
| Pluggable app surfaces | `src/App.tsx`, `src/components/Sidebar.tsx`, `src/services/skillAppsAPI.ts`, `src/ClientDashboard/apps/` | Useful integration points for a sales module with its own routes and permissions. App catalog installation is not itself an agent tool-execution API. |

## API surfaces actually visible in the code

Paths below are relative to their service roots; they are not newly proposed endpoints.

- Main service root: configured by `VITE_API_BASE_URL`.
- Identity: `/auth/login`, `/auth/me`, `/auth/refresh-token`.
- Agents: `/agents`, `/agents/:id`, `/agent-configs/:id`, `/agents/create-agent`.
- Documents: `/documents`, `/documents/:id`, `/agent-documents/:agentId/assign`, `/agent-documents/:agentId`, `/agent-documents/:agentId/files/:documentId`.
- Sessions and call summaries: `/agent-sessions/agent/:id`, `/agent-sessions/:id/transcripts`, `/summaries/agent/:id`, `/summaries/call/:callId`.
- Tenant/staff management: `/tenants`, `/roles`, `/staff`, with separate API modules and response normalization.
- Integrations: `/integrations`, `/oauth/status` and Google connection flows are documented/called for existing integrations. This does not prove Gmail inbox ingestion or Microsoft Graph subscription support for the RFQ requirements.
- Voice service: `agentAPI.ts` selects staging or production voice hosts from the main API setting; `createAgentFull` posts to that service's `/agents/create-agent`.
- Conversational runtime: `liveKitService.ts` uses a hard-coded Python service `/token` URL, then connects to the returned LiveKit room and sends typed chat using room data messages. Its background tool-execution capabilities are not visible here.

`API_ENDPOINTS.md` is useful context but must be checked against implementation and backend schemas. The frontend's `api/` folder contained no backend implementation files during this review.

## Boundaries that affect implementation

1. **Workflow canvas is not a job runner.** `handleSaveWorkflow` in `Workflows.tsx` updates React state. The document service named `workflowAPI` manages documents/agent attachments; it does not show durable RFQ orchestration or queue execution.
2. **Some screens are prototypes.** `tenantAPI.ts` explicitly uses an in-memory mock store. `commandCenterAPI.ts` documents local/mock follow-ups and employee activity and demo fallbacks for calls/leads. Other tenant modules do contain HTTP clients. Preserve this distinction; the presence of a screen is not backend evidence.
3. **Source references need a new document pipeline.** `unstructuredService.ts` extracts plain text in-browser from several formats. It does not establish Arabic OCR, field/page/cell provenance, image embeddings or evaluated BOQ parsing.
4. **Scoping documentation and code differ.** `ARCHITECTURE_TENANCY.md` describes acting-tenant headers; `actingContext.ts` and inspected Axios interceptors use `tenant_id` parameters. Confirm one backend contract and centralize it. Tenant identity from browser storage or query parameters alone is not authorization.
5. **Libero roles need explicit mapping.** The UI models main/sub-tenant/staff account kinds and module grants. Those account kinds do not automatically implement administrator/management/sales-manager/sales-executive business permissions. Backend checks are required per operation and tenant.
6. **Existing permission hooks are permissive in some states.** `usePermission.ts` allows main-business roles and allows access while grants are loading. Treat this as UI behavior, not proof that quotation approval, send or sensitive stock-holder access is enforced.
7. **Authentication is not uniform.** Core clients use `auth_tokens.accessToken`; another agent client reads `authToken`; workflow requests do not share the core client's single-flight refresh behavior. Reuse a consistent authenticated transport instead of copying these differences into the sales app.
8. **Runtime configuration needs isolation.** Some service URLs are inferred from a staging substring and the Python token URL is hard-coded. The new project needs explicit service roots and mock/live modes before any frontend is connected to a tenant.
9. **Agent management is not financial execution.** A configured AI employee, chat room or prompt endpoint is not evidence of schema-constrained extraction, deterministic tools, durable task runs, idempotency or an approval-bound quotation dispatch API.

## Proposed integration shape

The new `C:/Users/admin/shivai` project remains separate. Reuse selected frontend components and API contracts after inspection; production settings and private data are not part of a source import.

- **ShivAi platform adapter:** existing identity, tenant context, agent catalog, documents and conversational sessions.
- **Sales domain API:** RFQs, source-linked lines, product candidates, quotation versions, approvals, controlled sends and audit events.
- **RFQ orchestrator:** durable state per RFQ, queued line-level jobs, budgets, bounded retries and human handoff, adapting Sellbird's state-driven design.
- **Deterministic services:** pricing, stock/BOM availability, transactional hold ledger and governed analytics.
- **Focus adapter:** shared read-only contract with simulated, CSV/Excel and tenant-validated API implementations.

Suggested UI routes such as `/rfqs`, `/quotations`, `/catalogue` and `/stock-holds` are design proposals only, not existing ShivAi API claims. Stock and management assistants use the same services as quotations.

## Next inputs

Obtain the main API/backend repository and the Python/voice agent runtime repository, or equivalent API contracts. Verify:

- Auth, tenant scope, roles, resource ownership and document storage contracts.
- Whether non-voice background agent runs support structured inputs/results, tool allowlists and cancellation.
- Existing queue/event/audit facilities and deployment region.
- Server-side mailbox credentials and the mechanism for explicit, approved sends.

Until those contracts are known, the first sales slice can use a simulated platform/Focus adapter with visibly labelled sample RFQs. Existing API clients are evidence for reuse, not a reason to invent missing endpoints.

## Backend repository supplied by the user

Repository: https://github.com/shivaitech/Shivai-voice-calling-platform

Access status as of 3 December 2026: not inspected. GitHub returned "Repository not found" to a network-enabled Git read, and the available GitHub CLI has no authenticated session. The repository may be private or the URL may need correction; its existence and contents are unverified.

The GitHub integration was discovered as available but not installed/connected. It was offered as an access option. No repository files have been downloaded or executed. To continue the runtime review, use an authenticated account with access or a user-supplied local clone.
