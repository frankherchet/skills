'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { collect } = require('../plugins/xp/skills/xp-issues/scripts/collect.cjs');
const { normalize, select } = require('../plugins/xp/skills/xp-issues/scripts/issues.cjs');
const { graph } = require('../plugins/xp/skills/xp-issues/scripts/graph.cjs');

const record = (number, milestone = 1, state = 'open') => ({ number, state, labels: [], assignees: [], milestone: { number: milestone, title: `M${milestone}` }, issue_dependencies_summary: { blocked_by: 0, total_blocked_by: 0 } });
const page = (nodes, next = false, cursor = '') => ({ nodes, pageInfo: { hasNextPage: next, endCursor: cursor } });
const baseConfig = { repo: 'org/repo', currentUser: 'me', defaultBranch: { red: false } };
function fake(items, options = {}) {
  const calls = [];
  return { calls,
    get(endpoint) { calls.push(endpoint); const number = Number(endpoint.match(/issues\/(\d+)$/)?.[1]); const found = items.find(i => i.number === number); if (!found) throw new Error('not found'); return found; },
    pages(endpoint) { calls.push(endpoint); if (endpoint.includes('/milestones?')) return [{ number: 1, title: 'M1' }]; const dep = endpoint.match(/issues\/(\d+)\/dependencies/); if (dep) return options.dependencies?.[dep[1]] ?? []; const milestone = endpoint.match(/&milestone=(\d+)/); return items.filter(i => i.state === 'open' && (!milestone || i.milestone?.number === Number(milestone[1]))); },
    graphql(query, vars) {
      calls.push('graphql');
      assert.doesNotMatch(query, /\\/, 'GitHub rejects a backslash between GraphQL fields');
      const repository = {};
      for (const [, alias, id, after] of query.matchAll(/(i\d+):issue\(number:(\d+)\)\s*\{\s*closedByPullRequestsReferences\(first:50,after:(.*?)\)/g)) {
        repository[alias] = { closedByPullRequestsReferences: options.references?.(Number(id), JSON.parse(after)) ?? page([]) };
      }
      return { data: { repository } };
    },
  };
}
test('scoped refresh notices closed, moved and newly added issues and API failure never uses cache', t => {
  const config = { ...baseConfig, cache: false, scope: { milestone: 'M1' } };
  const items = [record(1), record(2)];
  assert.deepEqual(collect(config, fake(items)).issues.map(i => i.number), [1, 2]);
  items[0] = record(1, 1, 'closed'); items[1] = record(2, 2); items.push(record(3));
  assert.deepEqual(collect(config, fake(items)).issues.map(i => [i.number, i.state]), [[3, 'open']]);
  const broken = fake(items); broken.pages = () => { throw new Error('offline'); };
  assert.throws(() => collect(config, broken), /offline/);
});
test('intersection and red repair fetch outside scope', () => {
  const items = [record(1), record(2, 2), record(3, 1, 'closed')];
  const result = collect({ ...baseConfig, cache: false, scope: { milestone: 1, issues: [1, 2, 3] }, defaultBranch: { red: true, fixIssue: 2 } }, fake(items));
  assert.deepEqual(result.issues.map(i => i.number), [1, 2, 3]);
});
test('scoped selection uses GitHub blocker summaries and batches open PRs without per-issue REST reads', () => {
  const items = [record(1), record(2), record(3, 2)];
  items[0].issue_dependencies_summary = { blocked_by: 1, total_blocked_by: 2 };
  items[1].issue_dependencies_summary.total_blocked_by = 1;
  const transport = fake(items);
  const result = collect({ ...baseConfig, cache: false, scope: { milestone: 1 } }, transport);
  assert.deepEqual(result.issues.map(i => i.blocked), [true, false]);
  assert.deepEqual(transport.calls, ['repos/org/repo/issues?state=open&per_page=100&milestone=1', 'graphql']);
});

test('open PR closing references paginate, deduplicate, ignore foreign numbers and merge overrides', () => {
  const items = [record(1), record(2)];
  const ref = (number, repo = 'org/repo') => ({ number, repository: { nameWithOwner: repo } });
  const transport = fake(items, { references(id, after) {
    if (id === 2) return page([ref(7), ref(8, 'other/repo')]);
    return after ? page([ref(8)]) : page([ref(7), ref(7)], true, 'refs');
  } });
  const result = collect({ ...baseConfig, cache: false, overrides: { 2: { prs: [10], hasPR: true } } }, transport);
  assert.deepEqual(result.issues.map(i => [i.number, i.hasPR, i.prs]), [[1, true, [7, 8]], [2, true, [7, 10]]]);
});
test('links on later batches and an out-of-scope repair reach the selector with their PR number', () => {
  const items = Array.from({ length: 51 }, (_, i) => record(i + 1));
  items.push({ ...record(80, 2), labels: ['type:bug', 'prio:p0', 'status:ready'] });
  const transport = fake(items, { references: n => page(n === 80 ? [{ number: 90, repository: { nameWithOwner: 'org/repo' } }] : []) });
  const data = collect({ ...baseConfig, cache: false, defaultBranch: { red: true, fixIssue: 80 }, scope: { milestone: 1 } }, transport);
  assert.deepEqual(select(data), { route: 'check', reason: 'red-default-branch', issue: 80, pr: 90, repair: true });
});

test('a collected dependency chain allows independent work but holds back the dependent', () => {
  const labels = ['type:feature', 'status:ready', 'prio:p1'];
  const root = { ...record(1), labels, issue_dependencies_summary: { blocked_by: 1, total_blocked_by: 1 } };
  const dep = { ...record(2), labels, repository_url: 'https://api.github.com/repos/org/repo' };
  const snapshot = collect({ ...baseConfig, graph: true, cache: false }, fake([root, dep], { dependencies: { 1: [dep] } }));
  const result = graph(normalize(snapshot, true));
  assert.equal(result.ok, true);
  assert.deepEqual(result.executable, [2]);
});

test('a changing or partial blocker list cannot clear kickoff', () => {
  const item = record(1);
  item.issue_dependencies_summary = { blocked_by: 1, total_blocked_by: 1 };
  const snapshot = collect({ ...baseConfig, graph: true, cache: false }, fake([item]));
  assert.equal(snapshot.issues[0].dependencyIncomplete, true);
});

test('PR association failure and incomplete pagination stop selection', () => {
  const config = { ...baseConfig, cache: false };
  const transport = fake([record(1)], { references: () => page([], true) });
  assert.throws(() => collect(config, transport), /pagination/);
  transport.graphql = () => ({ errors: [{ message: 'forbidden' }] });
  assert.throws(() => collect(config, transport), /association query failed/);
});

test('graph fetches fresh local, foreign and incomplete blockers without PR reads', () => {
  const items = [record(1)];
  const dependencies = { 1: [{ ...record(9, 2, 'closed'), repository_url: 'https://api.github.com/repos/org/repo' }, { ...record(1), repository_url: 'https://api.github.com/repos/other/repo' }, { number: 4, state: null }] };
  const transport = fake(items, { dependencies });
  const result = collect({ ...baseConfig, cache: false, graph: true, scope: { issues: [1] } }, transport);
  assert.equal(transport.calls.includes('graphql'), false);
  assert.equal(result.issues[0].blocked, true);
  assert.deepEqual(result.issues[0].dependencies, [9]);
  assert.deepEqual(result.issues[0].dependencyIssues.map(d => d.local), [true, false, null]);
  assert.equal(result.issues[0].dependencyIncomplete, true);
  assert.equal(result.issues[1].outsideScope, true);
  assert.equal(result.issues[1].state, 'closed');
});

test('graph traverses open external local blockers and retains explicit intersection members', () => {
  const local = (number, state = 'open') => ({ ...record(number, 2, state), repository_url: 'https://api.github.com/repos/org/repo' });
  const transport = fake([record(1, 2)], { dependencies: { 1: [local(7)], 7: [local(8, 'closed')] } });
  const result = collect({ ...baseConfig, graph: true, cache: false, scope: { issues: [1], milestone: 1 } }, transport);
  assert.deepEqual(result.issues.map(i => [i.number, i.outsideScope, i.dependencies]), [[1, false, [7]], [7, true, [8]], [8, true, []]]);
  assert.equal(transport.calls.some(c => c.includes('/issues/8/dependencies/')), false);
});

test('persistent cache revalidates pages and never falls back on API failure', t => {
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xp-cache-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'git'), '#!/bin/sh\nprintf "%s\\n" "$CACHE_GIT"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args.includes('graphql')) { console.log(JSON.stringify({data:{repository:{i0:{closedByPullRequestsReferences:{nodes:[],pageInfo:{hasNextPage:false}}}}}})); process.exit(); }
if (args.includes('user')) { console.log(JSON.stringify({login:'me'})); process.exit(); }
const state = JSON.parse(fs.readFileSync(process.env.CACHE_STATE));
if (state.fail) process.exit(1);
const etag = '"' + state.version + '"';
fs.appendFileSync(process.env.CACHE_LOG, JSON.stringify(args) + '\\n');
if (args.includes('If-None-Match: ' + etag)) { process.stdout.write('HTTP/2.0 304 Not Modified\\nETag: ' + etag + '\\r\\n\\r\\n'); process.exitCode = 1; return; }
process.stdout.write('HTTP/2 200 OK\\r\\nETag: ' + etag + '\\r\\n\\r\\n' + JSON.stringify(state.items));
`, { mode: 0o755 });
  const state = path.join(dir, 'state'); const log = path.join(dir, 'log');
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, CACHE_GIT: dir, CACHE_STATE: state, CACHE_LOG: log };
  const script = `const {collect}=require(${JSON.stringify(require.resolve('../plugins/xp/skills/xp-issues/scripts/collect.cjs'))}); console.log(JSON.stringify(collect(${JSON.stringify(baseConfig)}).issues))`;
  const call = () => JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  fs.writeFileSync(state, JSON.stringify({ version: 1, items: [record(1)] }));
  assert.equal(call()[0].state, 'open');
  assert.equal(call()[0].state, 'open');
  assert.match(fs.readFileSync(log, 'utf8'), /If-None-Match/);
  fs.writeFileSync(state, JSON.stringify({ version: 2, items: [record(2)] }));
  assert.deepEqual(call().map(i => [i.number, i.state]), [[2, 'open']]);
  fs.writeFileSync(state, JSON.stringify({ fail: true }));
  assert.throws(call);
});
