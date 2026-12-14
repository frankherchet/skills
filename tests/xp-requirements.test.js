const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const helper = path.join(__dirname, '../plugins/xp/skills/xp-refine/scripts/requirement-ids.cjs');
const example = fs.readFileSync(path.join(__dirname, '../plugins/xp/skills/xp-setup/references/requirements.example.yaml'), 'utf8');
function project(t, initial = example) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'xp-req-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Test');
  const write = (text) => fs.writeFileSync(path.join(cwd, 'requirements.yaml'), text);
  const commit = () => { git('add', 'requirements.yaml'); git('commit', '-qm', 'requirements'); };
  write(initial); commit(); git('branch', 'default');
  const call = (command, ref = 'default') => spawnSync(process.execPath, [helper, command, 'requirements.yaml', ref], { cwd, encoding: 'utf8' });
  return { git, write, commit, call };
}
const entry = (id, criterion = `${id}.1`) => `  - id: ${id}\n    status: obsolete\n    acceptance:\n      - id: ${criterion}\n        text: See REQ-999.9\n`;

test('next reads the example, retired entries and default without counting references', (t) => {
  const p = project(t, example + '\n' + entry('REQ-009'));
  p.write(example + '\n' + entry('REQ-005') + '    description: >\n      - id: REQ-999\n');
  const result = p.call('next');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'REQ-010');
});

test('check finds concurrent requirement and criterion additions but not inherited IDs or references', (t) => {
  const p = project(t, example);
  p.write(example.replace('    depends_on:', '      - id: REQ-002.2\n        text: Head\n    depends_on:') + '\n' + entry('REQ-003'));
  p.commit();
  p.git('checkout', '-q', 'default');
  p.write(example.replace('    depends_on:', '      - id: REQ-002.2\n        text: Default\n    depends_on:') + '\n' + entry('REQ-003'));
  p.commit(); p.git('checkout', '-q', '-');
  const result = p.call('check');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).collisions, ['REQ-002.2', 'REQ-003', 'REQ-003.1']);
});

test('check accepts unchanged and independent IDs', (t) => {
  const p = project(t, 'requirements: []\n');
  p.write('requirements:\n' + entry('REQ-001')); p.commit();
  p.git('checkout', '-q', 'default'); p.write('requirements:\n' + entry('REQ-002')); p.commit(); p.git('checkout', '-q', '-');
  const result = p.call('check');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).collisions, []);
});

test('check treats a file absent at the merge base as empty', (t) => {
  const p = project(t);
  p.git('rm', '-q', 'requirements.yaml'); p.git('commit', '-qm', 'remove file');
  p.git('branch', '-f', 'default', 'HEAD');
  p.write('requirements:\n' + entry('REQ-001')); p.commit();
  p.git('checkout', '-q', 'default');
  p.write('requirements:\n' + entry('REQ-001').replace('status: obsolete', 'status: accepted')); p.commit();
  p.git('checkout', '-q', '-');
  const result = p.call('check');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).collisions, ['REQ-001', 'REQ-001.1']);
});

test('invalid layouts, duplicate IDs and mismatched criteria fail clearly', (t) => {
  const p = project(t);
  for (const [yaml, error] of [
    ['requirements: [{id: REQ-001}]\n', /unsupported|expected/],
    ['requirements: []\n' + entry('REQ-001'), /empty requirements/],
    ['requirements:\n' + entry('REQ-001') + entry('REQ-001'), /duplicate requirement/],
    ['requirements:\n' + entry('REQ-001', 'REQ-002.1'), /does not belong/],
    ['requirements:\n' + entry('REQ-001').replace('        text:', '      - id: REQ-001.1\n        text:'), /duplicate criterion/],
  ]) {
    p.write(yaml);
    const result = p.call('next');
    assert.equal(result.status, 2);
    assert.match(result.stderr, error);
  }
  assert.equal(p.call('next', 'missing-ref').status, 2);
});
