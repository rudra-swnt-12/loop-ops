# LOOP Ops: making spreadsheet operations reliable

LOOP Ops documents the engineering behind a hackathon management workflow built around Google Sheets. The goal was to let organizers work in a familiar interface while keeping decisions, imports and automated actions consistent across registration, evaluation and event planning.

This repository is an independently runnable, sanitized reference implementation of that workflow. It illustrates the design and its offline-tested behavior without exposing participant records, staff contacts, production spreadsheets or account credentials.

## The problem

A registration export is only a snapshot of the latest information. Teams can rename themselves, change domains or appear in a different row order on the next export. Meanwhile, organizers record decisions that must survive those changes: shortlists, evaluator selections, waitlist promotions and payment confirmations.

Three other problems arise as the event approaches:

- Eligibility decisions are distributed across domain-specific evaluation queues, but the finalist roster must obey the same rules everywhere.
- Sending batch emails based on changing spreadsheet data can notify the wrong people or send the same message twice.
- A schedule made up of merged spreadsheet cells is easy to read but difficult to edit safely, especially when an event crosses midnight or occupies multiple columns.

The design treats the spreadsheet as an interface to explicit workflow rules, not as the sole definition of those rules.

## 01 / Stable identity and replaceable data

**Team ID is the join key.** Names and domains are attributes that can change; discrepancies are flagged rather than silently resolved by guessing.

CSV uploads are parsed and validated before a replacement snapshot can be activated. Invalid headers, duplicate records, inconsistent leaders and other structural problems cause rejection. The sandbox writes a new versioned snapshot and switches its active pointer only after preparation, retaining previous versions. This reduces the risk of a failed re-import destroying the last usable dataset.

Manual decisions are stored independently and keyed by Team ID. A new export can replace source values without resetting shortlist or payment decisions. The trade-off is that missing or mismatched source records still need review; preserving a decision does not automatically make the team eligible.

## 02 / Eligibility as a workflow, not a row number

A team must have an eligible submission and an explicit shortlist decision before it enters its domain's evaluation queue. A selected team advances to the next stage; a waitlisted team needs an explicit promotion. Withdrawal excludes the team rather than silently turning into a different decision.

Finalist membership is gated by payment confirmation. The final roster is assembled from the underlying registration records, not just the team leader's evaluation row. This makes the distinction between a team count and a participant count deliberate.

The reference keeps these rules in pure functions so the same decisions can drive tables, metrics and tests without having to open a spreadsheet.

## 03 / Review before delivery

A batch email is a proposed action rather than an immediate consequence of pressing a spreadsheet button. The planner resolves template placeholders, scopes recipients by team or domain, validates addresses, suppresses duplicates and caps the batch.

A digest binds approval to the exact reviewed recipients and rendered content. If data or the draft changes before sending, the digest changes and the old approval is no longer valid.

The delivery policy checks the authorized sender and available quota. It records an attempt before invoking an injected transport and records the outcome afterwards. A repeat batch suppresses known attempts; an ambiguous transport failure is marked uncertain and stops automatic sending until reconciled.

This intentionally prioritizes avoiding duplicate messages over automatic retries. It is not an exactly-once delivery guarantee: a transport may accept a message before its acknowledgement is lost. The public Google Sheets adapter is preview-only, and all sending in the offline tests uses an in-memory transport.

## 04 / Time ranges instead of merged-cell coordinates

The timeline models an event as a half-hour slot interval and a set of occupied columns. Slots extend across the day boundary so midnight does not introduce ambiguous clock times. Intervals are half-open: an event may begin precisely as another ends.

Adding, rescheduling and removing events are explicit operations. A candidate update is validated against every occupied column before it becomes the new schedule. An event fingerprint protects against editing a stale selection, and a conflict leaves the original event intact. Rendering can then map the validated schedule back to the familiar timeline layout.

The model separates scheduling rules from presentation, allowing overlapping intervals, overnight changes and stale selections to be tested without manipulating real spreadsheet cells.

## Verification and scope

The reference can be exercised with synthetic CSVs, decision records, mock email transport and schedule fixtures. Its automated tests verify rejected imports, stable-ID reconciliation, explicit promotion/payment gates, changed review digests, duplicate and uncertain-send handling, and timeline collision behavior.

These checks establish behavior of the reference logic, not production-scale throughput, real email deliverability, bank payment verification or concurrency guarantees in Google Sheets. The sandbox is separate from the operational workbooks; real integrations, permissions and deployment-specific behavior require their own verification. The archive component produces a PDF/PPTX deduplication plan, not a live download service.

The main lesson is that a spreadsheet can remain a useful operational interface while its critical rules become explicit, testable and independent of row order or formatting.

- [Architecture diagram](architecture.svg)
- [Engineering and sandbox notes](engineering.md)
- [Offline verification record](verification.md)
