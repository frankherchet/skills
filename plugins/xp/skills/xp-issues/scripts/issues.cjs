'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const defaults = {
  type: { feature: 'type:feature', bug: 'type:bug', spike: 'type:spike', epic: 'type:epic' },
  status: { triage: 'status:triage', refining: 'status:refining', ready: 'status:ready', inProgress: 'status:in-progress', review: 'status:review' },
  priority: { p0: 'prio:p0', p1: 'prio:p1', p2: 'prio:p2', p3: 'prio:p3' },
  decision: 'needs-human',
};

function mapping(custom = {}) {
  const result = {
    type: { ...defaults.type, ...custom.type },
    status: { ...defaults.status, ...custom.status },
    priority: { ...defaults.priority, ...custom.priority },
    decision: custom.decision ?? defaults.decision,
  };
  for (const group of ['type', 'status', 'priority']) {
    if (Object.keys(result[group]).some(key => !(key in defaults[group]))) throw new Error(`Unknown ${group} mapping`);
  }
  const names = [result.decision, ...Object.values(result.type), ...Object.values(result.status), ...Object.values(result.priority)];
  if (names.some(name => typeof name !== 'string' || !name.trim()) || new Set(names).size !== names.length) throw new Error('Label mappings must be distinct nonempty strings');
  return result;
}

function select(input) {
  const labels = mapping(input.labels);
  if (!Array.isArray(input.issues)) throw new Error('issues must be an array');
  const byNumber = new Map();
  const issues = input.issues.map(raw => {
    if (!Number.isSafeInteger(raw.number) || raw.number <= 0 || byNumber.has(raw.number)) throw new Error('Issue numbers must be unique positive integers');
    if (!Array.isArray(raw.labels)) throw new Error(`Issue #${raw.number} labels must be an array`);
    const names = raw.labels.map(label => typeof label === 'string' ? label : label?.name);
    if (names.some(name => typeof name !== 'string' || !name)) throw new Error(`Issue #${raw.number} has invalid labels`);
    const dependencies = raw.dependencies ?? [];
    if (!Array.isArray(dependencies) || dependencies.some(n => !Number.isSafeInteger(n) || n <= 0 || n === raw.number)) throw new Error(`Issue #${raw.number} has invalid dependencies`);
    const match = group => Object.keys(group).filter(key => names.includes(group[key]));
    const types = match(labels.type), statuses = match(labels.status), priorities = match(labels.priority);
    const issue = { ...raw, names, dependencies, type: types[0], status: statuses[0], priority: priorities[0], valid: types.length === 1 && statuses.length === 1 && priorities.length === 1 };
    byNumber.set(raw.number, issue);
    return issue;
  });
  const open = issue => !issue.state || issue.state.toLowerCase() === 'open';
  const parked = issue => issue.names.includes(labels.decision);
  const blocked = issue => issue.blocked || issue.dependencies.some(number => byNumber.get(number)?.state?.toLowerCase() !== 'closed');
  const scope = input.scope ?? {};
  if (scope.issues !== undefined && (!Array.isArray(scope.issues) || scope.issues.some(n => !Number.isSafeInteger(n) || n <= 0))) throw new Error('scope.issues must be an array of issue numbers');
  const inScope = issue => (!scope.issues || scope.issues.includes(issue.number)) && (scope.milestone == null || issue.milestone?.number === scope.milestone || issue.milestone?.title === scope.milestone);
  const eligible = issue => open(issue) && inScope(issue) && !parked(issue) && !blocked(issue);
  const rank = issue => Object.keys(labels.priority).indexOf(issue.priority);
  const date = issue => issue.milestone?.due_on ?? issue.milestone?.dueOn ?? '9999';
  const compare = (a, b) => rank(a) - rank(b) || String(date(a)).localeCompare(String(date(b))) || (a.type === 'bug' ? 0 : 1) - (b.type === 'bug' ? 0 : 1) || a.number - b.number;
  const result = (route, issue, reason) => ({ route, issue: issue?.number ?? null, reason });
  if (typeof input.defaultBranch?.red !== 'boolean') return result('end', null, 'default-branch-status-unknown');
  if (input.defaultBranch.red) {
    const fix = byNumber.get(input.defaultBranch.fixIssue);
    if (!fix || !open(fix) || !fix.valid || fix.type !== 'bug' || fix.priority !== 'p0') return result('repair', null, 'red-default-branch-needs-p0-bug');
    if (parked(fix) || blocked(fix)) return result('end', fix, parked(fix) ? 'red-default-branch-fix-parked' : 'red-default-branch-fix-blocked');
    return { ...result(fix.hasPR ? 'check' : 'build', fix, 'red-default-branch'), repair: true };
  }
  const owned = issue => (issue.assignees ?? []).some(a => (typeof a === 'string' ? a : a.login) === input.currentUser);
  const unfinished = issues.filter(issue => open(issue) && inScope(issue) && !parked(issue) && owned(issue) && ['review', 'inProgress'].includes(issue.status));
  unfinished.sort((a, b) => (a.status === 'review' ? 0 : 1) - (b.status === 'review' ? 0 : 1) || compare(a, b));
  if (unfinished.length) {
    const issue = unfinished[0];
    if (blocked(issue)) return result('end', issue, 'unfinished-blocked');
    if (!issue.valid || !['feature', 'bug', 'spike'].includes(issue.type)) return result('triage', issue, 'invalid-unfinished-labels');
    return result(issue.hasPR ? 'check' : issue.type === 'spike' ? 'refine' : 'build', issue, 'unfinished');
  }
  const candidates = issues.filter(issue => eligible(issue) && issue.valid && issue.status === 'ready' && issue.type !== 'epic').sort(compare);
  if (candidates.length) return result(candidates[0].type === 'spike' ? 'refine' : 'build', candidates[0], 'ready');
  const triage = issues.filter(issue => eligible(issue) && (!issue.valid || issue.status === 'triage')).sort((a, b) => a.number - b.number);
  if (triage.length) return result('triage', triage[0], 'triage');
  const refining = issues.filter(issue => eligible(issue) && issue.valid && issue.status === 'refining' && issue.type !== 'epic').sort(compare);
  if (refining.length) return result('refine', refining[0], 'refining');
  return result('end', null, 'no-actionable-issues');
}

function gh(...args) {
  return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 128 * 1024 * 1024 }));
}
function pages(endpoint) {
  return gh('api', '--paginate', '--slurp', endpoint).flat();
}
function collect(config) {
  if (typeof config.repo !== 'string' || !/^[^/\s]+\/[^/\s]+$/.test(config.repo)) throw new Error('repo must be owner/name');
  const base = `repos/${config.repo}`;
  const records = pages(`${base}/issues?state=open&per_page=100`).filter(issue => !issue.pull_request);
  const overrides = config.overrides ?? {};
  const issues = records.map(({ number, labels, milestone, assignees, issue_dependencies_summary }) => {
    const count = issue_dependencies_summary?.open_blocked_by;
    const blocked = Number.isSafeInteger(count) && count >= 0 ? count > 0
      : pages(`${base}/issues/${number}/dependencies/blocked_by?per_page=100`).some(dep => dep.state !== 'closed');
    return { number, labels: labels.map(label => label.name), milestone, assignees: assignees.map(a => a.login),
      blocked, hasPR: overrides[number]?.hasPR === true };
  });
  const { repo, overrides: ignored, ...rest } = config;
  return { ...rest, currentUser: config.currentUser ?? gh('api', 'user').login, issues };
}

module.exports = { select, collect };
if (require.main === module) {
  try {
    const [command, file] = process.argv.slice(2);
    if (!['select', 'collect'].includes(command) || !file) throw new Error('Usage: issues.cjs select|collect <json-file|->');
    const input = JSON.parse(fs.readFileSync(file === '-' ? 0 : file, 'utf8'));
    const result = command === 'select' ? select(input) : collect(input);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
