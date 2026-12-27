'use strict';

// The caller obtains and verifies evidence; this function never performs a merge.
function assess(input) {
  const result = (route, reason, extra = {}) => ({ route, reason, ...extra });
  if (!input || !['agent', 'human'].includes(input.policy) || !['interview', 'autopilot', 'headless'].includes(input.mode)) return result('park', 'unknown merge policy or mode');
  if (input.policy === 'human') return result('park', 'human must review and merge');
  const sha = input.head;
  if (typeof sha !== 'string' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(sha) || input.localHead !== sha || input.prHead !== sha) return result('check', 'head missing or changed');
  if (!input.localChecks || input.localChecks.head !== sha || input.localChecks.passed !== true) return result('check', 'local checks missing or stale');
  if (!input.review || input.review.head !== sha || input.review.verdict !== `APPROVE ${sha}` || input.review.independent !== true) return result('check', 'independent review missing or stale');
  const diff = input.diff;
  if (!diff || diff.head !== sha || diff.complete !== true || !Array.isArray(diff.pages) || !Number.isSafeInteger(diff.total) || diff.total < 0 || !Array.isArray(input.protectedPaths)) return result('park', 'diff or protected-path policy unavailable');
  if (!diff.pages.every(Array.isArray)) return result('park', 'invalid diff pages');
  const files = diff.pages.flat();
  if (files.length !== diff.total || files.some(f => !f || typeof f.filename !== 'string' || !f.filename || !['added', 'removed', 'modified', 'renamed', 'copied', 'changed', 'unchanged'].includes(f.status) || (f.status === 'renamed' && (typeof f.previous_filename !== 'string' || !f.previous_filename))) || new Set(files.map(f => f.filename)).size !== files.length) return result('park', 'incomplete diff');
  if (input.protectedPaths.some(p => typeof p !== 'string' || !p || p.startsWith('/') || p.includes('..'))) return result('park', 'invalid protected-path policy');
  const patterns = input.protectedPaths.map(pattern => {
    if (pattern.endsWith('/')) pattern += '**';
    let regex = '^';
    for (let i = 0; i < pattern.length; i++) {
      const c = pattern[i];
      if (c === '*') {
        if (pattern[i + 1] === '*') {
          i++;
          if (pattern[i + 1] === '/') { i++; regex += '(?:.*/)?'; } else regex += '.*';
        } else regex += '[^/]*';
      } else if (c === '?') regex += '[^/]';
      else regex += c.replace(/[\\^$+?.()|{}[\]]/g, '\\$&');
    }
    return new RegExp(regex + '$', 's');
  });
  const paths = files.flatMap(f => f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]);
  const protectedFiles = paths.filter(path => patterns.some(pattern => pattern.test(path)));
  if (protectedFiles.length && input.mode !== 'interview') {
    // A human pre-approval covers one issue, exact paths (no patterns) and named new packages.
    const names = list => Array.isArray(list) && list.every(n => typeof n === 'string' && n);
    const { approval, issue, newPackages } = input;
    const valid = approval && Number.isSafeInteger(issue) && issue > 0 && approval.issue === issue && typeof approval.ref === 'string' && approval.ref && names(approval.paths) && names(approval.packages);
    const uncovered = protectedFiles.find(path => !valid || !approval.paths.includes(path));
    if (uncovered) return result('park', 'protected path requires human merge decision', { path: uncovered });
    if (!names(newPackages)) return result('park', 'new packages not established');
    const extra = newPackages.find(name => !approval.packages.includes(name));
    if (extra) return result('park', 'new package requires human merge decision', { package: extra });
  }
  const ci = input.ci;
  if (!ci || ci.head !== sha) return result('check', 'CI evidence missing or stale');
  if (ci.expectedEstablished !== true || !Array.isArray(ci.expected) || !Array.isArray(ci.checks) || ci.expected.some(n => typeof n !== 'string' || !n) || new Set(ci.expected).size !== ci.expected.length) return result('park', 'expected CI checks not established');
  if (ci.complete !== true) return result('park', 'CI evidence incomplete');
  const attempts = input.attempts || {};
  const failed = (name, reason) => result((Number.isInteger(attempts[name]) && attempts[name] >= 3) ? 'park' : 'fix', reason, { check: name, attempts: Number.isInteger(attempts[name]) ? attempts[name] : 0 });
  for (const name of ci.expected) {
    const found = ci.checks.filter(c => c && (c.name || c.context) === name);
    if (found.length !== 1) return failed(name, found.length ? 'ambiguous CI check' : 'missing CI check');
    const check = found[0];
    if (check.head !== sha) return result('check', 'CI check evidence stale', { check: name });
    const state = String(check.conclusion || check.state || '').toLowerCase();
    if (['pending', 'queued', 'in_progress', 'requested', 'waiting'].includes(state)) return result('check', 'CI check pending', { check: name });
    if (state === 'success') continue;
    if (state === 'skipped') {
      const rules = Array.isArray(ci.skipPolicies) ? ci.skipPolicies.filter(p => p && p.check === name) : [];
      const rule = rules.length === 1 && rules[0];
      if (rule && typeof rule.policyRef === 'string' && rule.policyRef && typeof rule.condition === 'string' && rule.condition && rule.verifiedHead === sha && typeof rule.diffEvidence === 'string' && rule.diffEvidence && typeof rule.ciEvidence === 'string' && rule.ciEvidence && Array.isArray(rule.requires) && rule.requires.every(n => typeof n === 'string' && n !== name && ci.expected.includes(n)) && ci.expected.filter(n => n !== name).every(n => ci.checks.filter(c => c && (c.name || c.context) === n && c.head === sha && String(c.conclusion || c.state || '').toLowerCase() === 'success').length === 1)) continue;
      return failed(name, 'skip policy or verification missing');
    }
    return failed(name, `CI check ${state || 'unknown'}`);
  }
  // Unexpected reported checks may still be required by branch protection; never ignore a failure.
  for (const check of ci.checks) {
    if (!check || typeof (check.name || check.context) !== 'string' || check.head !== sha) return result('park', 'invalid CI check evidence');
    if (!ci.expected.includes(check.name || check.context)) return result('park', 'unexpected CI check; establish policy', { check: check.name || check.context });
  }
  return result('merge', 'evidence meets merge policy');
}

module.exports = { assess };
if (require.main === module) {
  try {
    const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    process.stdout.write(JSON.stringify(assess(input)) + '\n');
  } catch (error) {
    process.stderr.write(`merge evidence: ${error.message}\n`);
    process.exitCode = 1;
  }
}
