# Brand guidelines template

ADI has no tool that writes a guidelines document. You assemble it from tool results. This template lists each section, the tool call that supplies its content, and the fields to copy.

## 1. Brand summary

Written by you from the brief: what the brand does, audience, personality words, tone of voice. Half a page at most.

## 2. Logo

Source: `create_logo` result and `export_design`.

| Item | Where it comes from |
|---|---|
| Primary lockup | artboard "Primary lockup" (1600 x 900), export `svg` and `png` |
| Reversed lockup | artboard "Reversed lockup" (on the brand colour) |
| Stacked lockup | artboard "Stacked lockup" (1200 x 1200) |
| App icon / mark | artboard "App icon / mark" (1024 x 1024), export `png` |
| Concept name | `layout` in the result (for example `logo:arcs`) |

Usage rules to write (ADI does not generate these, state them as your recommendations):

- Clear space: at least the height of the symbol on every side.
- Minimum size: test by exporting with a small `scale` and looking at the result.
- Use the reversed lockup on the brand colour and on dark photos, the primary lockup on light backgrounds.
- Do not recolour, stretch, rotate or add effects.

Export call for all lockups:

```json
{ "design_id": "DESIGN_ID", "format": "svg", "artboard_id": "all" }
```

## 3. Colour

Source: `create_design_system` result (`theme.colors`, `tokens.color`, `accessibility`) and optionally `generate_color_palette` (`scales`, `contrast`).

| Role | Token | Use | Copy from |
|---|---|---|---|
| Brand | `brand` | primary actions, identity | `theme.colors.brand` |
| On brand | `onBrand` | text on brand | `theme.colors.onBrand` |
| Accent | `accent` | secondary highlight | `theme.colors.accent` |
| Background | `bg` | page background | `theme.colors.bg` |
| Surface | `surface`, `surface2` | cards, alternate bands | `theme.colors.surface`, `surface2` |
| Ink | `ink` | primary text | `theme.colors.ink` |
| Muted | `muted` | secondary text | `theme.colors.muted` |
| Line | `line` | borders | `theme.colors.line` |
| Status | `success`, `warning`, `danger` | state colours | `theme.colors.*` |

Add the tonal scales (`tokens.color.brandScale`, `accentScale`, `neutralScale`, steps 50 to 950) and the contrast table:

| Pair | Ratio | Copy from |
|---|---|---|
| Ink on background | n:1 | `accessibility.ink_on_bg` |
| Muted on background | n:1 | `accessibility.muted_on_bg` |
| On-brand on brand | n:1 | `accessibility.on_brand_on_brand` |
| Brand on background | n:1 | `accessibility.brand_on_bg` |

State the rule: body text pairs must reach 4.5:1, large text 3:1 (WCAG AA).

## 4. Typography

Source: `theme.fonts` and `tokens.fontSize`.

- Display family, weight and letter spacing: `theme.fonts.display`, `displayWeight`, `displayTracking`, `displayCase`.
- Text family: `theme.fonts.body`. Mono: `theme.fonts.mono`.
- Type scale: `tokens.fontSize` (`xs` to `6xl`, each with `size`, `lineHeight`, `tracking`). The scale ratio follows the theme density: compact 1.2, comfortable 1.25, spacious 1.333.
- All bundled fonts are open source families that are also on Google Fonts, so the client can install them.

## 5. Shape, spacing and elevation

Source: `tokens.radius` (`none`, `sm`, `md`, `lg`, `full`), `tokens.spacing` (4 px base grid), `tokens.shadow` (`sm`, `md`, `lg`), `tokens.breakpoint`.

## 6. Applications

Show two or three real designs created with the `design_system_id`: a social graphic, a landing page hero, a mobile screen. Use `export_design` (`png`) for the images. Note the design ids so the work can be continued.

## 7. Files delivered

List what you exported, with the `path` or `url` from each `export_design` result:

- Logo SVG zip and icon PNG.
- Style guide PNG or PDF (`style_guide_design_id`).
- Tokens: the `tokens` export zip of any UI design built with the system (`tokens.json` in W3C DTCG format, `tokens.css`, `tailwind-theme.css`, `tokens.raw.json`), or the output of `generate_design_tokens`.
- The `design_system_id` for future ADI work.

## Suggested call sequence

1. `generate_color_palette` (optional)
2. `create_design_system`
3. `create_logo` with `design_system_id`
4. `generate_design_variations` on the logo, choose, delete the others
5. `create_social_media_design` and `create_landing_page` with `design_system_id`
6. `inspect_design` on each application
7. `generate_design_tokens` with `design_system_id`
8. `export_design` for logo, style guide and applications
