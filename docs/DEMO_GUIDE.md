# ShivAi Sales Automation - Presenter Guide

## Opening

Launch the app and choose Explore demo / Administrator. Explain that the presentation uses realistic sample records, four simulated connected mailboxes, a simulated read-only Focus ERP feed, digital employees and a voice employee. No external message or call is made.

## 1. A new enquiry becomes a quotation

- Open Inbox. Point out Sales, Projects, Quotations and Export inboxes (Microsoft 365 + Google Workspace).
- Click New demo enquiry to create a fresh message for every presentation run.
- Click Process with Maya. A single RFQ is created and linked to the email; repeating processing does not create a duplicate.
- Maya reads the enquiry. Arjun suggests products. Nora calculates the quotation using the shared price and stock services.
- Inspect source references and compare quantities/specifications with the original email.
- Confirm all lines, create the draft, submit for approval, and record approval as the administrator or sales manager.
- Open Review PDF. The real generated PDF includes the customer's details, quotation version, line totals, VAT, terms and validity.
- Click Simulate send and confirm. No email leaves the app. The local Sent mailbox, outbox and stock ledger update.

## 2. Availability is more than the stock figure

- Open Stock assistant and ask about CHR-101-BK.
- In the initial dataset: 20 on hand, 8 held, 12 available finished, 20 buildable; ATP 32. Armrests are the limiting component.
- Expand the component breakdown and existing holds.
- Stock numbers change after earlier demo sends or Focus receipts. The assistant reads current numbers, so the initial example is not a fixed response.
- Open Stock & holds and inspect quantities, split between finished/buildable, customer, expiry and status.

## 3. Use voice only when a conversation helps

- Open AI employees. Show five non-voice employees and Ava, the voice clarification specialist.
- Start Ava's demo call for Palm Jumeirah / guest lounge. The transcript is explicitly simulated.
- Skip to summary if presenting quickly, or use Play voice preview for browser speech playback.
- Review the proposed cream boucle / natural finish clarification, tick the review confirmation and apply it.
- Open the updated RFQ. The source reference and history remain, and the quotation needs a fresh review.

## 4. Follow-up without losing context

- Inbox / Follow-ups: open the customer's Any update? email.
- Ask Zara to draft a reply based on the actual RFQ state.
- Edit the draft if needed. Approve the exact text, then simulate reply delivery.
- Editing an approved draft clears its previous approval. Check the Sent view and activity trail.

## 5. Show the system connections

- Integrations shows four demo mailboxes and the mock Focus connection.
- Sync demo data updates freshness timestamps; pause/resume controls change connection state.
- Simulate stock arrival for a chosen product. Inspect the catalogue and stock assistant to show the new availability without losing existing holds.
- Catalogue supports CSV import, local product creation and availability details.

## 6. Close with control and visibility

- Approval queue and direct API rules enforce human approval.
- Analytics is limited to administrator/management roles. It shows actual demo quotation records and manual outcomes, with data coverage.
- Activity records agent steps, human edits, approvals and simulated sends.
- Team & access displays all four business roles. Sign out and use the sample role selector to demonstrate restrictions.

## If you need another run

Use New demo enquiry to create another opportunity. Completed demo records are intentionally persistent. Release a hold with a recorded reason or simulate stock arrival if an earlier run has reduced available quantities. No reset action deletes the presentation history.

## Live preparation and time estimates

Today opens with three simulated requests in preparation. Maya is reading one enquiry, Arjun is matching another, and Nora is preparing a quotation. Ishaan shows stock validation work, Zara shows queued follow-ups, and Ava is available for clarification calls.

Each RFQ displays a nine-minute preparation budget split into intake (2 minutes), matching (4 minutes), and quotation assembly (3 minutes), plus its estimated time remaining. Overall ready time accounts for the queue of each employee; total effort is the sum of work and is not the same as elapsed parallel time. Approval and sending are excluded.

Use Advance demo +2m to demonstrate stage handoffs quickly. When a request finishes, its functional draft is prepared and appears in the review queue. Pause automation freezes the demo clock. Prepare another batch starts three more requests after the current batch completes. All timings are explicitly demo estimates, not measured model performance or an SLA.


## Repeating preparation and prepared follow-ups

Automatic batch repeat is enabled by default. Once all requests in a preparation batch finish, the next batch starts. Use Pause repeat on Today to finish the current batch without starting another, or pause automation to stop preparation. A local background heartbeat continues preparation while browser tabs are closed; the app process must remain running.

In Inbox > Follow-ups, Zara's prepared reply appears below the received conversation. Choose Review, edit & schedule to personalise it. Save changes clears prior approval and cancels any prior schedule. Approve reply enables simulated immediate delivery. Schedule reply opens a device-local date/time picker and requires review of the exact text; the reply then appears under Scheduled. Reschedule and Cancel schedule remain available there. At the due time the reply moves to Sent without sending an external message. Automation, Zara and mailbox pauses defer the scheduled delivery until resumed. Schedules use actual time; Advance demo +2m applies only to preparation estimates.

The public demo startup is packaged in one HTML response, including UI code, styles and font, to avoid intermittent parallel asset stalls through development tunnels. A startup shell and bounded API requests provide a reload/retry path.


## Human and AI discussion on every item

Open any RFQ's Requirements tab. Every item now includes Questions, instructions & concerns, even before a product is matched. Type in the message field and select Send to AI. Auto route recognises clear instructions and concerns; use the dropdown to explicitly select Question, Instruction or Concern instead.

Examples: ask "How many are available in stock?" for Ishaan's item-specific availability answer; ask about price for Nora's pricing context; say "Please match this item" for Arjun's catalogue match; or say "Set quantity to 24" / "Change colour to White" for supported draft updates. Changed items return to review and existing quotation approval is invalidated. A conflicting product match is cleared when the requested specifications change.

Concerns are flagged for review. Mark addressed records the team's resolution without removing the discussion. Unsupported or ambiguous instructions stay visible for clarification; employee replies in this edition are local demo responses grounded in workspace data. Original messages, authors, replies and outcomes remain attached to the individual item. Automation/employee pauses queue work until resumed.
