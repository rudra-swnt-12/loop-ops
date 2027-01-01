# Engineering notes

## System boundary

The live LOOP management setup uses a raw intake workbook for registration/submission exports, an operational dashboard with downstream team stages, a Round 1 evaluation workbook with domain-specific queues and rubric, and a separate organizing-team workbook. The public reference models the workflow with synthetic fixtures and a single disposable Google Sheets sandbox. The actual operational workbook structure and the source projects were inspected read-only; this repo is an expressly sanitized reimplementation, not a byte-for-byte export. Neither the original scripts nor live workbook data are distributed here.

| Capability | Reference | Production integration not included |
| --- | --- | --- |
| Source CSV parsing | Required headers, strict CSV parser, ID grouping, status checks | Exact third-party export headers vary; map them to the documented schema locally. |
| Snapshot sync | Sandbox creates versioned snapshots and records the active version | Multi-workbook automation, account IDs and live reconciliation triggers. |
| Stage progression | Pure functions, decision records keyed by ID | Live evaluator assignments, scores, rubrics, meetings, and shortlist sheet automation. |
| Mail | Pure reviewed-batch logic, injected transport tests, dry-run UI | Gmail sending adapter, official sender/reply-to values, authorization and production recipient sources. |
| Submissions | Archive planning and deduplication; PDF/PPTX references | External signed downloads, file conversion/extraction, Drive storage permissions. |
| Event schedule | Portable interval engine, sandbox UI with direct block selection | Production dates, exact sheet coordinates, operational workbook ID. |
| Organizer trackers | Metrics and synthetic rows | Real names, contact data, Canva resources and internal schedules. |

## Input schema

Both fixture CSVs use a normalized schema. Registration is one row per participant. Submission is one row per team. Spreadsheet labels and links are not used as identity. A registration requires exactly one team leader, no duplicate leader across teams, and a validated team identity; incomplete records are flagged rather than invented.

Registration headers: `team_id,team_name,institute,domain,member_name,email,phone,is_leader,registration_status`.

Submission headers: `team_id,team_name,domain,submission_status,submission_title,pdf_url,pptx_url`.

Use one of these domains: EdTech, FinTech, Healthcare, Agritech. Registration states are Complete/Incomplete. Submission states are Submitted/Draft/Not Submitted. Presentations must be linked using HTTPS. Fixture phone numbers and domains are illustrative and must not be used for outreach.

## Stage state machine

```mermaid
flowchart LR
  R["Validated registration"] --> S["Submitted, matched by ID"]
  S -->|Shortlisted = Yes| E["Domain evaluation"]
  E -->|Selected| T["Selected teams"]
  E -->|Waitlist| W["Waitlist"]
  W -->|Explicitly promoted| T
  T -->|Paid| F["Finalists"]
  F --> M["Roster members"]
  E -->|Not selected| X["Excluded"]
  W -->|Withdrawn| X
```

A mismatch or missing presentation is not automatically repaired. The reference blocks stage promotion for flagged teams, preserves prior decisions, and exposes reasons for operators to resolve. A team on a waitlist stays there unless explicitly promoted. Paid status alone does not permit a withdrawn or unselected team into finalists. The state is separate from import snapshots so changing sort or receiving newer exports cannot discard decisions.

## Mail review model

The core receives a durable record store, a lock, a digest function and an injected transport. Recipient uniqueness is by normalized email; record identity is by digest of recipient, resolved subject and resolved body. The dry-run demo explicitly allows synthetic addresses; live planning excludes the known placeholder domains.

Before live delivery: configured sender must match the active account, sending must be explicitly enabled, the owner must review the current digest, and quota must cover the batch. A pending attempt is recorded before transport starts. A transport exception is ambiguous rather than blindly retryable, so execution stops and that attempt remains excluded until a human reconciles it. The shipped Apps Script adapter does not import MailApp/GmailApp or request mail scopes.

## Required checks before adapting the sandbox

- Use a newly created workbook; never install a demonstration script in the actual organizer workbooks.
- Confirm importer authorization and review exact export schema; test malformed exports, duplicates, and actual file link format.
- Restrict sharing, protect formulas and operational state, and allow only appropriate editors to modify decision fields.
- Run a dry-run preview with synthetic recipients; do not turn on live delivery without separate approval.
- Verify Drive file permission and deduplication against a test folder before implementing a download adapter.
- Verify event selection for merged blocks, 30-minute boundaries and concurrent edits. Google Apps Script triggers are asynchronous; a shared editing bar is not a per-user transaction.
- Confirm that actual event/sponsor/judge contact data and private account IDs remain excluded from repository contents and Git history.

## Known limitations

No production migration, load benchmark, hosted Apps Script verification, outbound mail integration test, live file download, payment gateway integration or access-control/security audit was performed in this public candidate. The Node tests verify deterministic workflow behaviors with mocks. The provided UI is illustrative and not intended as a direct replacement for the live sheets.

## Formula demo verification

A new, private Google Sheet with synthetic records was built and tested using native formulas and dropdowns. It is distinct from the Apps Script sandbox adapter and the real operational workbooks. See [the verified interactive demo](demo-workbook.md) for the actual formula checks and instructions. The Apps Script adapter itself has not been deployed or tested against production.
