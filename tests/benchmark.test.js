'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {prepare, benchmark, quantile} = require('../tools/benchmark');

test('synthetic workload preserves decisions and archive integrity at realistic scale', () => {
  for (const size of [1000, 5000]) {
    const {input, state, archive} = prepare(size);
    assert.equal(state.metrics.registeredTeams, size);
    assert.equal(state.metrics.complete + state.metrics.incomplete, size);
    assert.equal(state.metrics.selected, state.metrics.paid + state.metrics.paymentPending);
    assert.equal(Object.keys(state.decisions).length, size);
    assert.equal(archive.files.length, size);
    assert.equal(input.expected.participants, Math.floor(size / 3) * 12 + (size % 3 === 2 ? 7 : size % 3 === 1 ? 3 : 0));
    assert.match(input.registrationCsv, /@example\.invalid/);
  }
});
test('benchmark emits finite samples and nearest-rank P95 without enforcing speed thresholds', () => {
  assert.equal(quantile([1,2,3,4,5], .95), 5);
  assert.equal(quantile(Array.from({length: 20}, (_, i) => i + 1), .95), 19);
  const result = benchmark({warmups: 1, repeats: 3, sizes: [20]});
  assert.equal(result.workloads.length, 1);
  for (const timings of Object.values(result.workloads[0].timings)) {
    assert.equal(timings.samples_ms.length, 3);
    assert(timings.samples_ms.every(n => Number.isFinite(n) && n >= 0));
    assert(timings.p95_ms >= timings.median_ms);
  }
});
