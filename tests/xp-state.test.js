const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkpoint } = require('../plugins/xp/skills/xp-run/scripts/state.cjs');
const { select } = require('../plugins/xp/skills/xp-issues/scripts/issues.cjs');
const { assess } = require('../plugins/xp/skills/xp-ship/scripts/merge.cjs');

const helper = path.resolve(__dirname, '../plugins/xp/skills/xp-run/scripts/state.cjs');
const head = 'a'.repeat(40);
function workspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xp-state-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

// Every call reloads the durable state; no in-memory history is needed for a new worker.
function run(t, config = {}, scope = 'milestone:7') {
  const dir = workspace(t);
  const call = (command, args, data) => checkpoint(dir, command, args, data);
  const { runId } = call('start', ['org/repo', scope, JSON.stringify(config)]);
  const status = () => call('status');
  const claim = host => call('claim', [runId, String(status().revision), host]);
  const finish = (ticket, data) => call('finish', [runId, ticket], data);
  const recover = data => call('recover', [runId, String(status().revision)], data);
  function step(worker, data) {
    const dispatch = claim();
    assert.equal(dispatch.worker, worker);
    return finish(dispatch.ticket, data);
  }
  return { dir, call, runId, status, claim, finish, recover, step };
}
const issue = number => ({ number, state: 'open', labels: ['type:feature', 'prio:p1', 'status:ready'] });
const choose = issues => select({ issues, currentUser: 'me', defaultBranch: { red: false } });
function evidence(filename) {
  return {
    policy: 'agent', mode: 'autopilot', head, localHead: head, prHead: head,
    localChecks: { head, passed: true }, review: { head, independent: true, verdict: `APPROVE ${head}` },
    protectedPaths: ['.github/', 'deploy/', '**/package.json'],
    diff: { head, complete: true, total: 1, pages: [[{ filename, status: 'modified' }]] },
    ci: { head, expectedEstablished: true, complete: true, expected: ['test'], checks: [{ name: 'test', head, conclusion: 'success' }] },
  };
}
function reviewed(r, issues) {
  const choice = choose(issues);
  const pr = choice.issue + 100;
  r.step('select', choice);
  r.step('build', { route: 'checked', head, pr, tokens: 100 });
  r.step('review', { route: 'approve', head, tokens: 40 });
  return pr;
}
function complete(r, gates = []) {
  r.step('select', { route: 'end' });
  r.step('retro', { route: 'report', link: 'retro#7' });
  return r.step('report', { route: 'done', gates });
}

test('three ready issues go through selection, checks, review, merge, cleanup and one report', t => {
  const r = run(t);
  const issues = [issue(3), issue(1), issue(2)];
  for (const n of [1, 2, 3]) {
    const pr = reviewed(r, issues);
    assert.equal(pr, 100 + n);
    assert.equal(assess(evidence('src/app.js')).route, 'merge');
    assert.equal(r.step('merge', { route: 'merged', head, pr }).compact, undefined);
    const boundary = r.step('cleanup', { route: 'merged', epicClosed: n === 3 ? 8 : undefined });
    assert.equal(boundary.compact, true);
    assert.match(boundary.handoff, /xp-run.*status/);
    issues.find(item => item.number === n).state = 'closed';
  }
  assert.equal(choose(issues).route, 'end');
  assert.equal(complete(r).handoff, null);
  const stats = r.call('retro');
  assert.deepEqual(stats.counts, { merged: 3, parked: 0, closed: 0 });
  assert.deepEqual(stats.usage, { measured: 6, attempts: 18, total: 420, byWorker: { build: 300, review: 120 }, byIssue: { 1: 140, 2: 140, 3: 140 } });
  assert.equal(r.call('report').results[2].epicClosed, 8);
  assert.throws(r.claim, /not dispatchable/);
});

test('protected PR parks, other work continues and ordered decisions survive a context switch and new run', t => {
  const r = run(t);
  const issues = [issue(12), issue(14)];
  reviewed(r, issues);
  for (const file of ['.github/workflows/test.yml', 'deploy/main.yml', 'app/package.json']) {
    assert.equal(assess(evidence(file)).route, 'park');
  }
  const gate = assess(evidence('.github/workflows/test.yml'));
  assert.equal(r.step('merge', gate).next, 'park');
  const parked = r.step('park', { route: 'parked', link: '#12-question', decision: 'human only #12' });
  assert.equal(parked.compact, true);
  assert.doesNotMatch(parked.handoff, /question|human only|org\/repo/);
  assert.equal(r.status().results, undefined);
  issues[0].labels.push('needs-human');
  r.step('select', choose(issues));
  assert.equal(r.status().active.issue, 14);
  r.step('build', { route: 'parked', link: '#14-question' });
  const gates = ['#14-question', '#12-question'];
  complete(r, gates);
  assert.deepEqual(r.call('report').gates, gates);
  assert.equal(r.call('retro').exceptions[0].decision, 'human only #12');
  const next = r.call('start', ['org/repo', 'ready']);
  assert.notEqual(next.runId, r.runId);
  assert.throws(r.claim, /stale run ID/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(r.dir, `${r.runId}.json`))).gates, gates);
  assert.deepEqual(r.call('report').gates, []);
});

test('interruption after GitHub merge routes only to cleanup and fences old workers and duplicate signals', t => {
  const r = run(t);
  const pr = reviewed(r, [issue(12)]);
  const lost = r.claim();
  assert.throws(() => r.recover({ route: 'cleanup', pr: 55, evidence: 'unrelated PR' }), /Wrong merged PR/);
  assert.equal(r.recover({ route: 'cleanup', pr, evidence: 'verified merged PR 112' }).next, 'cleanup');
  assert.throws(() => r.finish(lost.ticket, { route: 'merged', head }), /Stale/);
  const cleanup = r.claim();
  const result = { route: 'merged', release: 7 };
  assert.equal(r.finish(cleanup.ticket, result).compact, true);
  assert.throws(() => r.finish(cleanup.ticket, result), /completed worker/);
  const selection = r.claim();
  assert.throws(() => r.finish(selection.ticket, { route: 'build', issue: 12 }), /already recorded/);
  assert.equal(r.call('retro').counts.merged, 1);
});

test('a third negative review parks after two fixes, including across restart', t => {
  const r = run(t);
  r.step('select', choose([issue(2)]));
  for (let round = 0; round <= 2; round++) {
    const sha = String(round).repeat(40);
    r.step(round ? 'fix' : 'build', { route: 'checked', head: sha, pr: 4 });
    if (round === 1) {
      r.claim();
      assert.equal(r.recover({ route: 'resume', evidence: 'interrupted review' }).next, 'check');
      r.step('check', { route: 'checked', head: sha, pr: 4 });
    }
    const reply = r.step('review', { route: 'fix', findings: `#4-review-${round}`, head: sha });
    assert.equal(reply.next, round === 2 ? 'park' : 'fix');
  }
  assert.equal(r.status().active.round, 2);
  assert.equal(r.step('park', { route: 'parked', link: '#2-comment' }).next, 'select');
});

test('red default branch overrides scope and a parked repair goes directly to retro', t => {
  const r = run(t);
  const repair = { number: 9, labels: ['type:bug', 'prio:p0', 'status:ready'] };
  const route = select({ issues: [issue(2), repair], scope: { issues: [2] }, currentUser: 'me', defaultBranch: { red: true, fixIssue: 9 } });
  r.step('select', route);
  assert.equal(r.status().active.issue, 9);
  assert.equal(r.step('build', { route: 'parked', link: '#9-comment' }).next, 'retro');
  assert.equal(r.call('report').results[0].status, 'parked');
});

test('kickoff waits for evidence, then follows the same merge gates without closing the epic', t => {
  const r = run(t);
  r.step('select', { route: 'kickoff', issue: 8 });
  r.step('kickoff', { route: 'wait', pr: 31, kickoff: { packets: ['#8-packet'], epics: [8] } });
  assert.throws(r.claim, /not dispatchable/);
  assert.throws(() => r.recover({ route: 'answers' }), /evidence/);
  r.recover({ route: 'answers', evidence: '#8-human-reply' });
  const answer = r.claim();
  const advance = preflight => r.finish(answer.ticket, { route: 'check', preflight });
  const epic = { number: 8, labels: ['type:epic', 'prio:p1', 'status:refining', 'needs-human'], dependencies: [], milestone: { number: 7 } };
  const child = { ...issue(1), dependencies: [2], milestone: { number: 7 } };
  const preflight = { repo: 'org/repo', scope: { milestone: 7 }, issues: [epic, child] };
  assert.throws(() => advance(), /dependency snapshot/);
  assert.throws(() => advance({ ...preflight, scope: { milestone: 8 } }), /Wrong kickoff milestone/);
  assert.throws(() => advance(preflight), /dependency findings/);
  preflight.issues.push({ ...issue(2), dependencies: [1], milestone: { number: 7 } });
  assert.throws(() => advance(preflight), /dependency findings/);
  preflight.issues[2].dependencies = [];
  assert.throws(() => advance({ ...preflight, issues: preflight.issues.slice(1) }), /Missing kickoff epic/);
  assert.equal(advance(preflight).next, 'check');
  r.step('check', { route: 'checked', pr: 31, head });
  r.step('review', { route: 'approve', head });
  r.step('merge', { route: 'merged', head });
  const boundary = r.step('cleanup', { route: 'merged' });
  assert.equal(boundary.compact, true);
  assert.doesNotMatch(boundary.handoff, /#8-packet/);
  assert.equal(r.status().kickoff.answer, '#8-human-reply');
  assert.deepEqual(r.call('report').results, []);
});

test('a kickoff without open questions skips the wait only under the questions policy', t => {
  const epic = { number: 8, labels: ['type:epic', 'prio:p1', 'status:refining'], dependencies: [], milestone: { number: 7 } };
  const child = { ...issue(1), dependencies: [], milestone: { number: 7 } };
  const preflight = { repo: 'org/repo', scope: { milestone: 7 }, issues: [epic, child] };
  const outcome = { route: 'check', pr: 31, kickoff: { packets: ['#8-packet'], epics: [8] }, preflight };
  const kickoff = config => {
    const r = run(t, config);
    r.step('select', { route: 'kickoff', issue: 8 });
    const { ticket } = r.claim();
    return { r, submit: data => r.finish(ticket, data) };
  };
  for (const config of [{}, { kickoff: 'approve' }]) {
    assert.throws(() => kickoff(config).submit(outcome), /human approval/);
  }
  const { r, submit } = kickoff({ kickoff: 'questions' });
  assert.throws(() => submit({ ...outcome, kickoff: undefined }), /kickoff packet/);
  assert.throws(() => submit({ ...outcome, preflight: undefined }), /dependency snapshot/);
  assert.throws(() => submit({ ...outcome, preflight: { ...preflight, issues: [epic, { ...child, dependencies: [99] }] } }), /dependency findings/);
  assert.equal(submit(outcome).next, 'check');
  r.step('check', { route: 'checked', pr: 31, head });
  r.step('review', { route: 'approve', head });
  r.step('merge', { route: 'merged', head });
  assert.equal(r.step('cleanup', { route: 'merged' }).next, 'select');
  assert.equal(r.status().kickoff.merged, true);

  const open = kickoff({ kickoff: 'questions' });
  assert.equal(open.submit({ route: 'wait', pr: 31, kickoff: outcome.kickoff }).next, 'wait');
  assert.throws(open.r.claim, /not dispatchable/);
  assert.throws(() => run(t, { kickoff: 'never' }), /kickoff policy/);
});

test('an epic rechecks the full dependency snapshot before handing off to checks', t => {
  const r = run(t, {}, 'epic:8');
  r.step('select', { route: 'answers', pr: 31, issue: 8, kickoff: { epics: [8], packets: ['#8-packet'] } });
  const { ticket } = r.claim();
  const preflight = {
    repo: 'org/repo', scope: { issues: [1] },
    issues: [{ ...issue(1), dependencies: [] }, { number: 8, labels: ['type:epic', 'prio:p1', 'status:refining'], dependencies: [] }],
  };
  const submit = () => r.finish(ticket, { route: 'check', preflight });
  assert.throws(submit, /Wrong kickoff epic/);
  preflight.scope.issues.push(8);
  preflight.issues[0].labels.push('needs-human');
  assert.throws(submit, /dependency findings/);
  preflight.issues[0].labels.pop();
  assert.equal(submit().next, 'check');
  assert.equal(r.status().kickoff.preflight, undefined);
});

test('adaptive thresholds use measured context only; native never requests rollover', t => {
  for (const [strategy, percent, release, expected] of [
    ['adaptive', 59, false, false], ['adaptive', 60, false, true], ['adaptive', 82, false, true],
    ['adaptive', undefined, false, false], ['adaptive', undefined, true, true],
    ['native', 99, true, false], ['always', 1, false, true],
  ]) {
    const r = run(t, { strategy, threshold: 60 });
    r.step('select', { route: 'refine', issue: 2 });
    const reply = r.step('refine', { route: 'closed', contextPercent: percent, release: release ? 7 : undefined });
    assert.equal(Boolean(reply.compact), expected);
    assert.equal(Boolean(complete(r).compact), strategy !== 'native');
  }
});

test('model mapping is role-specific and missing model IDs allow host inheritance', t => {
  const r = run(t, { workers: { build: 'strong' }, models: { strong: 'deep' } });
  const dispatch = r.claim();
  assert.equal(dispatch.model, null);
  r.finish(dispatch.ticket, { route: 'build', issue: 4 });
  const build = r.claim();
  assert.equal(build.model, 'deep');
  r.finish(build.ticket, { route: 'checked', pr: 7, head });
  const review = r.claim();
  assert.equal(review.tier, 'strong');
  assert.equal(review.model, 'deep');
  assert.throws(() => run(t, { workers: { build: 'fake' } }), /model class/);
  assert.throws(() => run(t, { threshold: 101 }), /threshold/);
});

test('separates measured worker/cache and coordinator deltas, actual routing and confirmed rollovers', t => {
  const r = run(t);
  const choice = r.claim('omp');
  const outcome = {
    route: 'refine', issue: 12, actualModel: 'provider/worker', fallback: true,
    usage: { input: 90, output: 10, cacheRead: 50, cacheWrite: 5 }, coordinator: { input: 5, output: 2 },
  };
  r.finish(choice.ticket, outcome);
  assert.throws(() => r.finish(choice.ticket, outcome), /Stale/);
  r.step('refine', { route: 'closed', tokens: 11, coordinator: { total: 0 } });
  assert.equal(r.call('retro').telemetry.context.confirmed, undefined);
  const lost = r.claim('claude');
  r.recover({ route: 'resume', evidence: 'worker stopped', contextSwitches: 1, usage: { input: 3 } });
  assert.throws(() => r.finish(lost.ticket, { route: 'end' }), /Stale/);
  const { usage, telemetry, exceptions } = r.call('retro');
  assert.equal(usage.total, 111);
  assert.equal(usage.measured, 2);
  assert.deepEqual(telemetry.worker.input, { total: 93, measured: 2 });
  assert.equal(telemetry.worker.output.total, 10);
  assert.equal(telemetry.worker.cacheRead.total, 50);
  assert.equal(telemetry.worker.cacheWrite.total, 5);
  assert.deepEqual(telemetry.coordinator.total, { total: 7, measured: 2 });
  assert.deepEqual(telemetry.context, { requested: 1, confirmed: { total: 1, measured: 1 } });
  assert.equal(telemetry.durationMs.byIssue[12].measured, 2);
  assert.equal(telemetry.durationMs.byWorker.select.measured, 1);
  assert.equal(telemetry.durationMs.byIssue[12].total, telemetry.durationMs.byWorker.select.total + telemetry.durationMs.byWorker.refine.total);
  assert.deepEqual(telemetry.models[0], { host: 'omp', tier: 'small', requested: '@smol', actualModel: 'provider/worker', attempts: 1, fallbacks: { total: 1, measured: 1 } });
  assert.equal(telemetry.models[2].requested, 'haiku');
  assert.equal(telemetry.models[2].actualModel, undefined);
  assert.equal(telemetry.models[2].fallbacks, undefined);
  assert.deepEqual(exceptions, [{ worker: 'select', issue: undefined, recovered: true }]);
});

test('existing 0.6 runs keep measured totals without invented timings or actual models', t => {
  const r = run(t);
  const file = path.join(r.dir, 'run-state.json');
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  state.events.previous = { worker: 'select', tokens: 24 };
  state.ticket = 'old-ticket';
  fs.writeFileSync(file, JSON.stringify(state));
  r.finish('old-ticket', { route: 'end', tokens: 2 });
  const { telemetry, usage } = r.call('retro');
  assert.deepEqual(telemetry.worker.total, { total: 26, measured: 2 });
  assert.equal(usage.byWorker.select, 26);
  assert.deepEqual(telemetry.durationMs.byWorker, {});
  assert.equal(telemetry.models[0].actualModel, undefined);
});

test('bad telemetry cannot consume a ticket or double count partial measurements', t => {
  const r = run(t);
  const { ticket } = r.claim();
  for (const invalid of [
    { usage: { input: -1 } }, { tokens: 5, usage: { input: 5, output: 1 } }, { usage: { input: 2, cacheRead: 3 } },
    { usage: { total: null } }, { coordinator: { output: 1.5 } }, { coordinator: { raw: 'logs' } },
    { actualModel: ' ' }, { fallback: 'true' }, { contextSwitches: -1 },
  ]) assert.throws(() => r.finish(ticket, { route: 'end', ...invalid }), /Invalid|Inconsistent/);
  r.finish(ticket, { route: 'end', tokens: 0, fallback: false });
  const result = r.call('retro');
  assert.equal(result.usage.attempts, 1);
  assert.deepEqual(result.telemetry.worker.total, { total: 0, measured: 1 });
  assert.deepEqual(result.telemetry.models[0].fallbacks, { total: 0, measured: 1 });
  assert.deepEqual(result.exceptions, []);
});

test('OMP routes by agent role, Claude by Agent alias, never by a shared provider ID', t => {
  for (const [host, targets] of [['omp', ['@smol', '@task', '@slow']], ['claude', ['haiku', 'sonnet', 'opus']]]) {
    const r = run(t);
    const select = r.claim(host);
    r.finish(select.ticket, { route: 'build', issue: 1 });
    const build = r.claim(host);
    r.finish(build.ticket, { route: 'checked', pr: 2, head });
    const review = r.claim(host);
    const claims = [select, build, review];
    assert.deepEqual(claims.map(c => c.modelRole), host === 'omp' ? targets : [null, null, null]);
    assert.deepEqual(claims.map(c => c.model), host === 'claude' ? targets : [null, null, null]);
  }
});

test('host overrides follow worker tiers across resumes without leaking into other hosts', t => {
  const r = run(t, {
    workers: { build: 'strong' }, models: { strong: 'shared' },
    hostModels: { codex: { strong: 'code-model' }, copilot: { strong: 'review-model' }, omp: { small: '@fast' } },
  });
  const select = r.claim('omp');
  assert.equal(select.modelRole, '@fast');
  r.finish(select.ticket, { route: 'build', issue: 3 });
  const build = r.claim('codex');
  assert.equal(build.model, 'code-model');
  r.finish(build.ticket, { route: 'checked', head, pr: 10 });
  const review = r.claim('copilot');
  assert.equal(review.model, 'review-model');
  r.finish(review.ticket, { route: 'fix', findings: '#10-review', head });
  const fix = r.claim('omp');
  assert.equal(fix.modelRole, '@task');
  r.finish(fix.ticket, { route: 'checked', head, pr: 10 });
  const retry = r.claim('codex');
  assert.equal(retry.model, 'code-model');
  r.finish(retry.ticket, { route: 'approve', head });
  assert.equal(r.claim('claude').model, 'haiku');
});

test('host routing respects explicit models and leaves unconfigured hosts to their own defaults', t => {
  for (const host of ['codex', 'copilot', undefined]) {
    const claim = run(t).claim(host);
    assert.equal(claim.model, null);
    assert.equal(claim.modelRole, null);
  }
  const r = run(t, { models: { small: 'provider/model:high' } });
  assert.throws(() => r.claim('unknown'), /Unknown model host/);
  const preferred = r.claim('omp');
  assert.equal(preferred.model, 'provider/model:high');
  assert.equal(preferred.modelRole, null);
  assert.throws(() => run(t, { hostModels: { typo: {} } }), /Unknown model host/);
  assert.throws(() => run(t, { hostModels: { claude: { small: '' } } }), /Invalid model mapping/);
});

test('invalid transitions never consume a ticket, skip review, or change the checked PR', t => {
  const r = run(t);
  r.step('select', { route: 'build', issue: 12 });
  const worker = r.claim();
  assert.throws(() => r.finish(worker.ticket, { route: 'merged' }), /Invalid transition/);
  assert.throws(() => r.finish(worker.ticket, { route: 'checked', issue: 13, head, pr: 22 }), /Wrong issue/);
  r.finish(worker.ticket, { route: 'checked', head, pr: 22 });
  assert.equal(r.step('review', { route: 'approve', head: 'old' }).next, 'check');
  assert.equal(r.step('check', { route: 'checked', head, pr: 22, human: true }).next, 'park');
});

test('CI failures accrue per check, and stale heads cannot consume a merge ticket', t => {
  const r = run(t);
  const pr = reviewed(r, [issue(1)]);
  for (const [index, check] of ['lint', 'test', 'lint', 'lint'].entries()) {
    const attempt = r.claim();
    assert.throws(() => r.finish(attempt.ticket, { route: 'merged', head: 'old' }), /Unverified/);
    const reply = r.finish(attempt.ticket, { route: 'fix', check, findings: '#ci' });
    if (index === 3) {
      assert.equal(reply.next, 'park');
    } else {
      r.step('fix', { route: 'checked', head, pr });
      r.step('review', { route: 'approve', head });
    }
  }
  assert.deepEqual(r.status().active.ciFailures, { lint: 3, test: 1 });
});

test('a 0.5 checkpoint must match the scope before adoption and loses stale approval, not decisions', t => {
  const dir = workspace(t);
  const legacy = { repo: 'org/repo', scope: 'ready', next: 'merge', active: { issue: 3, pr: 5, round: 2 },
    results: { 4: { issue: 4, status: 'parked', link: '#4-question' } }, gates: ['#4-question'] };
  fs.writeFileSync(path.join(dir, 'run-state.json'), JSON.stringify(legacy));
  assert.throws(() => checkpoint(dir, 'adopt', ['org/repo', 'epic:1']), /matching/);
  const adopted = checkpoint(dir, 'adopt', ['org/repo', 'ready']);
  assert.equal(adopted.next, 'check');
  assert.equal(checkpoint(dir, 'status').active.round, 2);
  assert.deepEqual(checkpoint(dir, 'report').gates, ['#4-question']);
  assert.throws(() => checkpoint(dir, 'adopt', ['org/repo', 'ready']), /matching/);
});

test('independent CLI processes cannot both claim a worker in the same worktree', async t => {
  const root = workspace(t);
  const cwd = path.join(root, 'work tree');
  execFileSync('git', ['init', '-q', '--separate-git-dir', path.join(root, 'metadata'), cwd]);
  const cli = (...args) => JSON.parse(execFileSync(process.execPath, [helper, ...args], { cwd }));
  assert.equal(cli('status'), null);
  const { runId } = cli('start', 'org/repo', 'ready');
  const competing = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [helper, 'claim', runId, '0', 'omp'], { cwd });
    let stdout = '';
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.once('error', reject);
    child.once('close', code => resolve({ code, stdout }));
  });
  const results = await Promise.all([competing(), competing()]);
  assert.deepEqual(results.map(r => r.code).sort(), [0, 1]);
  assert.equal(JSON.parse(results.find(r => !r.code).stdout).modelRole, '@smol');
  assert.equal(cli('status').busy, true);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' }), '');
  assert.throws(() => checkpoint(path.join(root, 'metadata', 'xp'), 'start', ['org/repo', 'ready']), /Unfinished run/);
});
