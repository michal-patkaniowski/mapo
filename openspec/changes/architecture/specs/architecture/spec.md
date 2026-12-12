## ADDED Requirements

### Requirement: The code is in layers with downward dependencies
The code SHALL be organised in layers (core, adapters, services, commands, render, viewer), and a module SHALL depend only on layers the architecture table allows. A module in a lower layer SHALL NOT import from a higher one.

#### Scenario: An upward import
- **WHEN** a file in `core/` imports from `lib/adapters/`
- **THEN** the architecture test fails and names the file, the import and the rule it breaks

#### Scenario: A file in no layer
- **WHEN** a new source file is added outside every layer's folder
- **THEN** the architecture test fails until the file is placed

#### Scenario: A known violation that has been fixed
- **WHEN** a violation listed as known no longer exists
- **THEN** the test fails until it is removed from the list, so the list only shrinks

### Requirement: Core is pure
Modules in core SHALL NOT use the file system, git, child processes, `process`, `window` or `document`, so that Node and the page load the same code.

#### Scenario: Both sides load it
- **WHEN** a core module is required in Node and loaded as a script in the page
- **THEN** both get the same functions and neither needs anything from its environment

### Requirement: Services receive their adapters
A service SHALL receive git and file access in one `ports` object and SHALL NOT import an adapter, so that a test can pass fakes.

#### Scenario: Refresh with a fake
- **WHEN** the refresh steps are run with a fake git that returns canned commits
- **THEN** caps, ignore, unmapped files and warnings are computed without a repository

### Requirement: Commands are thin
A command SHALL only parse its arguments, call one service, print its result and set the exit code. The commit rule, ignore detection and every other decision SHALL be in services or core.

#### Scenario: The commit rule
- **WHEN** `mapo refresh` runs
- **THEN** the commit rule is applied by the refresh service, and the command contains no reference to it

### Requirement: Behaviour is preserved
A refactoring slice SHALL NOT change `derived.json` or the built page for the golden fixture, apart from the normalised times and version, and SHALL NOT change what a reader can do in the page.

#### Scenario: The golden fixture
- **WHEN** `refresh` and `build` run on the fixture repository after a slice
- **THEN** `derived.json` and the page equal the checked-in files

#### Scenario: A reader's actions
- **WHEN** the browser suite opens a built map after a viewer slice
- **THEN** selecting, tab switching, flow stepping, settings, the history trail, the keys and a style switch behave as they did before the slice

### Requirement: Viewer scripts are listed once
The page's script files SHALL be listed in one manifest that the build and the tests read; adding a script SHALL be one manifest entry.

#### Scenario: A script not in the manifest
- **WHEN** a script file exists in `viewer/` but is not in the manifest
- **THEN** a test fails and names it

### Requirement: The exported surface is typed
The exported functions of core, services and adapters, and the data model (feature, derived, model, theme, ports), SHALL have types that `tsc --noEmit` checks in CI, without a compile step for the shipped code.

#### Scenario: A wrong shape
- **WHEN** a service is called with a `ports` object missing a function it uses
- **THEN** the type check fails

#### Scenario: Types and schema
- **WHEN** the data-model types and `schema/feature.schema.json` disagree
- **THEN** a test fails

### Requirement: The map follows the code
Each slice SHALL update Mapo's own map, so that its components, groups and derived facts match the code after the slice.

#### Scenario: A component moved
- **WHEN** a slice moves a function to another file
- **THEN** the same pull request changes that component's path in the map and refreshes `derived.json`

### Requirement: The map shows the layers
Mapo's own map SHALL group its components by these layers, so that the map shows the mixture of the code, each component in the layer of its file as the architecture test decides it.

#### Scenario: A component's lane
- **WHEN** a component's file is in a layer according to `test/architecture.json`
- **THEN** the component is in that layer's group in the map
