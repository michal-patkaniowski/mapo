# Design: One look to tune

## A look is a block of custom properties, nothing more

`body.fx-cards` holds every measure of the cards and lanes as a custom property with the soft values. A look is `body.fx-cards.l-<look>`
and sets the same properties again; it never sets a rule of its own. So adding a look is one block of about six lines, a theme can tune
one measure without a new look (`body { --card-r: 4px }` in `theme.css`; the built-in blocks are in `:where()`, so it wins over every look), and a test can check that every look sets every property.

| Property | What it sets |
|---|---|
| `--lane-r`, `--lane-fill`, `--lane-op`, `--lane-line`, `--lane-track` | the lane's corner radius, the share of `--panel` it is filled with, its opacity, its outline, the spacing of its title |
| `--card-r`, `--card-line`, `--card-sw`, `--card-shadow` | the card's radius, border colour, border width, shadow (a `filter`) |
| `--stripe-x`, `--stripe-y`, `--stripe-w`, `--stripe-h`, `--stripe-r` | the status stripe's place, size and radius (a box is 66 high) |
| `--edge-w`, `--edge-hl-w` | the width of a connection, and of one that is lit |

Colours are not among them: the status colours, the text and the panel still come from the theme's tokens, and the looks are written in
them (`color-mix` of `--line`, `--text`, `--panel`), so a look follows light, dark and any theme.

## The four

- **soft** - today's: large radii, a soft shadow, translucent lanes, an inset pill for the status.
- **crisp** - small radii, hairlines, no shadow, lanes only outlined, the stripe inside the border. A tool, not a toy; the one for a dense map.
- **bold** - firm borders, a hard shadow, a wider stripe, thick connections, solid lanes. For a projector, or a picture that is shared on its own (the image of `export-image`).
- **band** - lanes are flat bands of tone with no corner, cards with a hairline and no shadow.

Chosen by looking at each in light and dark on the Mapo map. `bold` first drew its stripe over the glyph of the kind (the glyph is at x 15 in
every look), and `band` was too faint in dark with 78% of the panel; both fixed in the values.

## Why a look is not a style

A style would be a second drawing, and the orbs showed what that costs: its own layout, hit-testing, picture, limit and tests. A look
cannot change a position, so pan, zoom, the remembered view, selection, the keyboard and the image export are the same in every look
by construction, and an e2e test checks that the boxes are in the same places in each.

## The old names

`immersive` joins `flat` and `spectacular` in `LEGACY_STYLES`: accepted in a theme, in a stored choice, in `validate` (which warns) and in
the schema, and read as `modern`. `orbs` is accepted by the normaliser only to say it is ignored. A stored `look` that is not one of the
four is dropped like any other invalid choice.

## Why the Look row says so when Cards are off

The look is how the cards are drawn. With the `cards` effect off (the older `flat` name starts so) there is nothing to draw, and a look
would seem to do nothing; the picker says to switch Cards on under Details instead of hiding the row.
