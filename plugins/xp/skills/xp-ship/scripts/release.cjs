'use strict';

// Accept a paginated gh api response or a complete gh issue list array.
function render(input) {
  const issues = Array.isArray(input) ? input : input && input.complete === true && Array.isArray(input.pages) && input.pages.every(Array.isArray) ? input.pages.flat() : null;
  if (!issues) throw new Error('expected a complete issue array or {complete:true,pages:[...]}');
  const groups = { Features: [], Fixes: [], Other: [] };
  const seen = new Set();
  for (const issue of issues) {
    if (!issue || !Number.isSafeInteger(issue.number) || issue.number < 1 || typeof issue.title !== 'string' || !issue.title.trim() || !Array.isArray(issue.labels) || issue.labels.some(label => !label || typeof label.name !== 'string') || seen.has(issue.number)) throw new Error('invalid or duplicate issue');
    seen.add(issue.number);
    const labels = new Set(issue.labels.map(label => label.name.toLowerCase()));
    const group = labels.has('type:feature') ? 'Features' : labels.has('type:bug') ? 'Fixes' : 'Other';
    groups[group].push(issue);
  }
  return Object.entries(groups).filter(([, values]) => values.length).map(([name, values]) => `## ${name}\n${values.sort((a, b) => a.number - b.number).map(issue => `- ${issue.title.replace(/[\r\n]+/g, ' ')} (#${issue.number})`).join('\n')}`).join('\n\n');
}
module.exports = { render };
if (require.main === module) {
  try {
    const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    process.stdout.write(render(input) + '\n');
  } catch (error) {
    process.stderr.write(`release notes: ${error.message}\n`);
    process.exitCode = 1;
  }
}
