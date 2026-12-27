const { randomUUID } = require('node:crypto');
const { measurement, summarize } = require('./metrics.cjs');

const roles = {
  select: 'small', kickoff: 'strong', answers: 'strong', refine: 'strong',
  build: 'standard', check: 'standard', fix: 'standard', review: 'strong',
  merge: 'small', cleanup: 'small', park: 'small', retro: 'standard', report: 'small',
};
const tiers = new Set(Object.values(roles));
const hostDefaults = {
  omp: { small: '@smol', standard: '@task', strong: '@slow' },
  claude: { small: 'haiku', standard: 'sonnet', strong: 'opus' },
  codex: {},
  copilot: {},
};
const pointer = 'xp-run: read status in this worktree, reconcile with GitHub, resume only an unfinished run.';

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
const number = n => Number.isSafeInteger(n) && n > 0;
const text = s => typeof s === 'string' && s.trim() !== '';

function validateModels(mapping) {
  requireValue(mapping && typeof mapping === 'object' && !Array.isArray(mapping), 'Invalid model mapping');
  for (const [tier, model] of Object.entries(mapping)) {
    requireValue(tiers.has(tier) && text(model), 'Invalid model mapping');
  }
}

function configure(options = {}) {
  requireValue(options && typeof options === 'object' && !Array.isArray(options) &&
    Object.keys(options).every(key => ['strategy', 'threshold', 'kickoff', 'workers', 'models', 'hostModels'].includes(key)), 'Invalid run options');
  const { strategy = 'always', threshold = 70, kickoff = 'approve', workers = {}, models = {}, hostModels = {} } = options;
  requireValue(['always', 'adaptive', 'native'].includes(strategy), 'Unknown context strategy');
  requireValue(['approve', 'questions'].includes(kickoff), 'Unknown kickoff policy');
  requireValue(Number.isFinite(threshold) && threshold > 0 && threshold <= 100, 'Expected a threshold in (0,100]');
  for (const [worker, tier] of Object.entries(workers)) {
    requireValue(Object.hasOwn(roles, worker) && tiers.has(tier), 'Unknown worker or model class');
  }
  validateModels(models);
  requireValue(hostModels && typeof hostModels === 'object' && !Array.isArray(hostModels), 'Invalid host models');
  for (const [host, mapping] of Object.entries(hostModels)) {
    requireValue(Object.hasOwn(hostDefaults, host), 'Unknown model host');
    validateModels(mapping);
  }
  return { strategy, threshold, kickoff, workers, models, hostModels };
}

function start(repo, scope, config) {
  requireValue(text(repo) && text(scope), 'Expected start <owner/repo> <scope>');
  return {
    repo, scope, runId: randomUUID(), revision: 0, config: configure(config), next: 'select',
    active: null, kickoff: null, ticket: null, results: {}, events: {}, gates: [], retro: null,
  };
}

function status(state) {
  const { runId, revision, repo, scope, next, active, kickoff, ticket } = state;
  return { runId, revision, repo, scope, next, active, kickoff, busy: Boolean(ticket) };
}

function claim(state, host) {
  requireValue(!state.ticket && Object.hasOwn(roles, state.next), 'Worker already claimed or run not dispatchable');
  requireValue(host === undefined || Object.hasOwn(hostDefaults, host), 'Unknown model host');
  const { workers, models, hostModels } = state.config;
  const tier = workers[state.next] ?? roles[state.next];
  // Resolve at dispatch: a different host can resume the same worktree.
  const target = hostModels?.[host]?.[tier] ?? models[tier] ?? hostDefaults[host]?.[tier] ?? null;
  const role = host === 'omp' && target?.startsWith('@');
  state.ticket = randomUUID();
  state.dispatch = { host, tier, requested: target, startedAt: Date.now() };
  return { ticket: state.ticket, worker: state.next, tier, model: role ? null : target, modelRole: role ? target : null };
}

function record(state, data, recovered) {
  const { failedChecks, gap, decision, scopeChange, correction } = data;
  const issue = state.active?.issue ?? data.issue ?? undefined;
  if (issue !== undefined) requireValue(number(issue), 'Invalid issue number');
  const metrics = measurement(state.dispatch, data, recovered);
  state.events[state.ticket] = { worker: state.next, issue, metrics, failedChecks, gap, decision, scopeChange, correction, recovered: recovered || undefined };
  delete state.dispatch;
  state.ticket = null;
}

function boundary(state, data) {
  state.active = null;
  const { strategy, threshold } = state.config;
  const { contextPercent, release } = data;
  requireValue(contextPercent === undefined || (Number.isFinite(contextPercent) && contextPercent >= 0 && contextPercent <= 100), 'Invalid context percentage');
  // Native leaves even milestone maintenance to the host. Unknown usage never invents a measurement.
  const milestone = release || (state.next === 'done' && state.scope.startsWith('milestone:'));
  if (strategy === 'native' || (strategy === 'adaptive' && !milestone && !(contextPercent >= threshold))) return;
  state.switchRequests = (state.switchRequests ?? 0) + 1;
  return { compact: true, handoff: state.next === 'done' ? null : pointer };
}

function outcome(state, data) {
  const { issue, pr, repair, kickoff } = state.active;
  const { route, reason, link, epicClosed, release } = data;
  const parked = route === 'parked';
  if (parked) requireValue(text(link), 'Missing parked question link');
  if (kickoff && !parked) {
    state.kickoff.merged = true;
  } else {
    requireValue(!state.results[issue], 'Outcome already recorded');
    state.results[issue] = { issue, pr, status: route, reason, link, epicClosed, release };
  }
  state.next = parked && repair ? 'retro' : 'select';
  return boundary(state, data);
}

// Evaluate the coordinator's fresh snapshot locally, not an approval flag or cached verdict.
function checkKickoff(state, input) {
  const { normalize } = require('../../xp-issues/scripts/issues.cjs');
  const { graph } = require('../../xp-issues/scripts/graph.cjs');
  requireValue(input?.repo === state.repo && Array.isArray(input.issues) &&
    input.issues.every(issue => Array.isArray(issue.dependencies)), 'Missing kickoff dependency snapshot');
  const scope = input.scope ?? {};
  if (state.scope.startsWith('milestone:')) {
    requireValue(String(scope.milestone) === state.scope.slice('milestone:'.length) && scope.issues === undefined, 'Wrong kickoff milestone');
  } else if (state.scope.startsWith('epic:')) {
    requireValue(scope.issues?.includes(Number(state.scope.slice('epic:'.length))), 'Wrong kickoff epic');
  }
  const normalized = normalize(input, true);
  const result = graph(normalized);
  requireValue(result.ok, 'Resolve kickoff dependency findings before approval');
  const scoped = new Set(result.scoped);
  const epics = [state.active.issue, ...(state.kickoff?.epics ?? [])];
  requireValue(epics.every(n => scoped.has(n) && normalized.byNumber.get(n).type === 'epic'), 'Missing kickoff epic');
}

function transition(state, data) {
  const { route, issue, pr, head } = data;
  const active = state.active;
  if (active && issue !== undefined) requireValue(issue === active.issue, 'Wrong issue');
  if (active?.pr && pr !== undefined) requireValue(pr === active.pr, 'Wrong PR');
  if (active && ['refine', 'build', 'check', 'fix', 'review', 'merge', 'park', 'answers', 'kickoff'].includes(state.next)) {
    if (route === 'parked') return outcome(state, data);
    if (route === 'park') {
      active.reason = data.reason;
      state.next = 'park';
      return;
    }
  }
  switch (state.next) {
    case 'select':
      if (route === 'end') { state.next = 'retro'; return; }
      if (route === 'select') return; // triage or create the red-branch repair, then rank again
      requireValue(['build', 'check', 'refine', 'kickoff', 'cleanup', 'answers', 'wait', 'park'].includes(route), 'Invalid selection');
      requireValue(number(issue) && !state.results[issue], 'Missing issue or outcome already recorded');
      if (['check', 'cleanup', 'answers', 'wait'].includes(route)) requireValue(number(pr), 'Missing PR');
      if (['wait', 'answers'].includes(route)) state.kickoff = { ...data.kickoff, pr };
      state.active = { issue, pr, repair: data.repair === true, round: 0, ciFailures: {},
        kickoff: ['kickoff', 'wait', 'answers'].includes(route), reason: data.reason };
      state.next = route;
      return;
    case 'kickoff':
    case 'answers':
      if (route === 'wait') {
        requireValue(number(pr) && data.kickoff?.packets?.length, 'Missing kickoff packet');
        active.pr = pr;
        state.kickoff = { ...data.kickoff, pr };
        state.next = 'wait';
        return;
      }
      if (route === 'check') {
        if (state.next === 'kickoff') {
          // Only the project's own policy lets a kickoff without open questions skip the human.
          requireValue(state.config.kickoff === 'questions', 'Kickoff needs human approval');
          requireValue(number(pr) && data.kickoff?.packets?.length, 'Missing kickoff packet');
          state.kickoff = { ...data.kickoff, pr };
          active.pr = pr;
        }
        checkKickoff(state, data.preflight);
        state.next = 'check';
        return;
      }
      break;
    case 'refine':
      if (route === 'closed') return outcome(state, data);
      if (route === 'ready') { state.next = 'select'; state.active = null; return; }
      break;
    case 'build':
    case 'check':
    case 'fix':
      if (route !== 'checked') break;
      requireValue(number(pr) && text(head), 'Missing checked PR or head');
      active.pr = pr;
      active.head = head;
      delete active.findings;
      state.next = data.human === true ? 'park' : 'review';
      if (data.human === true) active.reason = 'Human merge policy';
      return;
    case 'review':
      if (route === 'check' || head !== active.head) { state.next = 'check'; return; }
      if (route === 'approve') { state.next = 'merge'; return; }
      if (route === 'fix') {
        requireValue(text(data.findings), 'Missing review findings link');
        active.findings = data.findings;
        if (active.round >= 2) { state.next = 'park'; active.reason = 'Review limit'; return; }
        active.round++;
        state.next = 'fix';
        return;
      }
      break;
    case 'merge':
      if (route === 'check') { state.next = 'check'; return; }
      if (route === 'fix') {
        requireValue(text(data.check) && text(data.findings), 'Missing CI check name or findings link');
        active.findings = data.findings;
        const previous = Object.hasOwn(active.ciFailures, data.check) ? active.ciFailures[data.check] : 0;
        active.ciFailures = { ...active.ciFailures, [data.check]: previous + 1 };
        state.next = previous >= 2 ? 'park' : 'fix';
        if (state.next === 'park') active.reason = 'CI retry limit';
        return;
      }
      if (route === 'merged') {
        requireValue(head === active.head, 'Unverified merge head');
        state.next = 'cleanup';
        return;
      }
      break;
    case 'cleanup':
      if (route === 'merged') return outcome(state, data);
      break;
    case 'retro':
      if (route === 'report') { state.retro = data.link ?? null; state.next = 'report'; return; }
      break;
    case 'report':
      if (route === 'done') {
        requireValue(Array.isArray(data.gates) && data.gates.every(text), 'Expected ordered gate references');
        requireValue(state.gates.every((gate, index) => data.gates[index] === gate), 'Cannot replace earlier gates');
        state.gates = data.gates;
        state.next = 'done';
        return boundary(state, data);
      }
      break;
  }
  throw new Error(`Invalid transition: ${state.next} → ${route}`);
}

function finish(state, ticket, data) {
  requireValue(state.ticket && state.ticket === ticket, 'Stale or completed worker ticket');
  record(state, data, false);
  return transition(state, data);
}

// Recovery is explicit: never re-issue a live ticket or treat a checkpoint as a merge approval.
function recover(state, data) {
  requireValue(state.next !== 'done' && text(data.evidence), 'Reconciliation evidence required for unfinished work');
  if (state.ticket) record(state, data, true);
  if (state.active) state.active.reconciled = data.evidence;
  if (state.active?.pr && data.route === 'cleanup') {
    requireValue(data.pr === state.active.pr, 'Wrong merged PR');
    state.next = 'cleanup';
  } else if (state.next === 'wait' && data.route === 'answers') {
    state.kickoff.answer = data.evidence;
    state.next = 'answers';
  } else if (data.route === 'resume') {
    if (['merge', 'review'].includes(state.next)) state.next = 'check';
  } else if (state.next === 'build' && data.route === 'check' && number(data.pr)) {
    state.active.pr = data.pr;
    state.next = 'check';
  } else if (state.active && state.next !== 'cleanup' && data.route === 'parked') {
    return outcome(state, data);
  } else {
    throw new Error('Invalid recovery route');
  }
}

function evidence(state) {
  const reviews = {}, exceptions = [], byWorker = {}, byIssue = {};
  const counts = { merged: 0, parked: 0, closed: 0 };
  for (const result of Object.values(state.results)) counts[result.status]++;
  let measured = 0, total = 0, attempts = 0;
  const events = Object.values(state.events);
  for (const { id, worker, issue, tokens: legacy, metrics, ...facts } of events) {
    const tokens = metrics?.worker?.total ?? legacy;
    attempts++;
    if (worker === 'review' && issue) reviews[issue] = (reviews[issue] || 0) + 1;
    if (Object.keys(facts).length) exceptions.push({ worker, issue, ...facts });
    if (tokens === undefined) continue;
    measured++;
    total += tokens;
    byWorker[worker] = (byWorker[worker] || 0) + tokens;
    if (issue) byIssue[issue] = (byIssue[issue] || 0) + tokens;
  }
  return { counts, reviews, exceptions, usage: { measured, attempts, total, byWorker, byIssue },
    telemetry: summarize(events, state.switchRequests ?? 0) };
}

module.exports = { start, status, claim, finish, recover, evidence };
