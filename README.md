<div align="center">

# LOOP Ops

**Spreadsheet-native hackathon operations**

CSV intake · Team ID reconciliation · Evaluation workflow · Reviewed communications · Event planning

</div>

![Synthetic dashboard preview](docs/demo-dashboard.svg)

LOOP Ops is a privacy-safe reference implementation inspired by the internal administration system built for LOOP Hackathon 2.0. It turns disconnected exports, registration decisions, evaluation queues and organizer tasks into a coherent, auditable workflow using Google Sheets and Google Apps Script.

This is an independently runnable, sanitized variant of the working system, **not a dump of the live college spreadsheets or their production scripts**. The examples contain entirely synthetic records. No real participant information, contacts, spreadsheet IDs, Drive paths, sponsor codes or account credentials are included.

## Why this exists

Hackathon administration gets messy when registrations, submissions, evaluators, payment confirmations and communication are managed in separate spreadsheets. Re-importing exports can lose manually recorded decisions or create duplicate recipients. The system uses stable Team IDs rather than row positions or team names, with manual decisions stored separately from imported snapshots.

![Workflow architecture](docs/architecture.svg)

## Capabilities

| Workflow | What the reference implements |
| --- | --- |
| **CSV intake** | Strict headers and row widths, quoted values, duplicate validation, versioned snapshots in the sandbox adapter. |
| **Registration and submission reconciliation** | Distinct teams versus participants, completeness checks, matching by Team ID, visible mismatch flags. |
| **Evaluation** | Domain queues, explicit shortlist and evaluation status, no automatic acceptance of mismatched data. |
| **Finalists** | Explicit waitlist promotion, withdrawal exclusion, payment gate, participant-level finalist roster. |
| **Communications** | Template placeholders, scoped recipients, reviewed batch digest, sender/quota gates, durable attempt-state design, duplicate suppression. Public adapter is preview-only. |
| **Submission archive** | PDF/PPTX deduplication plan by Team ID and format; changed-source conflicts flagged for review. No external downloads. |
| **Organizer operations** | Unique members and role distribution, pending design/post counts, judge/mentor stage metrics, PR visits, distinct rooms and capacities. |
| **Timeline** | Half-hour ranges with overnight boundaries, exact event selection, collision detection, safe reschedule/removal. |

## Run the demo locally

The core has **no third-party dependencies**. Node.js 20+ is sufficient.

```sh
npm test
npm run demo
npm run build:gas
```

Or run all three with `npm run check`. No API keys, account sign-in, external network calls or emails are required.

The included fixture yields 6 registered teams, 13 participants, 5 complete registrations, 5 submissions, 4 eligible shortlisted teams, 2 selected teams and 1 payment-confirmed finalist team (3 members). Two submission records are flagged for review. These are **demonstration values, not live event statistics**.

## Google Sheets sandbox

1. Create a **new, empty** Google Sheet named `LOOP Ops Sandbox`. Do not use the live event workbook.
2. Run `npm run build:gas`.
3. In the new sheet, open **Extensions → Apps Script**. Copy the generated `Core.gs` and `Code.gs` from `dist/apps-script/` into two script files. Copy the manifest from the same folder.
4. Save and refresh the sandbox sheet. From the **LOOP Ops** menu, select **Initialize sandbox**.
5. Upload the synthetic `fixtures/registrations.csv` and `fixtures/submissions.csv` separately. Enter decisions in the DECISIONS tab, then select **Refresh pipeline views**.
6. Try the dry-run email preview or event timeline. The adapter verifies the sandbox name and its recorded spreadsheet identity before any operation.

This adapter is a starter interface; the checked-in core is tested locally. Google-hosted runtime behavior must be smoke-tested in a disposable sandbox before deployment. The original deployment separates intake, registration and evaluation workbooks; the reference uses a single disposable workbook for ease of review.

## Interactive Google Sheets demo

A private, synthetic, native Google Sheets demo was created and tested separately from the live LOOP workbooks. It exposes 17 tabs, native dropdowns and formula-driven registration, evaluation, finalist, email-preview, archive-plan, organizer and timeline views. No Apps Script authorization or external sender is needed in this formula-based demo.

See [the verified demo walkthrough and reproducible Sheets specification](docs/demo-workbook.md). Generate the batch specification with `node tools/build-demo-spec.js > demo-spec.json`. The owner-review link is intentionally kept out of the repository; it can be shared separately.

## Synthetic performance benchmark

The portable engine was measured on synthetic workloads of 1,000 and 5,000 teams (3,999 and 19,999 participants). In the captured 5,000-team run, median CSV parsing was **273 ms**, pipeline reconciliation **64 ms**, and reversed-row resync **77 ms**. The benchmark confirmed exact expected counts, retention of Team ID decisions and duplicate-free archive plans.

[Benchmark methodology, median/P95 results and limitations](docs/benchmark.md) · [Raw sample data](docs/benchmark-results.json)

Run `npm run benchmark` to reproduce locally. These are single-process in-memory timings, not Google Sheets / Apps Script end-to-end latency or actual event figures.

## Engineering case study

Read the [engineering case study](docs/case-study.md) for the reasoning behind Team ID identity, independently stored decisions, the payment gate, reviewed email digests, uncertain-attempt handling and half-hour timeline collision safeguards.

## Structure

```text
src/core.js                Pure validation, workflow, email and schedule logic
apps-script/Code.gs        Sandbox-only Google Sheets UI and adapter
apps-script/appsscript.json
fixtures/                  Fully synthetic data
tests/core.test.js         Automated scenario and safety tests
tools/                     Demo, Sheets bundle, synthetic preview generation
docs/                      Architecture, deployment and privacy notes
.github/workflows/test.yml  Offline test workflow
```

## Engineering decisions

- **Stable identity:** Team IDs are the join key; display names and domains are validated rather than treated as identity.
- **Snapshot safety:** Validate a candidate dataset before committing a new snapshot pointer. Prior snapshots remain available in the sandbox.
- **Manual gates:** Data import cannot silently mark a team selected, promoted, paid or withdrawn.
- **Communication safety:** A reviewed digest binds the draft to the exact batch. The send policy checks the sender and quota, persists an attempt before delivery, and stops on uncertain outcomes.
- **Calendar boundaries:** A time interval is half-open: an event ending when another starts does not conflict. Multi-column events and overnight periods are covered.
- **Separation of responsibilities:** Pure workflow functions can run and be tested without Google services; the Apps Script adapter is a thin integration layer.

Read [the design and deployment notes](docs/engineering.md) for the differences between the reference variant and the live system.

## Verification

The offline suite uses the Node test runner and injected, in-memory email delivery. The mock delivery test never contacts a mail server. Build and demo commands can run entirely offline. No production workbook was changed while preparing this project.

## Publication

This candidate is prepared for private review. Confirm institutional ownership and a suitable license before making it public. Never add real exports, access tokens, production workbook identifiers, private contacts, sponsor redemption links or participant presentations to the repository.
