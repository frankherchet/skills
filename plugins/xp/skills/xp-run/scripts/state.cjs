const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

// One sequential run per worktree. No state in the checkout, even on branch switches.
const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trimEnd();
const dir = path.join(gitDir, 'xp');
const file = path.join(dir, 'run-state.json');
const steps = ['select', 'kickoff', 'wait', 'answers', 'refine', 'build', 'check', 'fix', 'review', 'merge', 'cleanup', 'retro', 'report', 'done'];

function store(state) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state), { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, file);
}

function save(state, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'result') {
      if (!Number.isSafeInteger(value.issue) || value.issue < 1 || !['merged', 'parked', 'closed'].includes(value.status)) {
        throw new Error('Expected issue number and merged, parked or closed status');
      }
      state.results[value.issue] = value;
    } else if (key === 'event') {
      const { id, worker, tokens } = value;
      if (typeof id !== 'string' || !id || !steps.includes(worker) || (tokens !== undefined && (!Number.isSafeInteger(tokens) || tokens < 0))) {
        throw new Error('Expected event id, worker and optional nonnegative token count');
      }
      // A worker records exceptions; the coordinator can add usage to the same attempt.
      const previous = state.events[id];
      if (previous && (previous.worker !== worker || (previous.issue && value.issue && previous.issue !== value.issue))) {
        throw new Error('Event id already used by another attempt');
      }
      state.events[id] = { ...previous, ...value };
    } else if (['next', 'active', 'kickoff', 'gates', 'retro'].includes(key)) {
      state[key] = value;
    } else {
      throw new Error(`Unknown checkpoint field: ${key}`);
    }
  }
  if (!steps.includes(state.next) || (state.active && state.next === 'done')) throw new Error('Invalid continuation');
  store(state);
  // Only signal a context switch after the checkpoint is durable and work is idle.
  if (!state.active && ['select', 'retro', 'done'].includes(state.next) &&
      (patch.result || patch.kickoff?.merged || patch.next === 'done')) {
    // The notebook persists across turns. Never copy issue text or a stale cursor into it.
    const handoff = state.next === 'done' ? null : 'xp-run: read status in this worktree, reconcile with GitHub, resume only an unfinished run.';
    return { compact: true, next: state.next, handoff };
  }
}

function evidence(events) {
  const reviews = {};
  const exceptions = [];
  const byWorker = {};
  const byIssue = {};
  let measured = 0;
  for (const { id, worker, issue, tokens, ...facts } of events) {
    if (worker === 'review' && issue) reviews[issue] = (reviews[issue] || 0) + 1;
    if (Object.keys(facts).length) exceptions.push({ worker, issue, ...facts });
    if (tokens === undefined) continue;
    measured++;
    byWorker[worker] = (byWorker[worker] || 0) + tokens;
    if (issue) byIssue[issue] = (byIssue[issue] || 0) + tokens;
  }
  return { reviews, exceptions, usage: { measured, attempts: events.length, byWorker, byIssue } };
}

function run(command, repo, scope) {
  const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  if (command === 'start') {
    if (!repo || !scope) throw new Error('Expected start <owner/repo> <scope>');
    if (state && state.next !== 'done') throw new Error('Unfinished run; resume it first');
    store({ repo, scope, next: 'select', active: null, kickoff: null, results: {}, events: {}, gates: [], retro: null });
    return;
  }
  if (!state && command === 'status') return null;
  if (!state) throw new Error('No run in this worktree');
  const { events, results, gates, retro, ...cursor } = state;
  switch (command) {
    case 'status': return cursor;
    case 'report': return { ...cursor, results: Object.values(results), gates, retro };
    case 'retro': return evidence(Object.values(events));
    case 'save': return save(state, JSON.parse(fs.readFileSync(0, 'utf8')));
    default: throw new Error('Expected start, status, save, report or retro');
  }
}

try {
  const output = run(...process.argv.slice(2));
  if (output !== undefined) console.log(JSON.stringify(output));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
