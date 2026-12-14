'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const run = (...args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 128 * 1024 * 1024 }));
const github = {
  get: endpoint => run('api', endpoint),
  pages: endpoint => run('api', '--paginate', '--slurp', endpoint).flat(),
  graphql: (query, { owner, name }) => run('api', 'graphql', '-f', `query=${query}`, '-f', `owner=${owner}`, '-f', `name=${name}`),
};

function compactIssue(issue) {
  const { number, state, labels, milestone, assignees, issue_dependencies_summary, pull_request } = issue;
  if (pull_request) return { number, pull_request: true };
  return {
    number, state, issue_dependencies_summary,
    labels: labels.map(label => typeof label === 'string' ? label : label.name),
    milestone: milestone && { number: milestone.number, title: milestone.title, due_on: milestone.due_on },
    assignees: assignees.map(a => typeof a === 'string' ? a : a.login),
  };
}

// A 304 saves the response body; never use cached data without a successful revalidation.
function revalidatedPages(endpoint, previous, single = false) {
  const pages = [];
  const records = [];
  for (let number = 1; ; number++) {
    const old = previous?.[number - 1];
    const args = ['api', '--include', single ? endpoint : `${endpoint}&page=${number}`];
    if (typeof old?.etag === 'string' && !/[\r\n]/.test(old.etag) && Array.isArray(old.items) && typeof old.next === 'boolean') args.push('-H', `If-None-Match: ${old.etag}`);
    let text;
    try {
      text = execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 128 * 1024 * 1024 });
    } catch (error) {
      text = error.stdout?.toString() ?? '';
      if (!/^HTTP\/[\d.]+ 304\b/.test(text)) throw error;
    }
    const split = text.search(/\r?\n\r?\n/);
    if (split < 0) throw new Error('Invalid GitHub response');
    const headers = text.slice(0, split);
    const status = Number(headers.match(/^HTTP\/[\d.]+ (\d+)/)?.[1]);
    let current;
    if (status === 304 && old && Array.isArray(old.items) && typeof old.next === 'boolean') current = old;
    else if (status === 200) {
      const body = text.slice(split).replace(/^\r?\n\r?\n/, '');
      const parsed = JSON.parse(body);
      const items = single ? [parsed] : parsed;
      if (!Array.isArray(items) || items.some(item => !item || !Number.isSafeInteger(item.number))) throw new Error('Invalid GitHub issue page');
      current = { items: items.map(compactIssue), etag: headers.match(/^etag:\s*(.+)$/im)?.[1]?.trim() ?? null, next: !single && /^link:.*rel="next"/im.test(headers) };
    } else throw new Error(`GitHub issue page returned ${status || 'invalid status'}`);
    pages.push(current);
    records.push(...current.items);
    if (!current.next && current.items.length < 100) break;
  }
  return { pages, records };
}

function cacheFile(config, identity) {
  if (config.cache === false) return null;
  let dir;
  try { dir = path.join(execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), 'xp-issues'); }
  catch { return null; }
  const key = crypto.createHash('sha256').update(JSON.stringify([process.env.GH_HOST ?? 'github.com', identity, config.repo.toLowerCase(), config.scope ?? {}])).digest('hex');
  return path.join(dir, `${key}.json`);
}

// Query only scoped issues. Aliases batch independent connections, including overflow pages.
function associatePulls(issues, config, transport) {
  const [owner, name] = config.repo.split('/');
  const pending = issues.filter(issue => issue.state === 'open').map(issue => ({ issue, after: null }));
  for (let offset = 0; offset < pending.length;) {
    const batch = pending.slice(offset, offset + 50);
    offset += batch.length;
    const fields = batch.map(({ issue, after }, i) => {
      if (!Number.isSafeInteger(issue.number) || issue.number <= 0) throw new Error('Invalid GitHub issue number');
      return `i${i}:issue(number:${issue.number}) {
        closedByPullRequestsReferences(first:50,after:${JSON.stringify(after)}) {
          nodes { number repository { nameWithOwner } }
          pageInfo { hasNextPage endCursor }
        }
      }`;
    });
    const query = `query($owner:String!,$name:String!) { repository(owner:$owner,name:$name) { ${fields.join('\\n')} } }`;
    const result = transport.graphql(query, { owner, name });
    if (result.errors?.length) throw new Error('GitHub pull request association query failed');
    for (const [i, { issue, after }] of batch.entries()) {
      const connection = result.data?.repository?.[`i${i}`]?.closedByPullRequestsReferences;
      if (!connection) throw new Error(`Missing pull request associations for #${issue.number}`);
      for (const pr of connection.nodes) {
        if (pr.repository.nameWithOwner.toLowerCase() === config.repo.toLowerCase()) issue.prs.push(pr.number);
      }
      const { hasNextPage, endCursor } = connection.pageInfo;
      if (hasNextPage) {
        if (!endCursor || endCursor === after) throw new Error('Incomplete pull request pagination');
        pending.push({ issue, after: endCursor });
      }
    }
  }
  for (const issue of issues) {
    const override = config.overrides?.[issue.number];
    issue.prs = [...new Set([...issue.prs, ...(override?.prs ?? [])])].sort((a, b) => a - b);
    issue.hasPR = issue.prs.length > 0 || override?.hasPR === true;
  }
}

function collect(config, transport = github) {
  if (typeof config.repo !== 'string' || !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(config.repo) || ['.', '..'].includes(config.repo.split('/')[1])) throw new Error('repo must be owner/name');
  const scope = config.scope ?? {};
  if (scope.issues !== undefined && (!Array.isArray(scope.issues) || scope.issues.some(n => !Number.isSafeInteger(n) || n <= 0))) throw new Error('scope.issues must be an array of issue numbers');
  const base = `repos/${config.repo}`;
  let milestone = scope.milestone;
  if (typeof milestone === 'string') {
    const matches = transport.pages(`${base}/milestones?state=all&per_page=100`).filter(m => m.title === milestone);
    if (matches.length !== 1) throw new Error('Milestone title must identify exactly one milestone');
    milestone = matches[0].number;
  }
  if (milestone != null && (!Number.isSafeInteger(milestone) || milestone <= 0)) throw new Error('scope.milestone must be a milestone number or title');
  const identity = config.cache !== false && transport === github ? transport.get('user').login : config.currentUser;
  const file = transport === github ? cacheFile(config, identity) : null;
  let savedPages = {};
  if (file) {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (saved.version === 2 && saved.pages && typeof saved.pages === 'object') savedPages = saved.pages;
    } catch { /* Missing or damaged cache is a cache miss. */ }
  }
  // The full scoped listing is authoritative: a since-only refresh cannot detect
  // deletions, transfers, or issues moved out of a milestone.
  const endpoint = `${base}/issues?state=open&per_page=100${milestone == null ? '' : `&milestone=${milestone}`}`;
  let records;
  const pageCache = {};
  const load = (key, single = false) => {
    if (!file) return (single ? [transport.get(key)] : transport.pages(key)).map(compactIssue);
    const refreshed = revalidatedPages(key, savedPages[key], single);
    pageCache[key] = refreshed.pages;
    return refreshed.records;
  };
  const singleIssue = number => load(`${base}/issues/${number}`, true)[0];
  const fix = config.defaultBranch?.red && config.defaultBranch.fixIssue;
  if (scope.issues) {
    records = [...new Set(scope.issues)].map(singleIssue);
    if (milestone != null && !config.graph) records = records.filter(issue => issue.milestone?.number === milestone || issue.number === fix);
  } else {
    records = load(endpoint);
  }
  records = records.filter(issue => !issue.pull_request);
  if (Number.isSafeInteger(fix) && fix > 0 && !records.some(issue => issue.number === fix)) {
    const record = singleIssue(fix);
    if (!record.pull_request) records.push(record);
  }
  const initialCount = records.length;
  const known = new Set(records.map(record => record.number));
  const issues = [];
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    const count = record.issue_dependencies_summary?.blocked_by;
    let deps;
    if (record.state === 'closed') deps = [];
    else if (config.graph || !Number.isSafeInteger(count) || count < 0) deps = transport.pages(`${base}/issues/${record.number}/dependencies/blocked_by?per_page=100`);
    const details = deps?.map(dep => {
      const repo = typeof dep.repository_url === 'string' ? dep.repository_url.match(/\/repos\/([^/]+\/[^/]+)\/?$/)?.[1] ?? null
        : typeof dep.html_url === 'string' ? dep.html_url.match(/^https?:\/\/[^/]+\/([^/]+\/[^/]+)\/issues\/\d+/)?.[1] ?? null : null;
      const local = repo == null ? null : repo.toLowerCase() === config.repo.toLowerCase();
      const number = Number.isSafeInteger(dep.number) && dep.number > 0 ? dep.number : null;
      const state = typeof dep.state === 'string' && ['open', 'closed'].includes(dep.state.toLowerCase()) ? dep.state.toLowerCase() : null;
      if (config.graph && local && number && !known.has(number)) {
        known.add(number);
        records.push(compactIssue(dep));
      }
      return { repo, number, state, local };
    });
    const blocked = details ? details.some(dep => dep.state !== 'closed' || dep.local == null || dep.number == null) : count > 0;
    const { number, state, labels, assignees, milestone } = record;
    const issue = { number, state, labels, milestone, assignees, blocked, hasPR: false, prs: [] };
    if (config.graph) {
      issue.outsideScope = index >= initialCount;
      issue.dependencies = [...new Set(details.filter(dep => dep.local === true && dep.number != null).map(dep => dep.number))].sort((a, b) => a - b);
      issue.dependencyIssues = details;
      issue.dependencyIncomplete = details.some(dep => dep.local == null || dep.number == null || dep.state == null) ||
        (state === 'open' && Number.isSafeInteger(count) && count !== details.filter(dep => dep.state === 'open').length);
    }
    issues.push(issue);
  }
  if (!config.graph) associatePulls(issues, config, transport);
  const currentUser = config.currentUser ?? identity ?? transport.get('user').login;
  if (file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}`;
    try { fs.writeFileSync(temporary, JSON.stringify({ version: 2, pages: pageCache }), { mode: 0o600 }); fs.renameSync(temporary, file); }
    finally { try { fs.unlinkSync(temporary); } catch {} }
  }
  const { repo, overrides, cache, ...rest } = config;
  return { ...rest, repo, currentUser, issues };
}
module.exports = { collect };
