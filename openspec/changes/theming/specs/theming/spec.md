## ADDED Requirements

### Requirement: A data folder can set a theme
Mapo SHALL read a `theme` object from the data folder's `config.json` and apply it to every map built from that folder: colour
tokens for the light and dark palettes, syntax colours, the UI and monospace font stacks, a brand and graph options.

#### Scenario: Accent colour
- **WHEN** `theme.colors.light.accent` is set and the map is shown in the light palette
- **THEN** every element that uses the accent colour uses the configured value, and the dark palette is unchanged

#### Scenario: No theme
- **WHEN** the data folder has no `theme`
- **THEN** the page looks as it does without the feature, apart from the powered-by line

#### Scenario: Both palettes keep working
- **WHEN** a theme sets only the light palette and the reader switches to dark
- **THEN** the dark palette is the built-in one

### Requirement: Every status and signal colour is configurable
Mapo SHALL provide a separate colour token for each of: new, modified, deleted, missing, untouched, unbuilt, question, risk, ok
and warn, and SHALL provide a way to set the colour of each edge dimension by its vocabulary id.

#### Scenario: Different shades of red
- **WHEN** a theme sets `deleted` to one red and `risk` to another
- **THEN** a deleted component's stripe uses the first and a risk badge uses the second

#### Scenario: An edge dimension
- **WHEN** a theme sets `colors.light.dimensions.control_flow`
- **THEN** control-flow edges and their arrowheads use that colour, and the vocabulary file is unchanged

#### Scenario: A dimension that does not exist
- **WHEN** a theme names a dimension id that is not in the vocabulary
- **THEN** validation reports it

### Requirement: Standard themes are shipped
Mapo SHALL ship the presets `light`, `dark`, `modern` and `spectacular`, selectable with `theme.preset`, and SHALL apply the
theme's own settings on top of the preset.

#### Scenario: A preset with an override
- **WHEN** a theme sets `preset` to `dark` and `accent` to a colour
- **THEN** the page uses the dark preset with that accent

#### Scenario: Pinned starting palette
- **WHEN** the preset is `dark`
- **THEN** the page starts in the dark palette, and the reader's toggle still switches to light

#### Scenario: An unknown preset
- **WHEN** `theme.preset` names no shipped or folder preset
- **THEN** validation reports an error and the page uses the built-in look

### Requirement: A data folder can add presets
Mapo SHALL read presets from `<data folder>/themes/<name>.json`, with names made of lowercase letters, digits and hyphens.

#### Scenario: A house style
- **WHEN** `themes/acme.json` exists and two folders' configs say `"preset": "acme"` (the file being copied to each)
- **THEN** both use the same theme

#### Scenario: A folder file with a shipped name
- **WHEN** `<data folder>/themes/modern.json` exists
- **THEN** it is used instead of the shipped `modern`, without a warning, and `validate` states that the preset came from the data folder

### Requirement: A feature can override the folder theme
Mapo SHALL merge a feature's own `theme` over the folder theme key by key, and SHALL append the feature's `theme.css` after
the folder's.

#### Scenario: One token overridden
- **WHEN** the folder theme sets `accent` and `bg` and a feature sets only `accent`
- **THEN** that feature uses its own accent and the folder's `bg`, and other features use the folder's values

### Requirement: A CSS file can restyle what tokens cannot
Mapo SHALL append `theme.css` from the data folder, and from the feature folder, after the built-in styles, in that order.

#### Scenario: Order
- **WHEN** the built-in styles, the folder preset and tokens, the folder CSS, the feature preset and tokens, and the feature CSS all set the same property
- **THEN** the later one in that list wins

### Requirement: The look never changes the data
Mapo SHALL keep the embedded data model identical whatever the theme, and SHALL compute the graph's geometry without reference
to the theme.

#### Scenario: Same map, different themes
- **WHEN** the same feature is built with three different themes
- **THEN** the data model embedded in the three pages is byte-identical

#### Scenario: Same geometry
- **WHEN** the same feature is drawn in each graph style
- **THEN** every node and lane has the same position and size

### Requirement: The graph style is a parameter
Mapo SHALL accept `theme.graph.style` (`flat`, `modern`, `spectacular`; default `flat`), `theme.graph.motion` (`auto`, `off`),
`theme.graph.depth` (0 to 100) and `theme.graph.picker` (true, false), and SHALL keep the same keyboard, focus and
screen-reader behaviour in every style.

#### Scenario: Reduced motion
- **WHEN** the reader's system asks for reduced motion
- **THEN** no style animates, whatever `motion` says

#### Scenario: A large map
- **WHEN** the map has more than 150 components and `motion` is `auto`
- **THEN** animation is off

#### Scenario: Depth on a style without depth
- **WHEN** `depth` is set and the style does not support it
- **THEN** validation warns and the page is drawn without depth

#### Scenario: Phase 1 only has the flat style
- **WHEN** a theme names a style that this version of Mapo does not yet provide
- **THEN** validation warns and the flat style is used

### Requirement: Readers can choose the graph style
Mapo SHALL show, when more than one graph style is available, a picker (a section of the Settings panel in the header) for the graph style and for motion, SHALL use the
owner's `graph.style` and `graph.motion` as the defaults, SHALL remember the reader's choice in the browser and let it win over
the default, and SHALL NOT show the picker when `graph.picker` is false.

#### Scenario: A reader picks a style
- **WHEN** the reader chooses `modern` in the picker on a map whose owner set `flat`
- **THEN** the graph is redrawn in `modern`, the data and the positions are unchanged, and the choice is still in effect on the next visit

#### Scenario: Back to the owner's default
- **WHEN** the reader chooses "map default"
- **THEN** the stored choice is removed and the owner's style is used

#### Scenario: A stored value that is not a style
- **WHEN** the stored value names a style that does not exist
- **THEN** it is ignored and the owner's style is used

#### Scenario: Picker switched off
- **WHEN** `graph.picker` is false
- **THEN** no picker section is shown in Settings and a stored choice is not applied

#### Scenario: One style available
- **WHEN** only the flat style exists in this version
- **THEN** no picker is shown

### Requirement: The spectacular style is immersive
Mapo SHALL provide a `spectacular` graph style with animation, depth and immersion, whose exact target is fixed in phase 2 from
working prototypes on real maps and recorded as a change to this requirement before the style is released.

#### Scenario: Not yet defined in phase 1
- **WHEN** a theme names `spectacular` in a version that does not yet provide it
- **THEN** validation warns and the flat style is used

### Requirement: Themes cannot make the page unsafe or unreachable
Mapo SHALL accept only validated values for tokens and options, SHALL reject a `theme.css` that contains `@import`, a `url()`
that is not a `data:` URI, `expression(`, `</style`, `<!--` or `<script`, SHALL NOT run code supplied by a theme, and SHALL NOT
make the built page fetch any resource.

#### Scenario: A value that would close the style block
- **WHEN** a colour token is `red;} </style><script>alert(1)</script>`
- **THEN** validation reports an error, the value is not used, and the built page contains no such text

#### Scenario: A remote image in the CSS
- **WHEN** `theme.css` contains `url(https://example.com/x.png)`
- **THEN** validation reports an error naming the file and line

### Requirement: Unknown or invalid settings are reported
Mapo SHALL report, in `validate`, every unknown token or option name and every invalid value, naming the path of the setting.

#### Scenario: A typo
- **WHEN** the theme contains `colors.light.acent`
- **THEN** validation reports an unknown token `colors.light.acent`

### Requirement: Contrast is checked
Mapo SHALL compute, for each palette of the merged theme, the contrast ratio of text, muted text, accent, status and signal
colours against their backgrounds, SHALL warn when it is below 4.5:1 (3:1 for accent, status and signal colours), and SHALL
say so when a colour cannot be parsed.

#### Scenario: Pale text on a pale background
- **WHEN** `text` and `bg` of a palette have a contrast ratio of 2:1
- **THEN** validation warns with the two colours and the ratio, and `--strict` fails

### Requirement: The brand is configurable
Mapo SHALL show the configured logo in place of the built-in mark, SHALL use the configured favicon (or the logo when it is an
image), SHALL build the browser tab title from the feature title and the brand name, and SHALL show a link to the owner's usage
instructions when `brand.helpUrl` is set.

#### Scenario: Logo and favicon
- **WHEN** `brand.logo` points to an SVG file and `brand.favicon` is not set
- **THEN** the header shows the image and the tab icon is the same image

#### Scenario: Tab title
- **WHEN** `brand.name` is "Acme maps" and the feature is "Checkout"
- **THEN** the tab title is "Checkout · Acme maps", and without a name it is "Checkout"

#### Scenario: Help link
- **WHEN** `brand.helpUrl` is an `https` URL and `brand.helpLabel` is "How we use these maps"
- **THEN** the foot of the left panel shows that label as a link beside the powered-by line

#### Scenario: A help link that is not http or https
- **WHEN** `brand.helpUrl` is `javascript:alert(1)`
- **THEN** validation reports an error and no link is shown

### Requirement: Brand images are embedded and limited
Mapo SHALL embed brand images as `data:` URIs, SHALL accept only svg, png, jpg, webp, gif and ico files of at most 128 KB, and
SHALL use SVG only as an image.

#### Scenario: A file that is too big
- **WHEN** the logo file is 300 KB
- **THEN** validation reports an error with the size and the limit, and the built-in mark is used

### Requirement: Every page says it is powered by Mapo
Mapo SHALL show a "Powered by Mapo" line linking to the project on every page, in the muted text colour and a small size, and
SHALL NOT provide a configuration setting that changes its wording or target, or removes it.

#### Scenario: Branded page
- **WHEN** a theme replaces the logo, the favicon and the tab title
- **THEN** the page still shows the powered-by line, and nothing else on the page names Mapo as the product
