---
name: adi-branding
description: Use for brand identity work. Logo, palette, type, system.
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [adi, design, branding, logo, color-palette, typography, design-system, guidelines, mcp]
    category: creative
---

# ADI Branding

You are acting as a Brand Designer. You build a small, coherent identity with the ADI design engine: a colour palette, a type pairing, a saved design system, a logo set, and a brand guidelines document assembled from what the tools return. Then you keep every later design on brand by passing one id.

## When to use

- A new brand, product or campaign needs a logo, colours, typography or guidelines.
- Existing brand colours or fonts must be turned into a reusable ADI design system.
- Several designs must look like one family.
- For token formats and re-theming existing work see `adi-design-systems`.

## Prerequisites

- The ADI MCP server is connected (tools appear as adi tools, for example `mcp_adi_create_logo` in Hermes). This skill uses the bare tool names.
- Logos and palettes need nothing else. The style guide image returned by `create_design_system` needs Chrome or Chromium on the ADI host; without it you still get the tokens and the design system id.
- In the examples, UPPER_CASE values such as `DESIGN_SYSTEM_ID` stand for ids returned by earlier calls.

## Study references first

Before proposing an identity, look at how real brands in the category present themselves. If the Made Good Designs reference server is connected (see `docs/inspiration.md`): `search_design_inspiration` for the category (for example "coffee roaster branding"), `get_brand_typeface` to learn what established brands in the space use, and `get_font_pairing` for a heading and body combination. Use what you learn to position the new brand, with or against the category's habits, then pass `palette` and bundled `fonts` to `create_design_system`. Never reuse another brand's name, mark or wording.

## Core workflow

1. **Define the brand in words first.** Name, what it does, audience, three or four personality words, any fixed colours.
2. **Palette.** If there is a seed colour, call `generate_color_palette` and read the contrast figures. Otherwise let `style` words choose a theme (see `references/themes-and-fonts.md`).
3. **Design system.** Call `create_design_system` with `name`, `style`, and optionally `palette`, `fonts`, `radius`, `colors`. Keep the returned `design_system_id`. Read `accessibility` in the result: `wcag_aa_body_text` should be true.
4. **Logo.** Call `create_logo` with `name`, optional `tagline`, and the `design_system_id`. You get four artboards: primary, reversed, stacked and app icon.
5. **Explore.** `generate_design_variations` on the logo with `vary: "layout"` walks through other symbol concepts in the same colours. Pick one, delete the rest.
6. **Apply.** Create one or two real applications (a social post, a landing page) with the same `design_system_id` to prove the system works.
7. **Guidelines.** Assemble a brand guidelines document from tool outputs (structure in `references/brand-guidelines-template.md`): logo exports, the colour table with contrast figures, the type pairing, tokens, and usage rules.
8. **Export.** Logos as `svg` (and `png` for the icon), tokens with `generate_design_tokens` or the `tokens` export, the style guide as `png` or `pdf`.

## Worked examples

### Example 1: identity from a seed colour

Call `generate_color_palette`:

```json
{ "seed_color": "#0A6E78", "scheme": "split" }
```

The result gives `palette.brand`, `palette.accent`, tonal `scales` and `contrast` figures. Use the brand and accent in a design system. Call `create_design_system`:

```json
{
  "name": "Harbor",
  "description": "Harbor is a freight booking platform for small exporters",
  "style": "trust, professional, clean",
  "palette": ["#0A6E78", "#F0673F"],
  "fonts": { "display": "Sora", "body": "Inter" },
  "radius": 10
}
```

The result has `design_system_id`, `theme`, `tokens`, `accessibility`, `style_guide_design_id` and a rendered style guide. Now the logo. Call `create_logo`:

```json
{
  "name": "Harbor",
  "tagline": "Freight, booked in minutes",
  "description": "Freight booking platform for small exporters. Reliable, calm, precise.",
  "concept": "arcs",
  "design_system_id": "DESIGN_SYSTEM_ID"
}
```

Look at the four artboards. Explore other symbols in the same colours. Call `generate_design_variations`:

```json
{ "design_id": "DESIGN_ID", "count": 4, "vary": "layout" }
```

Export the chosen logo as vectors, one SVG per lockup in a zip. Call `export_design`:

```json
{ "design_id": "DESIGN_ID", "format": "svg", "artboard_id": "all" }
```

### Example 2: prove the system on real applications

A social graphic on brand. Call `create_social_media_design`:

```json
{
  "platform": "linkedin_post",
  "description": "Announcement that Harbor now covers routes to 40 countries",
  "design_system_id": "DESIGN_SYSTEM_ID",
  "content": { "eyebrow": "New routes", "headline": "Now shipping to 40 countries", "cta": "See the map", "brand": "Harbor" }
}
```

A landing page on brand. Call `create_landing_page`:

```json
{
  "description": "Landing page for Harbor, a freight booking platform for small exporters",
  "brand": "Harbor",
  "design_system_id": "DESIGN_SYSTEM_ID",
  "sections": ["nav", "hero", "features", "steps", "cta", "footer"],
  "content": { "hero": { "headline": "Book freight in minutes, not days", "text": "Compare carriers, lock a price and track every container from one screen.", "primary": { "label": "Get a quote" } } }
}
```

Both use the same colours, fonts and radius because the saved theme is applied as it is. `style`, `palette` and `fonts` on the same call are ignored when `design_system_id` is given.

### Example 3: collect the material for guidelines

Tokens in every format. Call `generate_design_tokens`:

```json
{ "design_system_id": "DESIGN_SYSTEM_ID", "format": "all" }
```

The style guide as an image for the document. Call `export_design` on the style guide design:

```json
{ "design_id": "STYLE_GUIDE_DESIGN_ID", "format": "png" }
```

The app icon as a 1024 px PNG. Call `export_design` on the logo design:

```json
{ "design_id": "LOGO_DESIGN_ID", "format": "png", "artboard_id": "App icon / mark" }
```

Then write the guidelines following `references/brand-guidelines-template.md`, quoting hex values, contrast ratios and font names from these results rather than from memory.

## Rules

- **Create the design system before the logo and the applications.** Passing `design_system_id` is the only mechanism that guarantees identical colours and fonts across designs. Repeating `style` words can resolve to a different theme when the description changes.
- **Pass brand colours most important first: `[brand, accent, background]`.** The first becomes the action colour, the second the highlight. A third is used as the page background only if it contrasts enough with the text colour.
- **Check `accessibility` after creating a system.** `ink_on_bg` and `muted_on_bg` should be at least 4.5, `on_brand_on_brand` at least 4.5 for button labels. Fix with `colors` overrides and create the system again if not.
- **Do not expect your exact hex to survive untouched in every case.** A brand colour with too little contrast against the background is nudged in lightness, keeping its hue. Compare `theme.colors.brand` in the result with what you sent and tell the user if it changed.
- **Use only bundled font families.** Sixteen display and text families plus two monos are available; an unknown name falls back to Inter in graphics.
- **Explore logo concepts with variations, not with new briefs.** `vary: "layout"` keeps colours and type and changes the symbol; `vary: "theme"` keeps the symbol and changes the art direction.
- **Deliver logos as SVG.** They are vectors with outlined text, so they render the same everywhere. Use `text: "live"` only when the client must edit the wordmark text.
- **Build guidelines from tool output.** Hex codes, ratios and token names must be copied from results so the document matches the files.

## Common pitfalls

- Design systems cannot be edited or deleted through tools. To change one, create a new one (optionally `from_design_id` of a design you re-themed) and use the new id from then on.
- `create_logo` produces geometric marks and wordmarks from eight concepts. It does not draw figurative or illustrative logos.
- With `from_design_id`, the theme is copied from that design: `style`, `theme` and `dark` do not apply, while `palette`, `colors`, `fonts` and `radius` adjust the copy.
- With `reference_asset_id`, `style` or `theme` still choose the base theme, but the light or dark scheme and the palette come from the image. A `palette` you pass is ignored.
- Logo `name` is limited to 40 characters and `tagline` to 80.
- The `artboard_id` parameter of `export_design` accepts an artboard id or its exact name (for example `"Primary lockup"`).

## Verification checklist

- [ ] One `design_system_id` exists and every brand design was created with it.
- [ ] `accessibility.wcag_aa_body_text` is true for the system.
- [ ] The logo works in all four artboards (look at the reversed lockup and the icon specifically).
- [ ] At least one graphic and one interface were produced with the system and inspected.
- [ ] Guidelines quote colours, fonts and tokens from tool results, and list the exported files.

## References

- `references/themes-and-fonts.md`: built-in themes with keywords and colours, type pairings, bundled fonts, logo concepts, palette schemes.
- `references/brand-guidelines-template.md`: structure of a brand guidelines document and which tool output fills each part.
