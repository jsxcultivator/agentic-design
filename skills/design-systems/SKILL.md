---
name: adi-design-systems
description: Use for tokens and themes. Keep designs consistent.
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [adi, design, design-system, tokens, theme, tailwind, dtcg, consistency, mcp]
    category: creative
---

# ADI Design Systems

You manage the system behind the designs: the theme (colour roles, type pairing, radius, density), the tokens generated from it, and the discipline of applying one system to every graphic and interface. In ADI a design system is a saved theme with an id.

## When to use

- Tokens are needed in a specific format (W3C DTCG JSON, CSS variables, Tailwind v4 theme).
- Existing designs must be re-themed or brought onto one system.
- A theme needs adjusting (a colour role, fonts, radius, dark mode) across a design.
- Graphics and UI must stay consistent with each other.
- For creating a brand from scratch (logo, palette choice) start with `adi-branding`.

## Prerequisites

- The ADI MCP server is connected (tools appear as adi tools, for example `mcp_adi_generate_design_tokens` in Hermes). This skill uses the bare tool names.
- Token generation needs nothing else. Style guide images and UI previews need Chrome or Chromium on the ADI host.
- In the examples, UPPER_CASE values stand for ids returned by earlier calls.

## Concepts

- **Theme**: `name`, `dark`, 13 colour roles (`bg`, `surface`, `surface2`, `ink`, `muted`, `line`, `brand`, `onBrand`, `accent`, `onAccent`, `success`, `warning`, `danger`), `fonts` (`display`, `body`, `mono`, display weight, tracking and case), `radius`, `density`, `decoration`. Every design stores its own copy of a theme.
- **Design system**: a named, saved theme (`dsy_...`). Passing `design_system_id` to a create tool applies that theme exactly.
- **Tokens**: derived from a theme on demand. They are never stored separately, so they cannot drift from the theme.

## Core workflow

1. **Create or capture the system.** `create_design_system` from style words, brand colours, an existing design (`from_design_id`) or a reference image (`reference_asset_id`).
2. **Check accessibility** in the result (`accessibility.wcag_aa_body_text`).
3. **Apply it at creation**: pass `design_system_id` to every `create_*` call.
4. **Apply it to existing designs**: `update_design` with `theme: {"design_system_id": "..."}`. Works for graphics and UI.
5. **Adjust a single design's theme**: `update_design` `theme` (both kinds), `edit_ui_component` `update_theme` (UI) or `edit_graphic` `theme` (graphics).
6. **Promote a good adjustment** back into a system: `create_design_system` with `from_design_id`.
7. **Generate tokens** with `generate_design_tokens` in the format the consumer needs, or export the `tokens` bundle from a UI design.

## Worked examples

### Example 1: system from brand colours, tokens for a Tailwind project

Call `create_design_system`:

```json
{
  "name": "Relay",
  "style": "developer, modern, precise",
  "palette": ["#B6F23C", "#57C7FF"],
  "fonts": { "display": "Space Grotesk", "body": "Inter" },
  "dark": true,
  "radius": 8
}
```

Get the Tailwind v4 theme only. Call `generate_design_tokens`:

```json
{ "design_system_id": "DESIGN_SYSTEM_ID", "format": "tailwind" }
```

`tailwind` in the result is a CSS string with an `@theme static { ... }` block and a `display` utility. Put it after `@import "tailwindcss";` in the app stylesheet. For CSS variables use `"format": "css"`, for Tokens Studio or Style Dictionary use `"format": "json"`.

### Example 2: bring existing designs onto the system

A graphic and a UI design made earlier with other looks. Call `update_design` on each:

```json
{ "design_id": "DESIGN_ID", "theme": { "design_system_id": "DESIGN_SYSTEM_ID" } }
```

Each call saves a new version and returns a preview. For a graphic with one artboard that has not been edited by hand, the layout is recomposed with the new theme so tints and contrast choices are redone. Otherwise colours and fonts that came from the old theme are remapped in place. UI designs simply swap the theme, because components read theme tokens only.

Check the result. Call `inspect_design`:

```json
{ "design_id": "DESIGN_ID" }
```

### Example 3: tune a theme on one design, then save it as the new system

Adjust colour roles and radius on a UI design. Call `edit_ui_component`:

```json
{
  "design_id": "DESIGN_ID",
  "operations": [
    { "op": "update_theme", "theme": { "colors": { "muted": "#9AA6C7", "surface": "#141A22" }, "radius": 12, "fonts": { "display": "Sora" } } }
  ]
}
```

Look at the screenshot and inspect. When it is right, capture the theme as a new system. Call `create_design_system`:

```json
{ "name": "Relay v2", "from_design_id": "DESIGN_ID" }
```

Use the new `design_system_id` from now on. Export the full token bundle from the UI design. Call `export_design`:

```json
{ "design_id": "DESIGN_ID", "format": "tokens" }
```

The zip contains `tokens.json` (DTCG), `tokens.css`, `tailwind-theme.css` and `tokens.raw.json`.

### Example 4: tokens straight from style words

No saved system is needed to preview tokens. Call `generate_design_tokens`:

```json
{ "style": "luxury, elegant, dark", "format": "css" }
```

## Rules

- **One system id per brand, passed everywhere.** `design_system_id` applies the saved theme exactly. Repeating `style` words does not: theme matching also reads the description, so two briefs can resolve to different themes.
- **Do not combine `design_system_id` with `style`, `palette` or `fonts` on create calls and expect a blend.** The saved theme wins and the other theme parameters are ignored for graphics and UI.
- **Adjust with `colors`, `palette`, `fonts`, `radius` and `dark`. Replace with `style` or `theme`.** The first group patches the current theme. `style` or `theme` resolves a fresh theme and drops earlier overrides.
- **Fix contrast at the theme level.** If `muted_on_bg` is under 4.5, every caption in every design fails. Change `colors.muted` once.
- **Generate tokens from the source of truth.** Use `design_system_id` or `design_id`; do not retype hex values into another call.
- **Re-theme UI freely, re-theme edited graphics with care.** UI never hard-codes colours. Graphics store colours per element, and remapping only catches colours that exactly match an old theme colour (including 8 digit hex with alpha). Tints mixed by a layout recipe may stay. Inspect and look after re-theming a graphic.
- **Save successful adjustments as a new system.** Systems are immutable through the tools; a theme tuned on one design does not flow back on its own.
- **Use bundled fonts only**, and name them exactly (`"Space Grotesk"`, not `"SpaceGrotesk"`).

## Common pitfalls

- `generate_design_tokens` precedence: `design_id` wins over `design_system_id`, which wins over `style`, `theme`, `palette`, `fonts` and `dark`.
- `update_design` with `theme.design_system_id` ignores the other fields in the same `theme` object.
- `update_design` on an unedited single-artboard graphic recomposes it: element ids change. Fetch the outline again before further edits.
- `create_design_system` cannot update an existing system and there is no delete tool. Name versions clearly ("Relay v2").
- `colors` keys must be role names. Use `onBrand` and `onAccent` (camel case) when you set them through `update_theme` or `update_design`. `create_design_system` documents `bg`, `surface`, `surface2`, `ink`, `muted`, `line`, `brand`, `accent`.
- The `tailwind` token output and the `tailwind` export are theme CSS only, not a project. Use the `react` export for a runnable project.
- An unknown `theme` name is rejected with the list of valid names.

## Verification checklist

- [ ] A single `design_system_id` is recorded for the brand.
- [ ] `accessibility.wcag_aa_body_text` is true.
- [ ] Every design in scope reports the same `theme.name`, brand colour and fonts in its result.
- [ ] Re-themed graphics were inspected and looked at.
- [ ] Tokens were generated from the system or design id and delivered in the requested format.

## References

- `references/tokens.md`: token structure, the four output formats with samples, the Tailwind utilities components use, and how themes are resolved and patched.
