## ADDED Requirements

### Requirement: A data folder can set a theme
Mapo SHALL read a `theme` object from the data folder's `config.json` and apply it to every map built from that folder: colour
tokens for the light and dark palettes, syntax colours, and the UI and monospace font stacks.

#### Scenario: Accent colour
- **WHEN** `theme.colors.light.accent` is set and the map is shown in the light palette
- **THEN** every element that uses the accent colour uses the configured value, and the dark palette is unchanged

#### Scenario: No theme
- **WHEN** the data folder has no `theme`
- **THEN** the page looks as it does without the feature, apart from the powered-by line

#### Scenario: Both palettes keep working
- **WHEN** a theme sets only the light palette and the reader switches to dark
- **THEN** the dark palette is the built-in one

### Requirement: A feature can override the folder theme
Mapo SHALL merge a feature's own `theme` over the folder theme key by key, and SHALL append the feature's `theme.css` after
the folder's.

#### Scenario: One token overridden
- **WHEN** the folder theme sets `accent` and `bg` and a feature sets only `accent`
- **THEN** that feature uses its own accent and the folder's `bg`, and other features use the folder's values

### Requirement: A CSS file can restyle what tokens cannot
Mapo SHALL append `theme.css` from the data folder, and from the feature folder, after the built-in styles, in that order.

#### Scenario: Order
- **WHEN** the built-in styles, the folder tokens, the folder CSS, the feature tokens and the feature CSS all set the same property
- **THEN** the later one in that list wins

### Requirement: Themes cannot make the page unsafe or unreachable
Mapo SHALL accept only validated values for tokens, SHALL reject a `theme.css` that contains `@import`, a `url()` that is not a
`data:` URI, `expression(`, `</style`, `<!--` or `<script`, and SHALL NOT make the built page fetch any resource.

#### Scenario: A value that would close the style block
- **WHEN** a colour token is `red;} </style><script>alert(1)</script>`
- **THEN** validation reports an error, the value is not used, and the built page contains no such text

#### Scenario: A remote image in the CSS
- **WHEN** `theme.css` contains `url(https://example.com/x.png)`
- **THEN** validation reports an error naming the file and line

### Requirement: Unknown or invalid tokens are reported
Mapo SHALL report, in `validate`, every unknown token name and every invalid value, naming the path of the setting.

#### Scenario: A typo
- **WHEN** the theme contains `colors.light.acent`
- **THEN** validation reports an unknown token `colors.light.acent`

### Requirement: Contrast is checked
Mapo SHALL compute, for each palette of the merged theme, the contrast ratio of text, muted text, accent and status colours
against their backgrounds, and SHALL warn when it is below 4.5:1 (3:1 for accent and status colours), and SHALL say so when a
colour cannot be parsed.

#### Scenario: Pale text on a pale background
- **WHEN** `text` and `bg` of a palette have a contrast ratio of 2:1
- **THEN** validation warns with the two colours and the ratio, and `--strict` fails

### Requirement: The brand is configurable
Mapo SHALL show the configured logo in place of the built-in mark, SHALL use the configured favicon (or the logo when it is an
image), and SHALL build the browser tab title from the feature title and the brand name.

#### Scenario: Logo and favicon
- **WHEN** `brand.logo` points to an SVG file and `brand.favicon` is not set
- **THEN** the header shows the image and the tab icon is the same image

#### Scenario: Tab title
- **WHEN** `brand.name` is "Acme maps" and the feature is "Checkout"
- **THEN** the tab title is "Checkout · Acme maps", and without a name it is "Checkout"

### Requirement: Brand images are embedded and limited
Mapo SHALL embed brand images as `data:` URIs, SHALL accept only svg, png, jpg, webp, gif and ico files of at most 128 KB, and
SHALL use SVG only as an image.

#### Scenario: A file that is too big
- **WHEN** the logo file is 300 KB
- **THEN** validation reports an error with the size and the limit, and the built-in mark is used

### Requirement: Every page says it is powered by Mapo
Mapo SHALL show a "Powered by Mapo" line linking to the project on every page, in the muted text colour and a small size, and
SHALL NOT provide a configuration setting that removes it.

#### Scenario: Branded page
- **WHEN** a theme replaces the logo, the favicon and the tab title
- **THEN** the page still shows the powered-by line, and nothing else on the page names Mapo as the product
