'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const merge = path.join(__dirname, '../plugins/xp/skills/xp-ship/scripts/merge.cjs');
const release = path.join(__dirname, '../plugins/xp/skills/xp-ship/scripts/release.cjs');
const { assess } = require(merge);
const { render } = require(release);
const sha = 'a'.repeat(40);
function evidence() {
  return { policy: 'agent', mode: 'autopilot', head: sha, localHead: sha, prHead: sha,
    localChecks: { head: sha, passed: true }, review: { head: sha, verdict: `APPROVE ${sha}`, independent: true },
    diff: { head: sha, complete: true, total: 1, pages: [[{ filename: 'src/a', status: 'modified' }]] }, protectedPaths: ['secret/**'],
    ci: { head: sha, expectedEstablished: true, complete: true, expected: ['test'], checks: [{ name: 'test', head: sha, conclusion: 'success' }] } };
}
function cli(file, input) { return spawnSync(process.execPath, [file], { input: JSON.stringify(input), encoding: 'utf8' }); }

test('only current complete evidence permits agent merge and CLI agrees', () => {
  const e = evidence();
  assert.equal(assess(e).route, 'merge');
  assert.deepEqual(JSON.parse(cli(merge, e).stdout), assess(e));
  for (const change of [x => x.prHead = 'b'.repeat(40), x => x.localChecks.head = 'old', x => x.review.independent = false, x => x.ci.head = 'old']) {
    const x = evidence(); change(x); assert.equal(assess(x).route, 'check');
  }
  e.policy = 'human'; e.approved = true;
  assert.equal(assess(e).route, 'park');
});

test('protected paths cover both sides of paginated renames and incomplete diff parks', () => {
  const e = evidence();
  e.diff = { head: sha, complete: true, total: 2, pages: [[{ filename: 'src/a', status: 'modified' }], [{ filename: 'public/a', previous_filename: 'secret/nested/a', status: 'renamed' }]] };
  assert.equal(assess(e).path, 'secret/nested/a');
  e.mode = 'interview'; assert.equal(assess(e).route, 'merge');
  e.diff.total = 3; assert.equal(assess(e).route, 'park');
  e.diff.total = 2; delete e.diff.pages[1][0].previous_filename; assert.equal(assess(e).route, 'park');
});

test('a pre-approval covers only its issue, exact paths and named packages, and replaces no other gate', () => {
  const approved = () => {
    const e = evidence();
    e.protectedPaths = ['**/package.json', '**/package-lock.json', '.github/'];
    e.diff.total = 2;
    e.diff.pages = [[{ filename: 'package.json', status: 'modified' }, { filename: 'package-lock.json', status: 'modified' }]];
    return Object.assign(e, { issue: 12, newPackages: ['papaparse'],
      approval: { issue: 12, ref: '#12-reply', paths: ['package.json', 'package-lock.json'], packages: ['papaparse'] } });
  };
  assert.equal(assess(approved()).route, 'merge');
  for (const change of [
    x => delete x.approval, x => x.approval.issue = 13, x => delete x.issue, x => x.approval.ref = '',
    x => x.approval.paths = ['package.json'], x => x.approval.paths = ['**'], x => delete x.approval.packages,
    x => delete x.newPackages, x => x.newPackages.push('left-pad'),
    x => { x.diff.total = 3; x.diff.pages[0].push({ filename: '.github/workflows/ci.yml', status: 'modified' }); },
    x => { x.diff.pages[0][0] = { filename: 'package.json', previous_filename: 'old/package.json', status: 'renamed' }; },
    x => x.policy = 'human',
  ]) {
    const e = approved(); change(e); assert.equal(assess(e).route, 'park', String(change));
  }
  const failing = approved(); failing.ci.checks[0].conclusion = 'failure'; assert.equal(assess(failing).route, 'fix');
  const stale = approved(); stale.review.head = 'old'; assert.equal(assess(stale).route, 'check');
});

test('missing, failed, unknown, duplicate, pending and unestablished CI never merge', () => {
  for (const state of ['failure', 'cancelled', 'timed_out', 'neutral', 'skipped']) {
    const e = evidence(); e.ci.checks[0].conclusion = state;
    assert.equal(assess(e).route, 'fix', state);
    e.attempts = { test: 3 }; assert.equal(assess(e).route, 'park');
  }
  const e = evidence(); e.ci.checks[0].conclusion = 'pending'; assert.equal(assess(e).route, 'check');
  e.ci.checks = []; assert.equal(assess(e).route, 'fix');
  e.ci.expectedEstablished = false; assert.equal(assess(e).route, 'park');
  const d = evidence(); d.ci.checks.push({ ...d.ci.checks[0] }); assert.equal(assess(d).route, 'fix');
  const u = evidence(); u.ci.checks.push({ name: 'extra', head: sha, conclusion: 'failure' }); assert.equal(assess(u).route, 'park');
});

test('skip needs current verified policy and every other expected check successful', () => {
  const e = evidence(); e.ci.expected.push('docs'); e.ci.checks.push({ name: 'docs', head: sha, conclusion: 'skipped' });
  const rule = { check: 'docs', policyRef: 'AGENTS.md#merging', condition: 'no docs changed', verifiedHead: sha, diffEvidence: 'diff at head', ciEvidence: 'job if and test result', requires: ['test'] };
  assert.equal(assess(e).route, 'fix');
  e.ci.skipPolicies = [rule]; assert.equal(assess(e).route, 'merge');
  rule.verifiedHead = 'old'; assert.equal(assess(e).route, 'fix');
  rule.verifiedHead = sha; e.ci.checks[0].conclusion = 'failure'; assert.notEqual(assess(e).route, 'merge');
});

test('release notes use all pages and stable grouping without GitHub writes', () => {
  const issues = { complete: true, pages: [[{ number: 9, title: 'Bug', labels: [{ name: 'type:bug' }] }], [{ number: 3, title: 'Feature', labels: [{ name: 'type:feature' }] }, { number: 4, title: 'Chore', labels: [] }]] };
  const expected = '## Features\n- Feature (#3)\n\n## Fixes\n- Bug (#9)\n\n## Other\n- Chore (#4)';
  assert.equal(render(issues), expected);
  assert.equal(cli(release, issues).stdout, expected + '\n');
  assert.throws(() => render({ ...issues, complete: false }));
  assert.throws(() => render([issues.pages[0][0], issues.pages[0][0]]));
});
