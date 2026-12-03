# Design tokens and theme resolution

Source: `packages/design-system/src/tokens.ts` and `packages/design-system/src/themes.ts`. Samples below are real output for the built-in `cobalt-paper` theme.

## Where tokens come from

Tokens are computed from a theme each time you ask. Sources, in order of precedence for `generate_design_tokens`:

1. `design_id`: the theme stored in that design.
2. `design_system_id`: the saved theme.
3. `style`, `theme`, `palette`, `fonts`, `dark`: a theme resolved on the spot.

## Token structure (`format: "raw"`)

| Group | Keys | Notes |
|---|---|---|
| `color` | `bg`, `surface`, `surface2`, `ink`, `muted`, `line`, `brand`, `accent`, `onBrand`, `onAccent`, `success`, `warning`, `danger` | The 13 theme roles. |
| `color` | `brandScale`, `accentScale`, `neutralScale` | Tonal scales with steps 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950. The neutral scale is built from `muted`. |
| `font` | `display`, `body`, `mono` | Family names. |
| `fontSize` | `xs`, `sm`, `base`, `lg`, `xl`, `2xl`, `3xl`, `4xl`, `5xl`, `6xl` | Each `{size (px), lineHeight, tracking (em)}`. `xs` 12, `sm` 14, `base` 16, then a modular scale: ratio 1.2 for compact density, 1.25 comfortable, 1.333 spacious. |
| `spacing` | `0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32` | Value = key x 4 px. |
| `radius` | `none` 0, `sm` half the base, `md` the base radius, `lg` 1.6 x base, `full` 9999 | |
| `shadow` | `sm`, `md`, `lg` | Tinted with the ink colour (black on dark themes). |
| `breakpoint` | `sm` 640, `md` 768, `lg` 1024, `xl` 1280 | |

```json
{
  "name": "cobalt-paper",
  "color": { "bg": "#FFFFFF", "surface": "#F3F5FA", "ink": "#0C1230", "muted": "#535B7C", "brand": "#2440E6", "accent": "#FFC531", "onBrand": "#ffffff", "brandScale": { "50": "#f3f7ff", "500": "#5b83f8", "950": "#040850" } },
  "font": { "display": "Bricolage Grotesque", "body": "Inter", "mono": "JetBrains Mono" },
  "fontSize": { "base": { "size": 16, "lineHeight": 1.6, "tracking": 0 }, "xl": { "size": 25, "lineHeight": 1.35, "tracking": -0.01 } },
  "spacing": { "4": 16, "8": 32 },
  "radius": { "none": 0, "sm": 6, "md": 12, "lg": 19, "full": 9999 },
  "shadow": { "sm": "0 1px 2px #0c12300f" },
  "breakpoint": { "sm": 640, "md": 768, "lg": 1024, "xl": 1280 }
}
```

(Abbreviated: the real output contains every key listed in the table.)

## Output formats

| `format` | Result key | What it is | Use it for |
|---|---|---|---|
| `json` | `json` | W3C Design Tokens (DTCG) object: `color`, `fontFamily`, `fontSize`, `lineHeight`, `spacing`, `borderRadius`, `shadow`, each leaf `{ "$type", "$value" }` | Tokens Studio for Figma, Style Dictionary |
| `css` | `css` | A `:root { ... }` block of custom properties | Any CSS codebase |
| `tailwind` | `tailwind` | Tailwind v4 `@theme static { ... }` block plus the `display` utility | Tailwind v4 projects |
| `raw` | `raw` | The structure above | Scripts, documentation |
| `all` (default) | all four keys | | |

Every response also includes `theme` (the theme name) and `accessibility` (`ink_on_bg`, `muted_on_bg`, `on_brand_on_brand`, `brand_on_bg`, `wcag_aa_body_text`).

DTCG sample:

```json
{
  "$description": "ADI design tokens: cobalt-paper",
  "color": { "bg": { "$type": "color", "$value": "#FFFFFF" }, "brand": { "$type": "color", "$value": "#2440E6" }, "brandScale": { "50": { "$type": "color", "$value": "#f3f7ff" } } },
  "fontFamily": { "display": { "$type": "fontFamily", "$value": "Bricolage Grotesque" } },
  "fontSize": { "base": { "$type": "dimension", "$value": "16px" } },
  "borderRadius": { "md": { "$type": "dimension", "$value": "12px" } }
}
```

CSS sample:

```css
:root {
  --color-bg: #FFFFFF;
  --color-surface-2: #E6EAF5;
  --color-brand: #2440E6;
  --color-brand-500: #5b83f8;
  --font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-body: "Inter", ui-sans-serif, system-ui, sans-serif;
  --text-base: 1rem;
  --radius-md: 12px;
  --shadow-sm: 0 1px 2px #0c12300f;
}
```

Tailwind v4 sample (complete apart from the middle of the brand scale):

```css
@theme static {
  --color-bg: #FFFFFF;
  --color-surface: #F3F5FA;
  --color-surface2: #E6EAF5;
  --color-ink: #0C1230;
  --color-muted: #535B7C;
  --color-line: #D8DDEC;
  --color-brand: #2440E6;
  --color-accent: #FFC531;
  --color-success: #15803D;
  --color-warning: #B45309;
  --color-danger: #B91C1C;
  --color-on-brand: #ffffff;
  --color-on-accent: #0b0b0f;
  --color-brand-50: #f3f7ff;
  --color-brand-950: #040850;
  --font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
  --radius-ui: 12px;
  --radius-ui-sm: 6px;
  --radius-ui-lg: 19px;
  --radius-pill: 9999px;
  --shadow-soft: 0 1px 2px #0c12300d, 0 12px 32px -12px #0c123029;
  --shadow-lift: 0 30px 70px -28px #0c12304d;
}

@utility display {
  font-family: var(--font-display);
  font-weight: 700;
  letter-spacing: -0.035em;
  text-transform: none;
}
```

Note the naming difference between the two CSS outputs: the `css` format uses generic names (`--font-body`, `--radius-md`, `--color-surface-2`), the `tailwind` format uses the names ADI components rely on (`--font-sans`, `--radius-ui`, `--color-surface2`). Do not mix them in one stylesheet without checking.

## Utilities the ADI components use

The Tailwind theme creates these utilities. The built-in components and exported code use only these for colour, shape and type, which is why one theme change re-skins everything.

| Purpose | Utilities |
|---|---|
| Backgrounds | `bg-bg`, `bg-surface`, `bg-surface2`, `bg-brand`, `bg-accent`, `bg-ink`, `bg-line`, `bg-brand-50` to `bg-brand-950` |
| Text | `text-ink`, `text-muted`, `text-brand`, `text-on-brand`, `text-on-accent`, `text-success`, `text-warning`, `text-danger`, `text-bg` |
| Borders | `border-line`, `border-brand` |
| Radius | `rounded-ui`, `rounded-ui-sm`, `rounded-ui-lg`, `rounded-pill` (0 when the theme radius is 0) |
| Shadow | `shadow-soft`, `shadow-lift` |
| Type | `display` (heading family, weight, tracking and case together), `font-sans`, `font-mono` |

Opacity modifiers work as usual (`bg-brand/10`, `border-line/70`).

## Exporting tokens as files

`export_design` on a UI design:

| format | File | Contents |
|---|---|---|
| `tokens` | `<name>-tokens.zip` | `tokens.json` (DTCG), `tokens.css`, `tailwind-theme.css`, `tokens.raw.json` |
| `tailwind` | `<name>-theme.css` | `@import "tailwindcss";` followed by the `@theme` block |
| `figma` | `<name>-figma.zip` | includes `tokens.json` for Tokens Studio |

For graphics, `tokens.json` is included in the `figma` export bundle. To get token files for a graphic-only project, call `generate_design_tokens` with the `design_id` and write the strings to files yourself.

## How a theme is resolved

For create tools without `design_system_id` or `reference_asset_id`:

1. `theme` given: that built-in theme is the base.
2. Otherwise the 16 built-in themes are ranked by keyword matches in `style` (weight 3) and `description` (weight 1). The top match is used; with no match at all, one is picked deterministically from the seed.
3. `dark` (or the word dark / light in `style`) flips the scheme if needed, deriving new neutrals from the brand hue and keeping brand and accent readable.
4. `palette` replaces brand and accent (and optionally the background), recomputes `onBrand` and `onAccent`, and tints neutrals toward the brand hue. A brand colour under 2.2:1 against the background is adjusted to reach 3:1.
5. `colors` sets individual roles.
6. `fonts` sets families; `radius` sets the radius. The style words rounded / soft and sharp / angular clamp the radius.

With `design_system_id`: the saved theme is used unchanged.

With `reference_asset_id`: the image is analysed (dominant colours, light or dark) and the theme is resolved from your `style` with the image's scheme and its two strongest accent colours as the palette. Nothing else is taken from the image.

## How a theme is patched (update_design, update_theme, edit_graphic theme)

- `theme` or `style` present: a fresh theme is resolved (steps above) and replaces the current one.
- Otherwise the current theme is adjusted in this order: `dark`, `palette`, `colors`, `fonts`, `radius`.

Themes that were customised get a suffixed name such as `cobalt-paper+custom` or `porcelain-dark`. A theme saved as a design system is named after the system (lowercase with hyphens).

## Consistency checks

`inspect_design` on a graphic reports `off_palette_color` and `off_brand_font` (info) when text colours or fonts do not belong to the design's theme. Use it after re-theming a hand-edited graphic to find elements the remap did not reach.
