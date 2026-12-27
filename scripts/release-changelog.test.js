const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nextVersion, prepareRelease } = require('./release-changelog');

const base = 'a'.repeat(40);
const head = 'b'.repeat(40);
const notes = { type: 'patch', title: 'Fix a problem', summary: 'More reliable updates.',
  categories: ['Platform'], changes: [['Fixed', 'A problem is fixed.']] };
function fixture() {
  return {
    data: { auditedThrough: base, auditedBranch: 'feature/oura-journal', totalCommits: 1, productCommits: 1, internalCommits: 0,
      entries: [{ version: 'v2.8.1', id: 'v2-8-1', milestones: ['v2-8-1'], commitCount: 0 },
        { version: 'v2.8', id: 'v2-8', milestones: ['old'], commitCount: 1 }] },
    audit: { auditedThrough: base, branches: [{ name: 'feature/oura-journal', head: base }],
      commits: [{ sha: base, version: 'v2.8', scope: 'product', milestone: 'old' }] },
    history: { base, head, commits: [
      { sha: head, date: '2026-12-27T12:00:00Z', subject: 'Previous version' },
    ] },
  };
}

test('patch, minor and major versions advance without reusing labels', () => {
  assert.equal(nextVersion('v2.8', 'patch'), 'v2.8.1');
  assert.equal(nextVersion('v2.8.1', 'patch'), 'v2.8.2');
  assert.equal(nextVersion('v2.8.9', 'minor'), 'v2.9');
  assert.equal(nextVersion('v2.9.1', 'major'), 'v3.0');
  assert.throws(() => nextVersion('v2.8', 'invalid'));
});

test('preserves history, reconciles the preceding release and adds pending new release', () => {
  const { data, audit, history } = fixture();
  const result = prepareRelease(data, audit, notes, history);
  assert.equal(result.version, 'v2.8.2');
  assert.equal(result.data.entries[0].commitCount, 0);
  assert.equal(result.data.entries[1].commitCount, 1);
  assert.deepEqual(result.data.entries[2], data.entries[1]);
  assert.equal(result.audit.commits[0].version, 'v2.8.1');
  assert.equal(result.audit.commits[0].sha, head);
  assert.equal(result.audit.branches[0].head, head);
  assert.equal(result.data.auditedThrough, head);
  assert.equal(result.data.totalCommits, 2);
  assert.equal(data.entries.length, 2);
});

test('does not generate an additional version before previous release is committed', () => {
  const { data, audit } = fixture();
  assert.throws(() => prepareRelease(data, audit, notes, { base, head: base, commits: [] }), /Commit the previous release/);
});

test('rejects invalid notes, stale audit base and missing head', () => {
  const { data, audit, history } = fixture();
  assert.throws(() => prepareRelease(data, audit, { ...notes, changes: [] }, history), /at least one/);
  assert.throws(() => prepareRelease(data, audit, notes, { ...history, base: 'c'.repeat(40) }), /Audit base/);
  assert.throws(() => prepareRelease(data, audit, notes, { ...history, commits: [] }), /include its head/);
});

test('deduplicates previously recorded commits and repeated SHAs', () => {
  const { data, audit, history } = fixture();
  const result = prepareRelease(data, audit, notes, {
    ...history,
    commits: [...history.commits, ...history.commits, { sha: base, date: '2026-12-26T12:00:00Z', subject: 'Earlier release' }],
  });
  assert.equal(result.data.totalCommits, 2);
  assert.equal(result.data.entries[1].commitCount, 1);
});
