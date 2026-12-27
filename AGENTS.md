# PlanWise development instructions

## Mandatory release maintenance

Every completed PlanWise update (feature, fix, UI improvement, or maintenance)
must include a product version bump and an updated public Changelog in the same
delivery. Do not wait for the owner to ask. Group related changes into one
release; do not bump for each intermediate commit or for read-only work.

- Read the current version from the first entry of
  `client/src/components/Changelog/changelogData.json`. It is the single source
  of truth for the public version and Changelog page.
- Use a patch bump for fixes/maintenance (v2.8 → v2.8.1), a minor bump for new
  features (v2.8.1 → v2.9), or a major bump for a major product redesign or
  breaking change (v2.9 → v3.0). Never reuse or decrease a version.
- Write concise English, user-facing notes describing what actually changed.
  Preserve all earlier entries; display releases newest first, without dates.
- Run `node scripts/release-changelog.js <release-notes.json>` to calculate
  the next version, reconcile Git history, and generate the public data and
  `CHANGELOG.md`. See README for notes format and connector-only workspaces.
- Verify `node scripts/generate-changelog.js --check`,
  `node --test scripts/release-changelog.test.js`, and relevant application
  tests/build before committing. Include the generated data, Markdown, and
  commit audit with the feature/fix. Never invent commits: the new release's
  commit is audited at the next release because its SHA does not exist yet.
- Report the new public version and Changelog URL when delivering an update.
  Do not claim a deployment has finished unless verified.

For a GitHub-only workspace without a local Git history, inspect the active
branch and supply a verified audit snapshot of commits since the previous
audit head as described in README. Never bypass the version bump or overwrite
unrelated history. Public version numbers do not imply npm package versions or
GitHub release tags.
