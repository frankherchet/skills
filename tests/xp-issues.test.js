'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { select } = require('../plugins/xp/skills/xp-issues/scripts/issues.cjs');

const issue = (number, type = 'feature', status = 'ready', priority = 'p1', extra = {}) => ({ number, state: 'open', labels: [`type:${type}`, `status:${status}`, `prio:${priority}`], ...extra });
const input = issues => ({ issues, currentUser: 'me', defaultBranch: { red: false } });

test('priority, milestone, bug tie and number are ordered deterministically', () => {
  const late = { due_on: '2027-01-01' }, early = { due_on: '2026-01-01' };
  const items = [issue(1, 'feature', 'ready', 'p1', { milestone: early }), issue(9, 'bug', 'ready', 'p1', { milestone: early }), issue(2, 'bug', 'ready', 'p1', { milestone: late }), issue(8, 'feature', 'ready', 'p0', { milestone: late })];
  assert.equal(select(input(items)).issue, 8);
  assert.equal(select(input(items.slice(0, 3))).issue, 9);
  assert.equal(select(input([issue(8, 'bug'), issue(3, 'bug')])).issue, 3);
});

test('red branch overrides scope and unfinished work, but parked repair stops', () => {
  const fix = issue(5, 'bug', 'ready', 'p0');
  const data = { ...input([fix, issue(3, 'feature', 'review', 'p1', { assignees: ['me'], hasPR: true })]), scope: { issues: [3] }, defaultBranch: { red: true, fixIssue: 5 } };
  assert.deepEqual(select(data), { route: 'build', issue: 5, reason: 'red-default-branch', repair: true });
  data.issues[0].labels.push('needs-human');
  assert.deepEqual(select(data), { route: 'end', issue: 5, reason: 'red-default-branch-fix-parked' });
  data.defaultBranch.fixIssue = 99;
  assert.equal(select(data).route, 'repair');
  delete data.defaultBranch;
  assert.equal(select(data).reason, 'default-branch-status-unknown');
});

test('unfinished review wins, parked work is skipped, blocked unfinished stops', () => {
  const work = issue(4, 'feature', 'in-progress', 'p1', { assignees: ['me'] });
  const review = issue(5, 'bug', 'review', 'p1', { assignees: [{ login: 'me' }], hasPR: true });
  const data = input([work, review, issue(1)]);
  assert.equal(select(data).route, 'check');
  review.labels.push('needs-human');
  assert.equal(select(data).issue, 4);
  work.dependencies = [77];
  assert.equal(select(data).reason, 'unfinished-blocked');
});

test('linked PRs prevent duplicate builds, but never override blockers or choose between competing PRs', () => {
  const item = issue(5, 'bug', 'ready', 'p0', { prs: [25] });
  const data = input([item]);
  assert.deepEqual(select(data), { route: 'check', issue: 5, pr: 25, reason: 'ready' });
  item.labels[1] = 'status:review';
  item.assignees = ['me'];
  assert.equal(select(data).pr, 25);
  item.blocked = true;
  assert.equal(select(data).reason, 'unfinished-blocked');
  item.blocked = false;
  data.defaultBranch = { red: true, fixIssue: 5 };
  assert.deepEqual(select(data), { route: 'check', issue: 5, pr: 25, reason: 'red-default-branch', repair: true });
  item.prs.push(26);
  assert.equal(select(data).route, 'end');
  item.prs = [0];
  assert.throws(() => select(data), /invalid PRs/);
});

test('dependencies and scope prevent selecting blocked or unrelated issues', () => {
  const data = input([issue(1, 'bug', 'ready', 'p0', { dependencies: [3] }), issue(2), issue(3, 'feature', 'ready', 'p2', { state: 'closed' })]);
  data.scope = { issues: [1, 2] };
  assert.equal(select(data).issue, 1);
  data.issues[2].state = 'open';
  assert.equal(select(data).issue, 2);
  data.issues[0].dependencies = [999];
  assert.equal(select(data).issue, 2);
  data.issues[0].dependencies = [1];
  assert.throws(() => select(data), /invalid dependencies/);
});

test('custom labels work and invalid or conflicting mappings and labels are handled', () => {
  const data = input([{ number: 1, labels: ['bug', 'ready', 'urgent'] }]);
  data.labels = { type: { bug: 'bug' }, status: { ready: 'ready' }, priority: { p0: 'urgent' }, decision: 'parked' };
  assert.equal(select(data).route, 'build');
  data.issues[0].labels.push('type:feature');
  assert.equal(select(data).route, 'triage');
  data.labels.status.ready = 'bug';
  assert.throws(() => select(data), /distinct/);
  data.labels.status.ready = 'ready';
  data.issues[0].labels = [null];
  assert.throws(() => select(data), /invalid labels/);
});
