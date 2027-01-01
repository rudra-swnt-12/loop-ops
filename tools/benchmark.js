'use strict';

// Portable CPU-only benchmark; all inputs are generated locally and synthetic.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {performance} = require('node:perf_hooks');
const core = require('../src/core');

const csv = (header, rows) => [header, ...rows].map(row => row.map(field => {
  const value = String(field ?? '');
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}).join(',')).join('\r\n') + '\r\n';

function dataset(teams) {
  assert(Number.isInteger(teams) && teams > 0 && teams % 20 === 0, 'team count must be a positive multiple of 20');
  const registrations = [], submissions = [], decisions = {};
  let participants = 0, finalistMembers = 0;
  for (let i = 0; i < teams; i++) {
    const group = i % 20;
    const id = 'BENCH-' + String(i).padStart(6, '0');
    const domain = core.DOMAINS[i % core.DOMAINS.length];
    const name = 'Synthetic Team "' + i + '"';
    const members = 3 + i % 3;
    participants += members;
    if ([6, 9, 16].includes(group)) finalistMembers += members;
    for (let m = 0; m < members; m++) {
      registrations.push([id, name, 'Synthetic Institute, ' + i % 37, domain,
        'Synthetic Member ' + i + '-' + m, 'team' + i + '.member' + m + '@example.invalid',
        '+990' + String(i * 5 + m).padStart(9, '0'), m === 0 ? 'Yes' : 'No',
        group === 0 && m === members - 1 ? 'Pending' : 'Complete']);
    }
    const status = group === 1 ? 'Draft' : group === 2 ? 'Not Submitted' : 'Submitted';
    const url = 'https://example.invalid/' + id;
    submissions.push([id, group === 4 ? name + ' mismatch' : name,
      group === 5 ? core.DOMAINS[(i + 1) % core.DOMAINS.length] : domain, status,
      status === 'Submitted' ? 'Synthetic title, ' + i : '',
      status === 'Submitted' && group !== 3 ? url + '.pdf' : '',
      [6, 9, 16].includes(group) ? url + '.pptx' : '']);
    decisions[id] = {
      shortlist: group === 15 ? 'No' : [14, 19].includes(group) ? 'Pending' : 'Yes',
      evaluation: [6, 7, 10, 12, 16].includes(group) ? 'Selected' :
        [8, 9, 11, 17, 18].includes(group) ? 'Waitlist' : group === 13 ? 'Not Selected' : 'Pending',
      waitlist: [9, 18].includes(group) ? 'Promoted' : group === 11 ? 'Withdrawn' : 'Waitlist',
      payment: [6, 9, 10, 11, 16].includes(group) ? 'Paid' : 'Pending',
      withdrawn: group === 10
    };
  }
  const unit = teams / 20;
  return {
    registrationCsv: csv(core.REG_HEADER, registrations),
    submissionCsv: csv(core.SUB_HEADER, submissions),
    decisions,
    expected: {
      registeredTeams: teams, participants, complete: unit * 19, incomplete: unit,
      submitted: unit * 18, shortlisted: unit * 9, selected: unit * 6,
      waitlisted: unit * 2, paid: unit * 3, paymentPending: unit * 3,
      finalistMembers, flagged: unit * 4
    },
    expectedArchiveFiles: teams
  };
}

function prepare(teams) {
  const input = dataset(teams);
  const rows = [
    core.parseCsv(input.registrationCsv, core.REG_HEADER),
    core.parseCsv(input.submissionCsv, core.SUB_HEADER)
  ];
  const state = core.pipeline(...rows, input.decisions);
  const reordered = rows.map(list => [...list].reverse());
  const resynced = core.pipeline(...reordered, state.decisions);
  const archive = core.archivePlan(state.submissions);
  const existing = Object.fromEntries(archive.files.map(file => [file.key, file]));
  const replay = [...state.submissions, ...state.submissions];
  assert.deepEqual(state.metrics, input.expected);
  assert.deepEqual(resynced.metrics, input.expected);
  assert.deepEqual(resynced.decisions, input.decisions);
  const paidIds = state.finalists.map(t => t.team_id).sort();
  assert.deepEqual(resynced.finalists.map(t => t.team_id).sort(), paidIds);
  assert.equal(state.finalists.every(t => !t.decision.withdrawn && t.decision.payment === 'Paid'), true);
  assert.equal(new Set(state.finalistMembers.map(m => m.email)).size, input.expected.finalistMembers);
  for (const name of ['evaluation', 'top50', 'waitlist']) {
    assert.deepEqual(resynced[name].map(t => t.team_id).sort(), state[name].map(t => t.team_id).sort());
  }
  // A temporary omission must not erase its decision; restore it on the following sync.
  const omitted = paidIds[0];
  const absent = core.pipeline(...rows.map(list => list.filter(r => r.team_id !== omitted)), state.decisions);
  assert.deepEqual(absent.decisions[omitted], input.decisions[omitted]);
  assert.deepEqual(core.pipeline(...rows, absent.decisions).metrics, input.expected);
  assert.equal(archive.files.length, input.expectedArchiveFiles);
  assert.equal(new Set(archive.files.map(f => f.key)).size, input.expectedArchiveFiles);
  assert.equal(archive.conflicts.length, 0);
  assert.deepEqual(core.archivePlan(replay), archive);
  assert.deepEqual(core.archivePlan(replay, existing), {files: [], conflicts: []});
  const changed = {...state.submissions.find(t => t.pdf_url), pdf_url: 'https://example.invalid/changed.pdf'};
  assert.deepEqual(core.archivePlan([changed], existing),
    {files: [], conflicts: [{key: changed.team_id + ':pdf', reason: 'source_changed_review_required'}]});
  return {input, rows, state, reordered, archive, existing, replay};
}

function quantile(sorted, fraction) {
  return sorted[Math.ceil(sorted.length * fraction) - 1];
}

function measure(fn, warmups, repeats) {
  for (let i = 0; i < warmups; i++) fn();
  const samples = [];
  for (let i = 0; i < repeats; i++) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  const sorted = [...samples].sort((a,b) => a-b);
  const mid = Math.floor(repeats / 2);
  const median = repeats % 2 ? sorted[mid] : (sorted[mid-1] + sorted[mid]) / 2;
  const round = n => Number(n.toFixed(3));
  return {median_ms: round(median), p95_ms: round(quantile(sorted, .95)), samples_ms: samples.map(round)};
}

function limits() {
  // Linux containers can expose host CPU counts despite having a smaller scheduling quota.
  const read = file => { try { return fs.readFileSync(file, 'utf8').trim(); } catch { return null; } };
  return {logical_cpus_visible: os.cpus().length, available_parallelism: os.availableParallelism(),
    cpu_model: os.cpus()[0]?.model ?? null, linux_cgroup_cpu_max: read('/sys/fs/cgroup/cpu.max'),
    linux_cgroup_memory_max_bytes: read('/sys/fs/cgroup/memory.max')};
}

function benchmark({warmups = 3, repeats = 21, sizes = [1000, 5000]} = {}) {
  assert(Number.isInteger(warmups) && warmups >= 0);
  assert(Number.isInteger(repeats) && repeats >= 1);
  const workloads = sizes.map(teams => {
    const {input, rows, state, reordered, existing, replay} = prepare(teams);
    const operations = {
      csv_parse: () => [core.parseCsv(input.registrationCsv, core.REG_HEADER), core.parseCsv(input.submissionCsv, core.SUB_HEADER)],
      row_validation: () => [core.registrations(rows[0]), core.submissions(rows[1])],
      sync_pipeline: () => core.pipeline(...rows, input.decisions),
      resync_reordered: () => core.pipeline(...reordered, state.decisions),
      archive_plan: () => core.archivePlan(state.submissions),
      archive_dedup_replay: () => core.archivePlan(replay, existing)
    };
    return {teams, participants: input.expected.participants, input_bytes: {
      registrations: Buffer.byteLength(input.registrationCsv), submissions: Buffer.byteLength(input.submissionCsv)
    }, verified_metrics: state.metrics, verified_archive_files: input.expectedArchiveFiles,
      archive_replay_submission_rows: replay.length, timings: Object.fromEntries(Object.entries(operations)
        .map(([key, fn]) => [key, measure(fn, warmups, repeats)]))};
  });
  return {schema_version: 1, node: process.version, platform: process.platform, arch: process.arch,
    hardware: limits(), warmup_runs_per_operation: warmups, measured_runs_per_operation: repeats,
    percentile_method: 'nearest-rank P95; median averages two middle samples for even repeat counts',
    inputs: 'deterministic synthetic fixture; no production data or Google services', workloads};
}

if (require.main === module) {
  const args = process.argv.slice(2);
  assert(args.length === 0 || (args.length === 2 && args[0] === '--output'), 'Usage: node tools/benchmark.js [--output FILE]');
  const result = benchmark();
  const json = JSON.stringify(result, null, 2) + '\n';
  if (args.length) fs.writeFileSync(path.resolve(args[1]), json);
  process.stdout.write(json);
}
module.exports = {dataset, prepare, benchmark, quantile};
