// Usage: node scripts/release-changelog.js <notes.json> [--audit <audit.json>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const dataPath = path.join(root, 'client/src/components/Changelog/changelogData.json');
const auditPath = path.join(root, 'docs/changelog-commits.json');
const changelogPath = path.join(root, 'CHANGELOG.md');
const generator = path.join(__dirname, 'generate-changelog.js');
const categories = ['Calendar', 'AI & planning', 'Journal & Oura', 'Accounts & billing', 'Platform'];
const kinds = ['Added', 'Improved', 'Fixed', 'Security', 'Changed', 'Removed'];
const shaPattern = /^[a-f0-9]{40}$/;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function nextVersion(version, type) {
  assert.match(version, /^v\d+\.\d+(?:\.[1-9]\d*)?$/);
  assert(['major', 'minor', 'patch'].includes(type), 'Release type must be major, minor or patch');
  const [major, minor, patch = 0] = version.slice(1).split('.').map(Number);
  return type === 'major' ? `v${major + 1}.0` :
    type === 'minor' ? `v${major}.${minor + 1}` : `v${major}.${minor}.${patch + 1}`;
}

function prepareRelease(originalData, originalAudit, notes, history) {
  const data = structuredClone(originalData);
  const audit = structuredClone(originalAudit);
  const latest = data.entries[0];
  const version = nextVersion(latest.version, notes.type);
  assert(nonempty(notes.title) && nonempty(notes.summary), 'A title and summary are required');
  assert(Array.isArray(notes.categories) && notes.categories.length > 0 &&
    notes.categories.every(c => categories.includes(c)), 'Choose valid categories');
  assert(Array.isArray(notes.changes) && notes.changes.length > 0 &&
    notes.changes.every(c => Array.isArray(c) && c.length === 2 && kinds.includes(c[0]) && nonempty(c[1])),
  'Provide at least one [change type, description] pair');
  assert.equal(audit.auditedThrough, data.auditedThrough);
  assert.equal(history.base, data.auditedThrough, 'Audit base must match existing snapshot');
  assert.match(history.head, shaPattern);
  assert(Array.isArray(history.commits), 'Verified commits are required');
  const seen = new Set(audit.commits.map(c => c.sha));
  const newCommits = [];
  for (const commit of history.commits) {
    assert.match(commit.sha, shaPattern);
    assert(nonempty(commit.subject) && nonempty(commit.date) && Number.isFinite(Date.parse(commit.date)), 'Invalid commit metadata');
    if (seen.has(commit.sha)) continue;
    seen.add(commit.sha);
    newCommits.push({
      sha: commit.sha, date: new Date(commit.date).toISOString(), subject: commit.subject,
      milestone: latest.milestones[latest.milestones.length - 1], version: latest.version,
      scope: 'product',
    });
  }
  assert(seen.has(history.head), 'Verified audit must include its head commit');
  assert(history.head === history.base || history.commits.some(c => c.sha === history.head), 'New audit must include the new head');
  latest.commitCount += newCommits.length;
  assert(latest.commitCount > 0, 'Commit the previous release and reconcile its SHA before preparing another');
  audit.commits.unshift(...newCommits);
  audit.auditedThrough = data.auditedThrough = history.head;
  const branch = audit.branches.find(b => b.name === data.auditedBranch);
  assert(branch, 'Missing audited branch');
  branch.head = history.head;
  data.totalCommits = audit.commits.length;
  data.productCommits = audit.commits.filter(c => c.scope === 'product').length;
  data.internalCommits = audit.commits.length - data.productCommits;

  const id = version.replace(/\./g, '-');
  data.entries.unshift({
    version, title: notes.title.trim(), summary: notes.summary.trim(),
    categories: [...new Set(notes.categories)], milestones: [id],
    changes: notes.changes.map(([kind, description]) => [kind, description.trim()]),
    id, commitCount: 0,
  });
  return { data, audit, version };
}

function localHistory(data) {
  const base = data.auditedThrough;
  const head = git('rev-parse', 'HEAD');
  git('merge-base', '--is-ancestor', base, head);
  const raw = git('log', '--format=%H%x09%cI%x09%s', base + '..' + head);
  return { base, head, commits: raw ? raw.split('\n').map(line => {
    const [sha, date, ...subject] = line.split('\t');
    return { sha, date, subject: subject.join('\t') };
  }) : [] };
}

function main() {
  const [notesFile, flag, auditFile, ...extra] = process.argv.slice(2);
  assert(notesFile && ((!flag && !auditFile) || (flag === '--audit' && auditFile)) && !extra.length,
    'Usage: node scripts/release-changelog.js <notes.json> [--audit <audit.json>]');
  execFileSync(process.execPath, [generator, '--check'], { stdio: 'inherit' });
  const data = json(dataPath);
  let history;
  if (auditFile) history = json(auditFile);
  else {
    try { history = localHistory(data); }
    catch { throw new Error('Git history is unavailable or divergent. Provide verified commit metadata with --audit; see README.'); }
  }
  const next = prepareRelease(data, json(auditPath), json(notesFile), history);
  const files = [dataPath, auditPath, changelogPath];
  const originals = files.map(file => fs.readFileSync(file));
  try {
    fs.writeFileSync(dataPath, JSON.stringify(next.data, null, 2) + '\n');
    fs.writeFileSync(auditPath, JSON.stringify(next.audit, null, 2) + '\n');
    execFileSync(process.execPath, [generator], { stdio: 'inherit' });
    execFileSync(process.execPath, [generator, '--check'], { stdio: 'inherit' });
  } catch (error) {
    files.forEach((file, index) => fs.writeFileSync(file, originals[index]));
    throw error;
  }
  console.log('Prepared PlanWise ' + next.version + '. Commit these changes with the release.');
}

if (require.main === module) main();
module.exports = { nextVersion, prepareRelease };
