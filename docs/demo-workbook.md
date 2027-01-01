# Interactive Google Sheets demo

The owner-review workbook **LOOP Ops — Synthetic Demo** is a separate, private, native Google Sheet. It was created from the repository fixtures and the generated batch specification, not copied from the event's actual spreadsheets. It contains 17 tabs with formulas and native dropdowns. No Apps Script authorization, email sender or Drive-download permission is needed to try the demo. The hosted Apps Script adapter in this repository remains a separate sandbox-build option.

The workbook is private during review. Its link is provided to the repository owner separately, so a future public README does not accidentally disclose an account-specific file ID. Before sharing with recruiters, the owner can grant view-only access to the **synthetic demo** and let interested viewers make their own copies. They should never share the actual hackathon workbooks.

## Walkthrough

Open START HERE, then LIVE ANALYTICS. The baseline fixture has 6 registered teams, 13 participants, 5 complete teams, 5 submitted presentations, 4 eligible shortlisted teams, 2 selected teams, 1 waitlisted team, 1 paid finalist team and 3 finalist members.

| Try this | Expected behavior |
| --- | --- |
| Set DEMO-002's Payment to Paid in DECISIONS. | It appears in FINALISTS; its two registration members become finalist members. |
| Set DEMO-003's Waitlist status to Promoted, with Evaluation = Waitlist. Set Payment to Paid. | It moves to TOP 50 and FINALISTS, and leaves WAITLIST. |
| Select Agritech in EMAIL PREVIEW, with Group = Shortlisted. | Only the two Agritech recipient previews appear. Addresses use example.invalid; no delivery occurs. |
| Move EV-03-1's From slot from 17 to 16 in TIMELINE INPUT. | Both conflicting Main Event assignments show CONFLICT. The timeline shows every overlapping title. |
| Change Certificate artwork to Completed in ORGANIZER. | Pending design count falls from 1 to 0. |

Restore each edited field after experimenting, or make a new copy. All results are formula-driven and illustrative; this demonstration does not implement the live system's reviewed-send mechanism, Drive downloads or protected data.

## Verified native workbook

On 1 January 2027, these interactions were exercised in the new synthetic Google Sheet:

- Payment confirmation and explicit waitlist promotion together produced 3 finalist teams, 7 finalist member rows and 0 remaining waitlisted teams.
- Domain-scoped email preview returned exactly the two expected Agritech teams.
- The overlapping timeline assignment correctly flagged both affected rows, then returned all 8 assignments to OK when restored.
- The organizer metric responded to a completed design.
- All inputs were restored to the original baseline: 1 finalist team, 3 finalist members, 4 shortlisted email previews, 1 pending design and 2 data-quality flags.
- A bounded read of 1,174 populated or formula cells across all 17 tabs reported zero spreadsheet formula errors.

No live event sheet, real data, email, presentation file or payment was changed or accessed for this test.

## Recreate the demo

The pure builder emits portable request arrays using the repository's synthetic fixtures. Run this locally:

```sh
node tools/build-demo-spec.js > demo-spec.json
```

The result contains `create` (17 add-sheet requests) and `write` (formatting, validation, values and formulas). These are Google Sheets v4 `spreadsheets.batchUpdate` request objects. The fixed numeric sheet IDs are demo-only placeholder IDs scoped to a **new empty spreadsheet**, not live workbook identifiers.

To recreate in your own account:

1. Create a new private, empty Google spreadsheet.
2. Use a Sheets API client with your own approved credentials to submit the `create` request array.
3. Submit the `write` requests in order in manageable chunks. When dividing a large `updateCells` request, preserve its start row/column indices. Do not reorder merges, validation and cell writes.
4. Remove the original blank starter tab once the 17 new tabs are present.
5. Check baseline metrics, exercise the sample decisions above, and restore the fixtures.

The builder never calls an API itself. Do not run these construction requests on an existing production spreadsheet. The demo uses prepared input rows; extend ranges and formulas together when adding larger data volumes. The reference engine's separate benchmark tests larger in-memory datasets.
