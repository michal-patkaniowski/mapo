## ADDED Requirements

### Requirement: A feature can say which commits belong to it by a rule
Mapo SHALL accept `commits.rule` in a feature, with `range` (a git revision range) and/or `match` (a regular expression for the
commit subject), and SHALL find the commits that satisfy it each time the feature is refreshed.

#### Scenario: A branch
- **WHEN** the rule is `{ "range": "main..feat" }` and the branch has three commits not in `main`
- **THEN** `refresh` adds the three, oldest first

#### Scenario: A message convention
- **WHEN** the rule is `{ "match": "^feat\\(ws\\)" }`
- **THEN** commits among the newest 1000 before the head whose subject matches are added, and others are not

### Requirement: The commits found are written into the feature
Mapo SHALL add the commits a rule finds to `commits.items` in `feature.json`, changing nothing else in the file, SHALL keep every
existing item and its note, and SHALL NOT add a commit that is already listed.

#### Scenario: The file keeps its form
- **WHEN** a rule adds two commits to a hand-formatted file
- **THEN** the only difference in the file is the two new items, in the style of the existing ones

#### Scenario: Run again
- **WHEN** `refresh` runs again with no new commits
- **THEN** the file is not written

### Requirement: A merged feature keeps its commits
Mapo SHALL NOT remove commits from `commits.items` when the rule no longer finds them.

#### Scenario: The branch is merged
- **WHEN** the rule is `main..HEAD` and the branch has been merged into `main`
- **THEN** the rule finds nothing new, and the listed commits stay

### Requirement: Only the feature's code counts
Mapo SHALL NOT add merge commits, nor commits that touch only files matched by the `ignore` list, and SHALL NOT add commits named in `exclude`.

#### Scenario: The map's own commit
- **WHEN** a commit in the range changes only `.mapo/**`, which is ignored
- **THEN** it is not added

### Requirement: A rule that matches too much adds nothing
Mapo SHALL add no commits, and SHALL say why, when one run would add more than `limit` (default 200).

#### Scenario: A wrong range
- **WHEN** a range would add 450 commits
- **THEN** none is added and the warning names the number and the limit

### Requirement: A rule that cannot be used is a warning
Mapo SHALL report a rule git cannot read, an invalid pattern, or an empty rule, without failing the refresh, and `validate` SHALL report a rule of the wrong shape as an error.

#### Scenario: A range that does not exist
- **WHEN** the range names a branch that does not exist
- **THEN** `refresh` warns, adds nothing and carries on with the commits already listed
