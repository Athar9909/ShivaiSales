# Demo verification

Validated 3 December 2026 against the standalone project at C:\Users\admin\shivai.

- Production TypeScript/Vite build passed.
- 19 automated workflow tests passed using the project's own Python environment, including role restrictions, tenant isolation, exact prices/VAT, approvals, PDF gating, holds/concurrency, revision handling, email idempotency, voice updates, ERP receipts, append-only audit, parallel estimates and pause behavior.
- Browser walkthrough exercised new demo enquiry processing, requirement review, quotation draft, approval, PDF review, simulated send, Ava clarification review/application, and Zara follow-up approval/delivery.
- Final Edge browser checks passed mock Focus receipt with preserved holds, stock assistant response, dashboard clock advance and employee handoff, dark mode, and sidebar navigation at 390px and 320px widths. No JavaScript errors occurred in that final check.
- Browser checks created sample quotations, messages, preparation batches and stock receipts in the persistent local demo database.

Screenshots are saved under data/qa. These checks used simulated integrations and scripted employee scenarios; they did not contact customer systems.

## Public tunnel startup fix

Reduced initial script transfers by separating React, icons and application code, enabled gzip compression, and disabled caching of the HTML entry page. Added an immediate HTML startup shell and a 20-second read-request deadline with a retry screen. Fresh public Edge testing reached login in 2.2 seconds and the demo dashboard in 4.3 seconds. Simulated stalled bootstrap requests correctly timed out and recovered through Retry connection. All 19 workflow tests passed after these changes. Public tunnel latency can vary independently of the local server.


## Automatic batches, prepared replies and scheduling

The final standalone build and 23 workflow tests passed. A real running-server check completed a preparation batch and confirmed that three new requests started automatically. Browser checks passed prepared follow-up editing, scheduling, cancellation and due simulated delivery. Two fresh public browser visits to the self-contained page reached the demo dashboard in 3.7 seconds and 1.8 seconds. This supersedes the earlier split-bundle startup approach. No external mail was delivered.


## Item-level human and AI collaboration

The build and 32 backend tests passed. New coverage checks message persistence and RFQ ownership, read-only roles, idempotent instructions, stock answers, quantity/specification updates, quote invalidation, paused processing, concern resolution, unmatched-item suggestions and product matching. A browser walkthrough confirmed separate discussions on two items, supported AI actions, preserved history after reload and concern resolution. RFQ layouts passed at 494px, 390px and 320px after correcting the mobile breadcrumb overflow.
