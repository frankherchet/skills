const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const workflow = require('./workflow.cjs');

// The short filesystem lock serializes writes. A durable ticket covers the time between
// commands, including a worker outliving its coordinator. Never expire a ticket by age.
function checkpoint(dir, command, args = [], input = {}) {
  const file = path.join(dir, 'run-state.json');
  const lock = `${file}.lock`;
  const read = () => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  if (['status', 'report', 'retro'].includes(command)) {
    const state = read();
    if (!state) return null;
    if (command === 'retro') return workflow.evidence(state);
    const cursor = workflow.status(state);
    if (command === 'status') return cursor;
    return { ...cursor, results: Object.values(state.results), gates: state.gates, retro: state.retro };
  }
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
  try {
    let state = read();
    const [first, second, third] = args;
    let result;
    if (command === 'start') {
      if (state && state.next !== 'done') throw new Error('Unfinished run; resume it first');
      const fresh = workflow.start(first, second, third && JSON.parse(third));
      if (state) {
        // Keep completed reports and numbered decisions accessible across runs.
        const archive = path.join(dir, `${state.runId ?? 'previous'}.json`);
        if (!fs.existsSync(archive)) fs.linkSync(file, archive);
      }
      state = fresh;
    } else if (command === 'adopt') {
      if (!state || state.runId || state.repo !== first || state.scope !== second) throw new Error('Expected matching 0.5 checkpoint');
      state = { ...workflow.start(first, second), ...state };
      if (state.next === 'merge' || state.next === 'review') state.next = 'check';
      if (state.active) {
        state.active.round ??= 0;
        state.active.ciFailures ??= state.active.failedChecks ?? {};
        if (state.kickoff?.pr && state.active.pr === state.kickoff.pr) state.active.kickoff = true;
      }
    } else {
      if (!state?.runId || state.runId !== first) throw new Error('Missing or stale run ID');
      if (command === 'finish') {
        result = workflow.finish(state, second, input);
      } else {
        if (String(state.revision) !== second) throw new Error('Stale checkpoint revision');
        if (command === 'claim') result = workflow.claim(state, third);
        else if (command === 'recover') result = workflow.recover(state, input);
        else throw new Error('Expected start, status, claim, finish, recover, report, retro or adopt');
      }
      state.revision++;
    }
    // Even an interrupted write leaves the previous checkpoint readable.
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
    return { runId: state.runId, revision: state.revision, next: state.next, ...result };
  } finally {
    fs.unlinkSync(lock);
  }
}

if (require.main === module) {
  try {
    const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trimEnd();
    const [command, ...args] = process.argv.slice(2);
    const input = ['finish', 'recover'].includes(command) ? JSON.parse(fs.readFileSync(0, 'utf8')) : undefined;
    console.log(JSON.stringify(checkpoint(path.join(gitDir, 'xp'), command, args, input)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkpoint };
