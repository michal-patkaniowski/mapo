# Change: Review code and commit diffs inside the map

## Why

Today a commit or a component in the map is a link to the hosting service. That costs a round trip for every
question ("what did this commit actually change?"), and the link fails when the reader is not logged in, when the
repository is private to someone else, or when the work is committed locally and not pushed yet. The map exists to
keep reviewers close to the code; sending them away to read it defeats that.

## What Changes

- Commit diffs are embedded in the generated data and shown in the viewer, per file.
- Each component has a source view (the class or function, or the start of the file), with every line attributed
  to the commit that last changed it, and the feature's own lines marked.
- A Commits tab lists the feature's commits, in order, with message, files and diff.
- Commits that exist only locally (not on any remote) are labelled as such.
- The detail panel can be widened for reading diffs.
- Links to the hosting service stay, as a secondary action.

## Impact

- Affected specs: `inline-review` (new capability).
- Affected code: `lib/git.mjs`, `lib/refresh.mjs`, a new `lib/diff.mjs`, `lib/model.mjs`, `viewer/viewer.js`, `viewer/viewer.css`, tests, README.
- Output size grows: `derived.json` and the built HTML now contain source code. Publishing the HTML publishes the code.
