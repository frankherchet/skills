'use strict';

// Input includes cache hits/writes. They are breakdowns, never extra tokens.
function usage(raw, legacyTotal) {
  if (raw === undefined && legacyTotal === undefined) return;
  if (raw === undefined) raw = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid measured usage');
  const { input, output, cacheRead, cacheWrite, total = legacyTotal } = raw;
  const counts = { input, output, cacheRead, cacheWrite, total };
  if (Object.keys(raw).some(key => !Object.hasOwn(counts, key)) ||
      Object.values(counts).some(n => n !== undefined && (!Number.isSafeInteger(n) || n < 0)) ||
      (legacyTotal !== undefined && legacyTotal !== total)) throw new Error('Invalid measured usage');

  const cached = (cacheRead ?? 0) + (cacheWrite ?? 0);
  const known = (input ?? cached) + (output ?? 0);
  const complete = input !== undefined && output !== undefined;
  if (!Number.isSafeInteger(known) || (input !== undefined && cached > input) ||
      (total !== undefined && (known > total || (complete && known !== total)))) {
    throw new Error('Inconsistent token counts');
  }
  if (complete) counts.total = known;
  return counts;
}

function measurement(dispatch, data, recovered) {
  const { actualModel, fallback, contextSwitches } = data;
  if (actualModel !== undefined && (typeof actualModel !== 'string' || !actualModel.trim() || actualModel.length > 200)) throw new Error('Invalid actual model');
  if (fallback !== undefined && typeof fallback !== 'boolean') throw new Error('Invalid model fallback');
  if (contextSwitches !== undefined && (!Number.isSafeInteger(contextSwitches) || contextSwitches < 0)) throw new Error('Invalid context switch count');
  const elapsed = Date.now() - dispatch?.startedAt;
  return {
    host: dispatch?.host, tier: dispatch?.tier, requested: dispatch?.requested, actualModel, fallback,
    durationMs: !recovered && elapsed >= 0 ? elapsed : undefined,
    worker: usage(data.usage, data.tokens), coordinator: usage(data.coordinator), contextSwitches,
  };
}

function add(group, key, value) {
  if (value === undefined) return;
  const counter = group[key] ??= { total: 0, measured: 0 };
  counter.total += value;
  counter.measured++;
}

function summarize(events, requestedSwitches) {
  const worker = {}, coordinator = {}, durationMs = { byWorker: {}, byIssue: {} };
  const models = new Map(), context = { requested: requestedSwitches };
  for (const { worker: role, issue, metrics, tokens } of events) {
    if (!metrics) {
      add(worker, 'total', tokens); // Checkpoints created before per-field telemetry.
      continue;
    }
    for (const [field, n] of Object.entries(metrics.worker ?? {})) add(worker, field, n);
    for (const [field, n] of Object.entries(metrics.coordinator ?? {})) add(coordinator, field, n);
    add(context, 'confirmed', metrics.contextSwitches);
    add(durationMs.byWorker, role, metrics.durationMs);
    if (issue) add(durationMs.byIssue, issue, metrics.durationMs);
    const { host, tier, requested, actualModel, fallback } = metrics;
    const key = JSON.stringify([host, tier, requested, actualModel]);
    if (!models.has(key)) models.set(key, { host, tier, requested, actualModel, attempts: 0 });
    const route = models.get(key);
    route.attempts++;
    if (fallback !== undefined) add(route, 'fallbacks', Number(fallback));
  }
  return { worker, coordinator, durationMs, context, models: [...models.values()] };
}

module.exports = { measurement, summarize };
