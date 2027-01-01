# Portable engine benchmark

The goal is to check whether the workflow engine can process larger synthetic registration snapshots while retaining stage decisions and avoiding duplicate archive operations. This benchmark measures **in-memory JavaScript only**, not the live hackathon spreadsheet.

## Reproduce

From the repository root, using Node.js 20 or later:

```sh
node --test tests/benchmark.test.js
node tools/benchmark.js --output docs/benchmark-results.json
```

No dependencies, network requests, real participant records, Google credentials, or Google services are required. The output is a JSON file with raw timing samples, dataset counts, runtime details and integrity checks. Use a different output filename to preserve the captured run.

## Workload

Both datasets are deterministic, with 3–5 members per team and unique synthetic team IDs. The generated registration CSV contains quoted team and institute names; the submission CSV includes draft and missing-file cases, mismatched team names and domains, and valid PDF/PPTX plans. All email addresses and URLs use reserved example domains. Existing stage decisions include disqualified, withdrawn, selected, waitlisted, promoted and paid teams.

| Verified count | 1,000 teams | 5,000 teams |
|---|---:|---:|
| Participant rows | 3,999 | 19,999 |
| Complete registrations | 950 | 4,750 |
| Incomplete registrations | 50 | 250 |
| Submitted teams | 900 | 4,500 |
| Flagged submissions | 200 | 1,000 |
| Eligible shortlisted | 450 | 2,250 |
| Selected/promoted | 300 | 1,500 |
| Waitlisted | 100 | 500 |
| Paid finalists | 150 | 750 |
| Pending payments among selected/promoted | 150 | 750 |
| Planned archive files | 1,000 | 5,000 |

Before collecting timings, the harness verifies exact expected metrics, stable finalist IDs after reversing both CSV row lists, unchanged decisions, decision retention when a paid team temporarily disappears from a snapshot and later returns, and the uniqueness of finalist members. Archive checks verify unique team-and-format keys, identical planning for duplicate rows, no new operations on replay against an existing index, and a conflict requiring manual review when a source URL changes. These checks are outside the timed region.

## Timing method

- 3 untimed warmups and 21 timed calls per operation and workload.
- Wall-clock measurements with Node's monotonic `performance.now()`; no artificial GC control or concurrency.
- Median and nearest-rank P95 reported in milliseconds; raw samples are retained.
- Fixture generation, file I/O and integrity assertions are not timed.
- Each operation is measured independently, in the order listed below. CSV parsing, standalone row validation and the pipeline are distinct measurements. The pipeline already includes row validation, so the validation time should not be added again.
- The archive replay input includes every submission twice (2,000 / 10,000 rows), with a prebuilt index of already-planned files.

## Captured results

**Runtime:** Node.js v24.24.0, Linux x64, AMD EPYC 9V74 80-Core Processor model. Nine logical CPUs were visible and nine available to Node in this environment; measured operations are single-threaded JavaScript. Container CPU/memory limits could not be read from the cgroup v2 paths, and dedicated CPU time is not guaranteed.

| Operation | 1,000 median (ms) | 1,000 P95 (ms) | 5,000 median (ms) | 5,000 P95 (ms) |
|---|---:|---:|---:|---:|
| CSV parsing, both exports | 39.105 | 67.872 | 273.484 | 424.991 |
| Row validation, both parsed exports | 7.972 | 15.498 | 47.601 | 76.936 |
| Sync pipeline, parsed rows + existing decisions | 9.890 | 25.204 | 63.883 | 145.346 |
| Resync after reversing row order | 8.745 | 18.993 | 77.360 | 90.620 |
| Initial archive planning | 1.303 | 5.408 | 6.668 | 28.217 |
| Archive deduplication on duplicate replay | 0.638 | 2.188 | 3.415 | 19.598 |

Source: [captured benchmark JSON, including all samples](benchmark-results.json).

## Interpretation and limitations

On this run, median pipeline time was approximately 64 ms for 5,000 teams and 19,999 participants, and median CSV parsing was approximately 273 ms. These are engine measurements, not verified end-to-end timings.

The measurements do not include spreadsheet reads/writes, Google Apps Script startup, lock contention, Drive/Mail APIs, downloads/uploads, conversion or API quotas. Archive planning creates metadata only; it neither fetches nor writes files. The data and decisions are synthetic, not actual registrations or results. Timings can vary with CPU availability, runtime versions, garbage collection and host contention; the results do not establish production throughput, latency guarantees or capacity limits.
