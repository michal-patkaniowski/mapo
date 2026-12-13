## ADDED Requirements

### Requirement: The page exports the chart as a picture
The page SHALL have an Export button in the chart toolbar that offers PNG, SVG and Copy image, SHALL export the whole chart at its full size whatever the zoom or the scroll, and SHALL name the file `<feature-id>.png` or `<feature-id>.svg`.

#### Scenario: Zoomed in
- **WHEN** the reader has zoomed to 200% and scrolled, and chooses PNG
- **THEN** the file holds the whole chart, not what was on screen

#### Scenario: Copying is not possible
- **WHEN** the browser does not allow the clipboard to take an image
- **THEN** the Copy image item is not shown and the other two work

### Requirement: The picture is the chart at rest, with a footer
The picture SHALL show the chart with no selection, hover, dimming or filter (unless the reader ticks "as shown now"), in the page's own colours or in the colour scheme asked for, and SHALL carry one footer line with the title, the commit the code was read at, the date the derived facts were made, and the word Mapo. A map with no derived facts SHALL leave those two parts out.

#### Scenario: Two pictures of one map
- **WHEN** the reader exports once with a component selected and once with nothing selected
- **THEN** the two pictures are the same

#### Scenario: What was switched off on the screen
- **WHEN** the reader switched off one kind of edge in the legend above the chart and exports with "as on screen" ticked
- **THEN** the picture has none of those edges and its legend does not list that kind

#### Scenario: The selection
- **WHEN** a component is selected and the reader exports with "as on screen" ticked
- **THEN** the picture shows it as the screen does: the box and what is lit with it, the others dimmed

#### Scenario: Colour scheme
- **WHEN** the page is dark and the reader exports with `light`
- **THEN** the picture has the light background and colours, and the page stays dark

### Requirement: The picture explains itself
The picture SHALL carry a legend under the chart listing the kinds of edge, the status colours and the marks that are in the picture and no others (unless `legend` is false), SHALL write a lane's title as the page shows it (in capitals), and SHALL end with a footer line of the title, the commit the code was read at and the address of Mapo, without the date of the derived facts.

#### Scenario: A legend of what is there
- **WHEN** the map has two kinds of edge, three statuses and open questions but no open risk
- **THEN** the legend lists those two kinds, those three colours and the open-question mark, and no risk mark

#### Scenario: Lane titles
- **WHEN** a lane is titled "Services" on the page, shown as SERVICES
- **THEN** the picture says SERVICES

### Requirement: The chart as it is drawn, in the look that is on
The picture SHALL be made from the chart (`#graph`) as the page draws it, SHALL show the radii, borders, shadows and widths of the look that is on (`soft`, `crisp`, `bold` or `band`, which differ in nothing else), and SHALL be the same shape in every look.

#### Scenario: A look
- **WHEN** the `crisp` look is on and the reader exports
- **THEN** the picture has the small radii and hairlines of `crisp`, and every box is where it is in the page

#### Scenario: The orbs' name
- **WHEN** a stored choice or a theme still says `immersive`
- **THEN** it is `modern` (the orbs were removed) and the picture is the chart

### Requirement: The SVG stands alone
The SVG SHALL carry the computed styles on its elements, SHALL hold no script, event attribute, animation or reference to the page, SHALL keep text as text, and SHALL draw the same in a browser that has never seen the page.

#### Scenario: Opened by itself
- **WHEN** the SVG file is opened in a browser
- **THEN** the lanes, boxes, names, edges and arrow heads have the colours of the page

#### Scenario: Hostile text
- **WHEN** a component is named `</text><script>alert(1)</script>`
- **THEN** the SVG holds that text escaped and no script element

### Requirement: The PNG fits the canvas
The PNG SHALL be drawn at the scale asked (1, 2 or 3, default 2), and when the size would pass the canvas limit the scale SHALL be lowered to fit and the page or command SHALL say so.

#### Scenario: A wide map
- **WHEN** scale 3 is asked for a chart 7200 wide
- **THEN** the picture is made at the largest scale that fits and the message names the scale used

### Requirement: A command makes the same picture
`mapo image [id]` SHALL write the picture of the feature to `<dir>/dist/<id>.png`, or to `--out`, as PNG or SVG by `--format` or the file's extension, SHALL accept the page's options (`--scale`, `--theme`, `--transparent`, `--no-footer`, `--no-legend`, `--edges`, `--select`, `--flow`), and SHALL make it with the page's own export function in a headless browser, with no new dependency of Mapo.

#### Scenario: A picture for a spec
- **WHEN** `mapo image my-feature --out openspec/changes/x/map.png` is run
- **THEN** the file is a PNG of the map, with the footer, and the command prints the browser it used

#### Scenario: Only some kinds of edge
- **WHEN** `mapo image my-feature --edges data_flow` is run
- **THEN** only edges of that kind and its legend line are in the picture, and a kind the map does not have is an error that names the kinds it has

#### Scenario: One picture per flow
- **WHEN** `mapo image my-feature --flow f-save` is run
- **THEN** the steps of that flow are numbered on the boxes in the picture

#### Scenario: The same as the button
- **WHEN** the button and the command export the same map with the same options in the same browser
- **THEN** the two SVGs are the same

### Requirement: The browser is found, and the choice is shown
Mapo SHALL look for a browser in this order: `--browser`, the `MAPO_BROWSER` variable, `browser` in `config.json`, then the usual places of Chrome, Edge and Chromium for the system. It SHALL print the one it uses, and SHALL run it with a temporary profile.

#### Scenario: No browser
- **WHEN** none is found
- **THEN** the command fails and the message names `MAPO_BROWSER` and `--browser`, and says the page's Export button needs no setting

#### Scenario: The reader's browser is open
- **WHEN** the reader's own Chrome is running and the command is run
- **THEN** the picture is made and the running browser is not touched

### Requirement: A bad answer is never written
The command SHALL fail with the page's message, or with what the browser printed, when the browser exits with an error, prints no export result, or the result is not a PNG or an SVG, and SHALL NOT write or replace the file then.

#### Scenario: The page fails to draw
- **WHEN** the page reports an error
- **THEN** the command prints it, exits with an error code, and an older picture at the target is left as it was

### Requirement: A map can list the pictures it keeps
`feature.json` SHALL accept `exports`, a list of `{ file, format?, scale?, theme?, transparent?, select?, flow?, footer? }` with `file` relative to the feature's folder; `validate` SHALL check the list (a `flow` or `select` that is not in the map is an error, an unknown option a warning). `mapo image` SHALL make every picture listed, and `mapo all` SHALL make them after the build.

#### Scenario: All makes the pictures
- **WHEN** a feature lists two exports and `mapo all` is run
- **THEN** both files are written after the page

#### Scenario: Nothing listed
- **WHEN** a feature lists none
- **THEN** `mapo all` starts no browser

#### Scenario: A machine with no browser
- **WHEN** `mapo all` is run on a machine with no browser and the feature lists exports
- **THEN** the page is built, a warning says why the pictures were not made, and the exit code is not an error

### Requirement: A picture can be checked against its map
`mapo image --check` SHALL fail, listing them, when a listed picture is missing or older than the feature's `feature.json` or `derived.json`, and SHALL start no browser.

#### Scenario: The code moved
- **WHEN** `mapo refresh` has rewritten `derived.json` after `map.png` was made
- **THEN** `mapo image --check` names `map.png` as old and exits with an error
