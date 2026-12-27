// Run from any directory: node scripts/generate-changelog.js [--check]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const data = require('../client/src/components/Changelog/changelogData.json');
const audit = require('../docs/changelog-commits.json');
const entries = new Map(data.entries.map(entry => [entry.version, entry]));
const ids = new Set();
const milestones = new Map();
const seen = new Set();
const counts = new Map();

assert.equal(entries.size, data.entries.length, 'Unique version labels');
assert.equal(audit.auditedThrough, data.auditedThrough, 'Audit snapshot matches');
assert.equal(audit.commits.length, data.totalCommits, 'All commits accounted for');
let previous = null;
for (const entry of data.entries) {
  assert.match(entry.version, /^v\d+\.\d+(?:\.[1-9]\d*)?$/);
  assert(!ids.has(entry.id), 'Unique version anchors'); ids.add(entry.id);
  const [major, minor, patch = 0] = entry.version.slice(1).split('.').map(Number);
  const numeric = [major, minor, patch];
  if (previous) {
    const firstDifference = previous.findIndex((part, index) => part !== numeric[index]);
    assert(firstDifference !== -1 && previous[firstDifference] > numeric[firstDifference], 'Versions must be newest first');
  }
  previous = numeric;
  for (const milestone of entry.milestones) {
    assert(!milestones.has(milestone), 'Milestone must belong to one version: ' + milestone);
    milestones.set(milestone, entry.version);
  }
}
for (const commit of audit.commits) {
  assert.match(commit.sha, /^[a-f0-9]{40}$/);
  assert(!seen.has(commit.sha), 'Duplicate commit: ' + commit.sha);
  assert(entries.has(commit.version), 'Missing version: ' + commit.version);
  assert.equal(milestones.get(commit.milestone), commit.version, 'Commit assignment: ' + commit.sha);
  assert(['internal', 'product'].includes(commit.scope), 'Explicit scope: ' + commit.sha);
  seen.add(commit.sha);
  counts.set(commit.version, (counts.get(commit.version) || 0) + 1);
}
for (const [index, entry] of data.entries.entries()) {
  assert.equal(counts.get(entry.version) || 0, entry.commitCount, 'Version commit count: ' + entry.version);
  assert(index === 0 || entry.commitCount > 0, 'Only the newest release can await its commit SHA');
}
const internalCount = audit.commits.filter(c => c.scope === 'internal').length;
assert.equal(internalCount, data.internalCommits);
assert.equal(audit.commits.length - internalCount, data.productCommits);

const lines = [
  '# PlanWise Changelog',
  '',
  'Product updates grouped by version, with the newest version first.',
  '',
  'Version labels describe product milestones and ongoing releases, independently of GitHub tags and npm package versions.',
  '',
];
for (const entry of data.entries) {
  lines.push('## ' + entry.version + ' — ' + entry.title, '', entry.summary, '',
    ...entry.changes.map(([kind, description]) => '- **' + kind + ':** ' + description), '');
}
lines.push('## Technical history', '',
  'The internal [commit audit](docs/changelog-commits.json) preserves ' + data.totalCommits + ' unique historical commits across ' + audit.branches.length + ' branches, including separately marked QA tooling. Timestamps and individual commit subjects are deliberately omitted from the product-facing changelog.',
  '', 'The website reads [changelogData.json](client/src/components/Changelog/changelogData.json). For future updates, use the release workflow in [AGENTS.md](AGENTS.md), then run:', '',
  '```bash', 'node scripts/release-changelog.js release-notes.json', 'node scripts/generate-changelog.js --check', '```', '',
  'The newest release may await its actual commit SHA until the next update. The log is static and does not fetch GitHub at runtime.', '');
const output = lines.join('\n');
const target = path.join(root, 'CHANGELOG.md');
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(target, 'utf8'), output, 'CHANGELOG.md is out of date');
else fs.writeFileSync(target, output);
console.log('Verified ' + audit.commits.length + ' distinct commits across ' + data.entries.length + ' versions.');
