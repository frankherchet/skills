'use strict';

// Edges point from work to the work that must finish first.
function graph({ issues, byNumber, inScope, parked, rank, scope, repo }) {
  const scoped = issues.filter(issue => inScope(issue) && issue.state?.toLowerCase() !== 'closed').sort((a, b) => a.number - b.number);
  const reachable = new Map();
  const edges = new Map();
  const dependents = new Map();
  const missing = [];
  const external = [];
  const incomplete = new Set();
  const invalid = new Set();
  const crossScope = [];
  const inversions = [];
  const queue = [...scoped];
  for (let i = 0; i < queue.length; i++) {
    const issue = queue[i];
    if (reachable.has(issue.number)) continue;
    reachable.set(issue.number, issue);
    if (!issue.valid || (issue.state && !['open', 'closed'].includes(issue.state.toLowerCase()))) invalid.add(issue.number);
    if (issue.dependencyIncomplete || (issue.blocked && (!Array.isArray(issue.dependencyIssues) || !issue.dependencyIssues.some(dep => dep.state !== 'closed')))) incomplete.add(issue.number);
    for (const dep of issue.dependencyIssues ?? []) {
      if (dep.local !== true && dep.state !== 'closed') {
        external.push({ issue: issue.number, repo: dep.repo ?? null, number: dep.number ?? null, state: dep.state ?? null });
      }
      const local = byNumber.get(dep.number);
      if (typeof dep.local !== 'boolean' || !dep.repo || !dep.number || !['open', 'closed'].includes(dep.state) ||
          (repo && dep.local !== (dep.repo.toLowerCase() === repo.toLowerCase())) ||
          (dep.local && (!issue.dependencies.includes(dep.number) || (local?.state && local.state.toLowerCase() !== dep.state)))) {
        incomplete.add(issue.number);
      }
    }
    const targets = [];
    for (const number of [...new Set(issue.dependencies)].sort((a, b) => a - b)) {
      const dep = byNumber.get(number);
      if (!dep) { missing.push({ issue: issue.number, dependency: number }); continue; }
      if (dep.state?.toLowerCase() === 'closed') continue;
      targets.push(number);
      if (!dependents.has(number)) dependents.set(number, []);
      dependents.get(number).push(issue.number);
      if (!inScope(dep)) crossScope.push({ issue: issue.number, dependency: number });
      if (issue.valid && dep.valid && rank(issue) < rank(dep)) inversions.push({ issue: issue.number, dependency: number });
      queue.push(dep);
    }
    edges.set(issue.number, targets);
  }
  for (const number of scope.issues ?? []) if (!byNumber.has(number)) missing.push({ issue: null, dependency: number });

  // Strongly connected components describe cycles once, including self-loops.
  let next = 0;
  const index = new Map(), low = new Map(), stack = [], onStack = new Set(), cycles = [];
  function visit(number) {
    index.set(number, next); low.set(number, next++); stack.push(number); onStack.add(number);
    for (const dependency of edges.get(number) ?? []) {
      if (!index.has(dependency)) { visit(dependency); low.set(number, Math.min(low.get(number), low.get(dependency))); }
      else if (onStack.has(dependency)) low.set(number, Math.min(low.get(number), index.get(dependency)));
    }
    if (low.get(number) !== index.get(number)) return;
    const component = [];
    let member;
    do { member = stack.pop(); onStack.delete(member); component.push(member); } while (member !== number);
    component.sort((a, b) => a - b);
    if (component.length > 1 || (edges.get(number) ?? []).includes(number)) cycles.push(component);
  }
  for (const number of [...reachable.keys()].sort((a, b) => a - b)) if (!index.has(number)) visit(number);
  cycles.sort((a, b) => a[0] - b[0]);

  // Propagate from actual human gates, not from every issue in a long chain.
  const gated = new Map();
  for (const gate of reachable.values()) {
    if (!parked(gate)) continue;
    const seen = new Set(), pending = [gate.number];
    while (pending.length) {
      const number = pending.pop();
      if (seen.has(number)) continue;
      seen.add(number);
      if (number !== gate.number || gate.type !== 'epic') {
        if (!gated.has(number)) gated.set(number, []);
        gated.get(number).push(gate.number);
      }
      for (const child of dependents.get(number) ?? []) pending.push(child);
    }
  }
  const gates = scoped.filter(issue => gated.has(issue.number)).map(({ number }) => ({
    issue: number, blockers: gated.get(number).sort((a, b) => a - b),
  }));
  const pairSort = (a, b) => (a.issue ?? 0) - (b.issue ?? 0) || a.dependency - b.dependency;
  missing.sort(pairSort); crossScope.sort(pairSort); inversions.sort(pairSort);
  external.sort((a, b) => a.issue - b.issue || String(a.repo ?? '').localeCompare(String(b.repo ?? '')) || (a.number ?? 0) - (b.number ?? 0));
  const incompleteList = [...incomplete].sort((a, b) => a - b);
  const invalidList = [...invalid].sort((a, b) => a - b);
  const unresolved = new Set([...missing, ...external].map(item => item.issue));
  const executable = scoped.filter(({ number, type, status }) =>
    type !== 'epic' && status === 'ready' && !invalid.has(number) && !gated.has(number) &&
    !edges.get(number).length && !unresolved.has(number) && !incomplete.has(number)
  ).map(issue => issue.number);
  return {
    ok: scoped.length > 0 && !missing.length && !crossScope.length && !external.length && !incompleteList.length && !invalidList.length && !cycles.length && !inversions.length && !gates.length,
    empty: scoped.length === 0, scoped: scoped.map(issue => issue.number), executable, missing, crossScope, external,
    incomplete: incompleteList, invalid: invalidList, cycles, inversions, gates,
  };
}

module.exports = { graph };
