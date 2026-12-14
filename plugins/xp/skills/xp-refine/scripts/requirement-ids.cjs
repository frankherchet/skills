#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

function parse(text, source) {
  const requirements = new Set();
  const criteria = new Set();
  let section = false, empty = false, requirement = null, acceptance = false, blockIndent = null;
  const fail = (line, reason) => { throw new Error(`${source}:${line}: ${reason}`); };
  for (const [index, raw] of text.replace(/\r\n/g, '\n').split('\n').entries()) {
    const line = index + 1;
    if (/\t/.test(raw)) fail(line, 'tabs are not supported');
    const indent = raw.length - raw.trimStart().length;
    if (blockIndent !== null) {
      if (!raw.trim() || indent > blockIndent) continue;
      blockIndent = null;
    }
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    if (/^(?:version:\s*1\s*(?:#.*)?|---|\.\.\.)$/.test(raw)) continue;
    if (/^requirements:\s*(?:#.*)?$/.test(raw)) { if (section) fail(line, 'duplicate requirements'); section = true; continue; }
    if (/^requirements:\s*\[\s*\]\s*(?:#.*)?$/.test(raw)) { if (section) fail(line, 'duplicate requirements'); section = true; empty = true; continue; }
    if (!section) fail(line, 'expected canonical requirements list');
    if (empty) fail(line, 'entries after empty requirements list');
    let match;
    if ((match = raw.match(/^  - id:\s*(REQ-[0-9]{3,})\s*(?:#.*)?$/))) {
      requirement = match[1]; acceptance = false;
      if (requirements.has(requirement)) fail(line, `duplicate requirement ${requirement}`);
      requirements.add(requirement); continue;
    }
    if ((match = raw.match(/^      - id:\s*(REQ-[0-9]{3,}\.[0-9]+)\s*(?:#.*)?$/))) {
      if (!requirement || !acceptance) fail(line, 'criterion outside acceptance');
      if (!match[1].startsWith(`${requirement}.`)) fail(line, `criterion ${match[1]} does not belong to ${requirement}`);
      if (criteria.has(match[1])) fail(line, `duplicate criterion ${match[1]}`);
      criteria.add(match[1]); continue;
    }
    if (requirement && /^    acceptance:\s*(?:\[\s*\])?\s*(?:#.*)?$/.test(raw)) { acceptance = true; continue; }
    if (requirement && (match = raw.match(/^    (title|type|priority|status|source|description|depends_on):\s*(.*?)\s*$/))) {
      acceptance = false;
    } else if (requirement && acceptance && (match = raw.match(/^        (text):\s*(.*?)\s*$/))) {
      // Criterion text is data, never an ID declaration.
    } else {
      fail(line, 'unsupported YAML layout; use canonical block-list format');
    }
    const value = match[2];
    if (/^[>|][+-]?(?:\s*#.*)?$/.test(value)) blockIndent = indent;
    else if (!value || /^[&*!{]/.test(value) || /^(?:["']).*\n/.test(value)) fail(line, 'unsupported YAML value');
    else if ((value.startsWith('"') && !/^"(?:[^"\\]|\\.)*"\s*(?:#.*)?$/.test(value)) || (value.startsWith("'") && !/^'(?:[^']|'')*'\s*(?:#.*)?$/.test(value))) fail(line, 'unsupported quoted value');
  }
  if (!section) fail(1, 'missing requirements');
  return { requirements, criteria };
}

function show(ref, file) {
  // A file introduced after the merge base has an empty prior ID set.
  git('rev-parse', '--verify', `${ref}^{commit}`);
  try { return execFileSync('git', ['show', `${ref}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch {
    const paths = git('ls-tree', '--name-only', ref, '--', file);
    if (!paths) return 'requirements: []\n';
    throw new Error(`cannot read ${file} at ${ref}`);
  }
}
function git(...args) { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
function main(args) {
  const [command, file, ref] = args;
  if (!file || !ref || args.length !== 3 || !['next', 'check'].includes(command)) throw new Error('usage: requirement-ids.cjs next <requirements-file> <default-ref> | check <repo-relative-requirements-file> <default-ref>');
  if (command === 'next') {
    const current = parse(fs.readFileSync(file, 'utf8'), file);
    const remote = parse(show(ref, file), `${ref}:${file}`);
    let max = 0n;
    for (const id of [...current.requirements, ...remote.requirements]) { const number = BigInt(id.slice(4)); if (number > max) max = number; }
    console.log(`REQ-${String(max + 1n).padStart(3, '0')}`);
    return;
  }
  const baseRef = git('merge-base', 'HEAD', ref);
  const base = parse(show(baseRef, file), `${baseRef}:${file}`);
  const head = parse(show('HEAD', file), `HEAD:${file}`);
  const remote = parse(show(ref, file), `${ref}:${file}`);
  const collisions = [];
  for (const kind of ['requirements', 'criteria']) {
    for (const id of head[kind]) if (!base[kind].has(id) && remote[kind].has(id)) collisions.push(id);
  }
  collisions.sort();
  console.log(JSON.stringify({ base: baseRef, collisions }));
  if (collisions.length) process.exitCode = 1;
}
try { main(process.argv.slice(2)); } catch (error) { console.error(`requirement-ids: ${error.message}`); process.exitCode = 2; }
