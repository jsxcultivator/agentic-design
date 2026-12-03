# edit_ui_component operations and UI document rules

Source: `packages/ui-engine/src/ops.ts`, `packages/ui-engine/src/compose.ts`, `packages/design-system/src/themes.ts`.

## The UI document

```json
{
  "kind": "ui",
  "platform": "web",
  "theme": { "name": "cobalt-paper", "dark": false, "colors": { "bg": "#FFFFFF", "brand": "#2440E6" }, "fonts": { "display": "Bricolage Grotesque", "body": "Inter" }, "radius": 12 },
  "screens": [
    {
      "id": "scr_ab12cd34ef",
      "name": "Landing Page",
      "layout": "page",
      "blocks": [
        { "id": "blk_k3j2h1g0f9", "type": "hero", "variant": "split", "props": { "headline": "Know your API is down before your customers do" } }
      ]
    }
  ],
  "meta": { "type": "landing_page", "brand": "Relay", "responsive": true }
}
```

(The theme is abbreviated here; the full shape is in `packages/shared/src/types.ts`.) `layout` is `page` (scrolling website), `dashboard` (app shell with a 12 column grid) or `mobile` (390 x 844 phone frame). A screen may carry `shell` data: dashboard navigation, or the mobile tab bar.

`get_design` returns: `detail: "summary"` (theme, screens, block ids and types), `"outline"` (adds a props preview per block, arrays shown as `[N items]`), `"full"` (adds the complete `document`).

## Operations

`edit_ui_component` takes `design_id`, `operations` (1 to 200), `screen_id?` (which screen to show in the returned preview) and `render?`. Operations run in order. The call is atomic: the first failing operation aborts it and nothing is saved. A successful call saves one new version.

| op | Fields | Effect |
|---|---|---|
| `update_block` | `block_id`, `props?`, `variant?` | Shallow merge of `props` (a `null` value removes the prop) and/or a variant switch. The variant must exist for that block type. |
| `set_prop` | `block_id`, `path`, `value` | Sets one nested value. `path` uses dots: `headline`, `items.0.title`, `tiers.1.price`. Missing intermediate objects and arrays are created. `value: null` deletes the key or removes the array item. |
| `add_block` | `type`, `props?`, `variant?`, `screen_id?`, `index?` or `after?` (a block id) | Adds a block. Without `index` or `after` it goes to the end of the screen, except on web pages where it goes before the footer. |
| `remove_block` | `block_id` | Deletes the block. |
| `move_block` | `block_id`, `index` | Moves the block within its screen. |
| `duplicate_block` | `block_id` | Copies the block right after the original. |
| `update_theme` | `theme` | Re-skins every screen. See below. |
| `add_screen` | `name`, `layout?`, `blocks?`, `shell?` | Adds a screen. `layout` defaults to the layout of the first screen. A new mobile screen reuses the tab bar of an existing screen unless `shell` is given. |
| `remove_screen` | `screen_id` | A design keeps at least one screen. |
| `update_screen` | `screen_id`, `name?`, `shell?` | Renames the screen or shallow merges shell data (dashboard nav, title, user; mobile tabs). |

`screen_id` accepts a screen id or a screen name (case-insensitive).

The response lists `applied`: one entry per operation with the `affected` ids (new block or screen ids included).

## Theme overrides (`update_theme`, and `theme` on `update_design`)

| Field | Effect |
|---|---|
| `style` | Resolves a new theme from style words. Replaces the current theme entirely. |
| `theme` | Switches to a built-in theme by name. Replaces the current theme entirely. Unknown names are rejected with the list of valid names. |
| `palette` | `[brand, accent?, background?]`. Derives accessible on-colours and tints neutrals toward the brand hue. A brand colour with too little contrast against the background is nudged, keeping its hue. |
| `colors` | Sets individual roles: `bg`, `surface`, `surface2`, `ink`, `muted`, `line`, `brand`, `accent`, `onBrand`, `onAccent`, `success`, `warning`, `danger`. `onBrand` and `onAccent` are recomputed when you change `brand` or `accent` without giving them. |
| `fonts` | `{display?, body?}` with bundled family names. |
| `radius` | Base corner radius in px (0 to 40). |
| `dark` | Flips between light and dark, keeping the brand and accent hues. |

`style` and `theme` are for a new direction. For adjustments use the other fields: they patch the current theme in place.

## How `content` is keyed at creation

| Design kind | Key structure | Example |
|---|---|---|
| Web page | section type -> props | `{"hero": {"headline": "..."}, "pricing": {"tiers": [...]}}` |
| Web page, forcing a variant | section type -> `variant` | `{"hero": {"variant": "centered", "headline": "..."}}` |
| Dashboard | block type -> props, plus `shell` | `{"shell": {"title": "..."}, "d.kpis": {"items": [...]}}` |
| Mobile app | screen key -> block type -> props | `{"home": {"m.balance": {"amount": "$12,480.20"}}}` |

Overrides are merged over the engine's defaults for that block, so you can pass only the props you want to change.

For mobile apps, full control over a screen is available by passing a screen spec instead of a name in `screens`:

```json
{ "name": "Rewards", "blocks": [ { "type": "m.header", "props": { "title": "Rewards", "large": true } }, { "type": "m.stats", "props": { "items": [ { "label": "Points", "value": "2,340" }, { "label": "Tier", "value": "Gold" } ] } } ] }
```

## Recipes for common edits

Change one pricing figure:

```json
{ "design_id": "DESIGN_ID", "operations": [ { "op": "set_prop", "block_id": "PRICING_BLOCK_ID", "path": "tiers.1.price", "value": "$59" } ] }
```

Insert a stats band after the hero:

```json
{ "design_id": "DESIGN_ID", "operations": [ { "op": "add_block", "type": "stats", "after": "HERO_BLOCK_ID", "props": { "items": [ { "value": "12", "label": "Regions" }, { "value": "60 s", "label": "Check interval" }, { "value": "99.99%", "label": "Platform uptime" } ] } } ] }
```

Fix low contrast secondary text across the design:

```json
{ "design_id": "DESIGN_ID", "operations": [ { "op": "update_theme", "theme": { "colors": { "muted": "#4A5568" } } } ] }
```

Switch to dark mode:

```json
{ "design_id": "DESIGN_ID", "operations": [ { "op": "update_theme", "theme": { "dark": true } } ] }
```

Update dashboard navigation:

```json
{ "design_id": "DESIGN_ID", "operations": [ { "op": "update_screen", "screen_id": "SCREEN_ID", "shell": { "title": "Revenue", "user": { "name": "Amara Diallo", "role": "Finance lead" } } } ] }
```

Remove a section and reorder another:

```json
{ "design_id": "DESIGN_ID", "operations": [ { "op": "remove_block", "block_id": "LOGOS_BLOCK_ID" }, { "op": "move_block", "block_id": "PRICING_BLOCK_ID", "index": 2 } ] }
```

## Screenshots and inspection

- `take_design_screenshot`: `viewports` default to desktop and mobile for web and mobile for app screens. `full_page` defaults to true for web and false for mobile screens. Full page captures are capped at 14000 px height. Custom viewports: `{"width": 1024, "height": 768, "name": "ipad-landscape"}`.
- `inspect_ui_design`: default viewports are desktop, tablet and mobile for web (desktop only when the design was created with `responsive: false`) and mobile for app screens. All screens are checked unless `screen_id` is given.
- Pages are rendered with JavaScript disabled and network access blocked. Components need no script: menus and accordions use native `details` and `summary` elements. Remote images referenced by URL do not load in screenshots.
