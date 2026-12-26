// Run from any directory: node scripts/generate-changelog.js [--check]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const data = require('../client/src/components/Changelog/changelogData.json');
const audit = require('../docs/changelog-commits.json');
const entries = new Map(data.entries.map(entry => [entry.id, entry]));
const seen = new Set();
const counts = new Map();
assert.equal(entries.size, data.entries.length, 'Unique milestone IDs');
assert.equal(audit.auditedThrough, data.auditedThrough, 'Audit snapshot matches');
assert.equal(audit.commits.length, data.totalCommits, 'All commits accounted for');
for (const commit of audit.commits) {
  assert.match(commit.sha, /^[a-f0-9]{40}$/);
  assert(!seen.has(commit.sha), 'Duplicate commit: ' + commit.sha);
  assert(entries.has(commit.milestone), 'Missing milestone: ' + commit.milestone);
  seen.add(commit.sha);
  counts.set(commit.milestone, (counts.get(commit.milestone) || 0) + 1);
}
for (const entry of data.entries) assert.equal(counts.get(entry.id), entry.commitCount, 'Milestone commit count: ' + entry.id);
const internalCount = audit.commits.filter(c => entries.get(c.milestone).scope === 'internal').length;
assert.equal(internalCount, data.internalCommits);
assert.equal(audit.commits.length - internalCount, data.productCommits);
const dates = entry => entry.firstDate === entry.date ? entry.date : entry.firstDate + ' – ' + entry.date;
const safe = value => String(value).replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
const lines = [
  '# PlanWise Changelog',
  '',
  'A source-based history of PlanWise, from the first prototype to the current calendar, journal and planning experience.',
  '',
  '## Audit coverage',
  '',
  '- Repository: AdelineMiao/PlanWise.',
  '- Snapshot: `' + data.auditedBranch + '` at `' + data.auditedThrough + '` (before this changelog was added).',
  '- **' + data.totalCommits + ' unique historical commits** across ' + audit.branches.length + ' visible branches: ' + data.productCommits + ' in the current product branch ancestry and ' + data.internalCommits + ' unique commits in a separate QA tooling branch.',
  '- Milestone dates use UTC+8 (Asia/Shanghai); the commit index records exact GitHub commit timestamps in UTC. These dates are development milestones, not verified production deployment dates. No version numbers or official release tags are inferred.',
  '- Several commits that belong to the same feature are grouped into one product update. All audited commits remain individually listed below; sensitive file contents and credentials are not included.',
  '',
  '## Product updates',
  '',
];
for (const entry of data.entries) {
  lines.push('### ' + dates(entry) + ' — ' + entry.title + (entry.scope === 'internal' ? ' [Internal / separate branch]' : ''), '',
    entry.summary, '', ...entry.changes.map(([kind, text]) => '- **' + kind + ':** ' + text), '', 'Source: ' + entry.commitCount + ' commit(s); see the commit index below.', '');
}
lines.push('## Complete commit index', '', '| Commit | UTC time | Milestone | Original subject |', '|---|---|---|---|');
for (const commit of [...audit.commits].sort((a,b) => b.date.localeCompare(a.date))) {
  lines.push('| `' + commit.sha.slice(0,7) + '` | ' + commit.date.replace('T',' ').replace('Z','') + ' | ' + safe(entries.get(commit.milestone).title) + ' | ' + safe(commit.subject) + ' |');
}
lines.push('', 'Full commit IDs and the branch audit snapshot are in [docs/changelog-commits.json](docs/changelog-commits.json).', '', '## Maintaining this changelog', '',
  'The public `/changelog` page reads [changelogData.json](client/src/components/Changelog/changelogData.json). Add or revise milestone summaries there and add the corresponding commits to the audit manifest. Keep counts and the audited-through SHA in sync, then run:', '',
  '```bash', 'node scripts/generate-changelog.js', 'node scripts/generate-changelog.js --check', '```', '',
  'The page is static and does not query GitHub or require a GitHub credential at runtime. This changelog records the history before the documentation/page commit itself; include that commit in the next audit when the next update is made.', '');
const output = lines.join('\n');
const target = path.join(root, 'CHANGELOG.md');
if (process.argv.includes('--check')) assert.equal(fs.readFileSync(target, 'utf8'), output, 'CHANGELOG.md is out of date');
else fs.writeFileSync(target, output);
console.log('Verified ' + audit.commits.length + ' distinct commits across ' + data.entries.length + ' milestones.');
