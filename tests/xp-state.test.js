const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const helper = path.join(__dirname, '..', 'plugins/xp/skills/xp-run/scripts/state.cjs');

function project(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xp-state-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'work tree');
  execFileSync('git', ['init', '-q', '--separate-git-dir', path.join(root, 'metadata'), cwd]);
  function call(command, ...args) {
    const input = command === 'save' ? JSON.stringify(args.shift()) : undefined;
    const result = spawnSync(process.execPath, [helper, command, ...args], { cwd, input, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
    if (result.stdout) return JSON.parse(result.stdout);
  }
  return { cwd, call };
}

test('kickoff, issues, epic and report compact only after saving an idle continuation', (t) => {
  const { call, cwd } = project(t);
  assert.equal(call('status'), null);
  call('start', 'org/repo', 'milestone:7');
  const kickoff = { pr: 31, epics: [8], packets: ['#8-comment'] };
  assert.equal(call('save', { kickoff, next: 'wait' }), undefined);
  assert.deepEqual(call('status').kickoff, kickoff);
  const select = call('save', { kickoff: { ...kickoff, merged: true }, next: 'select', active: null });
  assert.equal(select.compact, true);
  assert.equal(select.next, 'select');
  assert.match(select.handoff, /xp-run.*status/);
  assert.doesNotMatch(select.handoff, /org\/repo|milestone:7|#8-comment/);
  const active = { issue: 12, pr: 32, head: 'abc', round: 1 };
  for (const next of ['build', 'review', 'fix', 'merge']) {
    assert.equal(call('save', { active, next }), undefined);
    assert.deepEqual(call('status').active, active);
  }
  const merged = { issue: 12, pr: 32, status: 'merged', epicClosed: 8, release: 7 };
  assert.deepEqual(call('save', { result: merged, next: 'select', active: null }), select);
  const closed = { issue: 13, status: 'closed' };
  assert.deepEqual(call('save', { result: closed, next: 'select', active: null }), select);
  const parked = { issue: 14, status: 'parked', reason: 'red default branch repair' };
  assert.deepEqual(call('save', { result: parked, next: 'retro', active: null }), { ...select, next: 'retro' });
  assert.equal(call('status').next, 'retro');
  const gates = ['#14-comment', 'milestone:7', '#8-retro'];
  call('save', { next: 'report', gates, retro: '#8-retro' });
  assert.deepEqual(call('save', { next: 'done' }), { compact: true, next: 'done', handoff: null });
  assert.deepEqual(call('report').results, [merged, closed, parked]);
  assert.deepEqual(call('report').gates, gates);
  assert.equal(call('status').results, undefined);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' }), '');
  call('start', 'org/repo', 'milestone:9');
  assert.deepEqual(call('report').results, []);
  assert.deepEqual(call('report').gates, []);
});

test('a rejected transition leaves unfinished work and retry counts resumable', (t) => {
  const { call } = project(t);
  call('start', 'org/repo', 'epic:8');
  const active = { issue: 12, round: 2, failedChecks: { test: 2 } };
  call('save', { next: 'fix', active });
  assert.throws(() => call('start', 'org/repo', 'ready'), /Unfinished run/);
  assert.throws(() => call('save', { next: 'done' }), /Invalid continuation/);
  assert.throws(() => call('save', { active: null, next: 'select', result: { status: 'merged' } }), /issue number/);
  assert.deepEqual(call('status'), { repo: 'org/repo', scope: 'epic:8', next: 'fix', active, kickoff: null });
});

test('replay updates one outcome and one attempt without losing exceptions or inventing usage', (t) => {
  const { call } = project(t);
  call('start', 'org/repo', 'ready');
  const event = { id: '12-review-1', worker: 'review', issue: 12 };
  call('save', { event: { ...event, gap: 'PR #32 missing edge case' }, result: { issue: 12, status: 'parked' } });
  assert.equal(call('retro').usage.measured, 0);
  const patch = { event: { ...event, tokens: 100 }, result: { issue: 12, status: 'merged', pr: 32 } };
  call('save', patch);
  call('save', patch);
  call('save', { event: { ...event, id: '12-review-2' } });
  call('save', { event: { id: '12-fix-1', issue: 12, worker: 'fix', tokens: 75, failedChecks: 1 } });
  call('save', { event: { id: 'select-1', worker: 'select', tokens: 10 } });
  assert.deepEqual(call('report').results, [patch.result]);
  assert.deepEqual(call('retro'), {
    reviews: { 12: 2 },
    exceptions: [{ worker: 'review', issue: 12, gap: 'PR #32 missing edge case' }, { worker: 'fix', issue: 12, failedChecks: 1 }],
    usage: { measured: 3, attempts: 4, byWorker: { review: 100, fix: 75, select: 10 }, byIssue: { 12: 175 } },
  });
});
