'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalize } = require('../plugins/xp/skills/xp-issues/scripts/issues.cjs');
const { graph } = require('../plugins/xp/skills/xp-issues/scripts/graph.cjs');

const issue = (number, extra = {}) => ({ number, state: 'open', labels: ['type:feature', 'status:ready', 'prio:p1'], ...extra });
const preflight = (issues, extra = {}) => graph(normalize({ issues, ...extra }, true));

test('closed dependencies are satisfied and independent work is listed', () => {
  const result = preflight([issue(2, { dependencies: [3] }), issue(1), issue(3, { state: 'closed' })]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.scoped, [1, 2]);
  assert.deepEqual(result.executable, [1, 2]);
});

test('cross-scope blockers, missing IDs and intersections fail closed', () => {
  const result = preflight([issue(1, { milestone: { number: 7 }, dependencies: [2, 9] }), issue(2, { milestone: { number: 8 } })], { scope: { issues: [1, 2, 10], milestone: 7 } });
  assert.equal(result.ok, false);
  assert.deepEqual(result.scoped, [1]);
  assert.deepEqual(result.crossScope, [{ issue: 1, dependency: 2 }]);
  assert.deepEqual(result.missing, [{ issue: null, dependency: 10 }, { issue: 1, dependency: 9 }]);
  assert.deepEqual(result.executable, []);
  assert.equal(preflight([]).empty, true);
  assert.equal(preflight([]).ok, false);
});

test('reports cycles, self-dependencies and priority inversions deterministically', () => {
  const result = preflight([
    issue(3, { dependencies: [3] }),
    issue(2, { dependencies: [1], labels: ['type:feature', 'status:ready', 'prio:p3'] }),
    issue(1, { dependencies: [2], labels: ['type:bug', 'status:ready', 'prio:p0'] }),
  ]);
  assert.deepEqual(result.cycles, [[1, 2], [3]]);
  assert.deepEqual(result.inversions, [{ issue: 1, dependency: 2 }]);
  assert.equal(result.ok, false);
});

test('propagates custom human gates but does not gate an epic on its own kickoff decision', () => {
  const result = preflight([
    issue(1, { dependencies: [2] }), issue(2, { dependencies: [3] }),
    issue(3, { labels: ['type:feature', 'status:ready', 'prio:p1', 'human'] }),
    issue(4, { labels: ['type:epic', 'status:ready', 'prio:p1', 'human'] }),
    issue(5, { dependencies: [4] }), issue(6),
  ], { labels: { decision: 'human' } });
  assert.deepEqual(result.gates, [{ issue: 1, blockers: [3] }, { issue: 2, blockers: [3] }, { issue: 3, blockers: [3] }, { issue: 5, blockers: [4] }]);
  assert.deepEqual(result.executable, [6]);
  assert.equal(result.ok, false);
  assert.equal(preflight([issue(4, { labels: ['type:epic', 'status:ready', 'prio:p1', 'human'] })], { labels: { decision: 'human' } }).ok, true);
});

test('foreign, unknown and opaque blockers fail closed without confusing same-number local records', () => {
  const result = preflight([
    issue(1, { blocked: true, dependencyIssues: [{ local: false, repo: 'other/repo', number: 2, state: 'open' }] }),
    issue(2),
    issue(3, { blocked: true }),
    issue(4, { dependencyIncomplete: true, dependencyIssues: [{ local: null, repo: null, number: null, state: null }] }),
    issue(5, { dependencyIssues: [{ local: false, repo: 'other/repo', number: 7, state: 'closed' }] }),
  ]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.incomplete, [3, 4]);
  assert.deepEqual(result.external, [{ issue: 1, repo: 'other/repo', number: 2, state: 'open' }, { issue: 4, repo: null, number: null, state: null }]);
  assert.deepEqual(result.executable, [2, 5]);
});

test('unknown scoped issue state fails closed alongside otherwise executable work', () => {
  const result = preflight([issue(1), issue(2, { state: 'unknown' })]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.invalid, [2]);
  assert.deepEqual(result.executable, [1]);
});

test('a predecessor changing state during collection requires a fresh snapshot', () => {
  const result = preflight([
    issue(1, { blocked: true, dependencies: [2], dependencyIssues: [{ local: true, repo: 'owner/repo', number: 2, state: 'open' }] }),
    issue(2, { state: 'closed' }),
  ]);
  assert.equal(result.ok, false);
  assert.deepEqual(result.incomplete, [1]);
  assert.deepEqual(result.executable, []);
});

test('known local blocked-by records are dependencies, not opaque blockers', () => {
  const result = preflight([issue(1, { blocked: true, dependencies: [2], dependencyIssues: [{ local: true, repo: 'owner/repo', number: 2, state: 'open' }] }), issue(2)]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.incomplete, []);
  assert.deepEqual(result.executable, [2]);
});
