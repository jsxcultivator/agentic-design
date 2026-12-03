# edit_graphic operations and the element model

Source: `packages/graphics-engine/src/ops.ts` (operations) and `packages/shared/src/types.ts` (elements).

## How edit_graphic applies changes

`edit_graphic` takes `design_id` plus any of `theme`, `content`, `background` and `operations`. They are applied in this order:

1. `theme`: colours and fonts that came from the old theme are remapped to the new one.
2. `content`: for each role given, every text element with that role (on all artboards) gets the new text. A role that does not exist fails with `not_found`.
3. `background`: sets the background of every artboard.
4. `operations`: in list order.

The whole call is atomic: the first failing operation aborts it and nothing is saved. The error message names the operation number. A successful call saves one new version and marks the design as edited. Pass `render: false` to skip the preview.

## Operations

| op | Fields | Effect |
|---|---|---|
| `update_element` | `id`, or `ids`, or `where: {role?, type?, name?}`; `props` | Sets properties. A `null` value removes the property. `id`, `type` and `children` cannot be changed. `where` matches across all artboards. |
| `add_element` | `element`, `index?`, `parent_id?`, `artboard_id?` | Adds an element on top (or at layer `index`). `parent_id` must be a group. Default artboard: the first. |
| `remove_element` | `id` | Deletes the element. |
| `duplicate_element` | `id`, `dx?`, `dy?` | Copies the element with new ids, offset by `dx`/`dy` (default 24, 24). |
| `transform_element` | `id`, `x?`, `y?`, `dx?`, `dy?`, `width?`, `height?`, `scale?`, `rotation?` | Moves, resizes, scales around the centre, or rotates (degrees). Works on groups. |
| `reorder_element` | `id`, `to`: `front`, `back`, `forward`, `backward` or a layer index | Changes stacking order within the parent. |
| `group_elements` | `ids`, `name?` | Groups elements that share a parent. Returns the new group id (`grp_...`). |
| `ungroup_element` | `id` | Replaces a group with its children. |
| `align_elements` | `ids`, `align`: `left`, `center`, `right`, `top`, `middle`, `bottom`; `relative_to?`: `artboard` or `selection` | Default reference: the artboard for one id, the common box for several. |
| `distribute_elements` | `ids` (at least 3), `axis`: `horizontal` or `vertical` | Equal gaps between the first and last element. |
| `set_background` | `fill`, `artboard_id?` | `fill` is a hex colour or a gradient object. |
| `resize_artboard` | `width`, `height`, `mode?`: `scale` or `crop`, `artboard_id?` | Low level resize. Prefer the `resize_design` tool, which can recompose. |

Text auto height: when `text`, `fontSize`, `fontFamily`, `fontWeight`, `lineHeight`, `letterSpacing`, `width`, `textTransform` or `italic` changes and you do not pass `height`, the text box height is recalculated (unless `fit` is `shrink`). Text anchored with `verticalAlign` `bottom` or `middle` keeps its anchor.

The response lists `applied`: one entry per operation with the `affected` element ids. Use those ids in later calls (for example the id of a new group or a duplicated element).

## Element types

All elements share: `id`, `name?`, `role?`, `x`, `y`, `width`, `height`, `rotation?`, `opacity?`, `visible?`, `locked?`, `shadow?: {x, y, blur, color, opacity?}`, `blur?`, `blend?` (`normal`, `multiply`, `screen`, `overlay`, `soft-light`), `mask?: {type: "fade", angle, from?, to?}`. Coordinates are artboard pixels from the top left.

| type | Specific properties | Defaults when added |
|---|---|---|
| `text` | `text`, `fontFamily`, `fontSize`, `fontWeight?`, `italic?`, `fill?`, `align?` (`left`, `center`, `right`), `verticalAlign?` (`top`, `middle`, `bottom`), `lineHeight?`, `letterSpacing?`, `textTransform?` (`none`, `uppercase`, `lowercase`), `fit?` (`none`, `shrink`), `stroke?`, `strokeWidth?` | fontSize = artboard width / 20, weight 400, fill #111111, lineHeight 1.2; width and height measured from the text |
| `rect` | `fill?`, `stroke?`, `strokeWidth?`, `strokeDash?`, `radius?` (number or four corners) | fill #888888, size = artboard width / 4 |
| `ellipse` | `fill?`, `stroke?`, `strokeWidth?` | fill #888888 |
| `line` | `stroke`, `strokeWidth`, `strokeDash?`, `cap?` (`butt`, `round`, `square`); runs from (x, y) to (x + width, y + height) | stroke #111111, strokeWidth 2 |
| `path` | `d` (required, SVG path data in `viewBox` units), `viewBox: [w, h]`, `fill?`, `stroke?`, `strokeWidth?`, `fillRule?` | viewBox [100, 100], fill #111111 |
| `image` | `src` (required: asset id, or data:/https: URL), `fit?` (`cover`, `contain`, `fill`), `focus?: {x, y}` (0 to 1), `radius?`, `clip?` (`none`, `ellipse`), `stroke?`, `strokeWidth?` | |
| `icon` | `icon` (required: Lucide name, find with `search_assets` `kind: "icon"`), `color?`, `strokeWidth?` | size = artboard width / 12 |
| `pattern` | `pattern` (`dots`, `grid`, `lines`, `diagonal`, `cross`, `waves`, `grain`, `rings`, `checker`), `color?`, `scale?` (cell size px), `weight?`, `radius?` | pattern dots |
| `group` | `children` (elements in absolute artboard coordinates), `clip?: {x, y, width, height, radius?}` | box = union of children |

Roles: `background`, `headline`, `subheadline`, `body`, `eyebrow`, `cta`, `brand`, `footer`, `image`, `decoration`, `logo-mark`, `stat`, `label`.

Fills: a hex string (`#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA`), a linear gradient `{"type":"linear","angle":135,"stops":[{"offset":0,"color":"#2440E6"},{"offset":1,"color":"#9B6BFF"}]}` or a radial gradient `{"type":"radial","cx"?,"cy"?,"r"?,"stops":[...]}`. Stops accept `opacity`.

## Recipes for common edits

Change words by role:

```json
{ "design_id": "DESIGN_ID", "content": { "headline": "New words", "cta": "Book a demo" } }
```

Recolour and resize one text element:

```json
{ "design_id": "DESIGN_ID", "operations": [
  { "op": "update_element", "id": "ELEMENT_ID", "props": { "fill": "#FFFFFF", "fontSize": 96, "letterSpacing": -0.02 } }
] }
```

Gradient background on one artboard:

```json
{ "design_id": "DESIGN_ID", "operations": [
  { "op": "set_background", "artboard_id": "ARTBOARD_ID", "fill": { "type": "linear", "angle": 160, "stops": [ { "offset": 0, "color": "#0A0F1F" }, { "offset": 1, "color": "#19224A" } ] } }
] }
```

Place an imported photo behind everything:

```json
{ "design_id": "DESIGN_ID", "operations": [
  { "op": "add_element", "index": 0, "element": { "type": "image", "role": "image", "src": "ASSET_ID", "x": 0, "y": 0, "width": 1080, "height": 1350, "fit": "cover" } }
] }
```

Add an icon and a pattern:

```json
{ "design_id": "DESIGN_ID", "operations": [
  { "op": "add_element", "element": { "type": "icon", "icon": "sparkles", "color": "#FFB347", "x": 80, "y": 80, "width": 72, "height": 72 } },
  { "op": "add_element", "index": 0, "element": { "type": "pattern", "pattern": "dots", "color": "#FFFFFF", "opacity": 0.12, "scale": 28, "x": 0, "y": 0, "width": 1080, "height": 1350 } }
] }
```

Nudge an element and bring it to the front:

```json
{ "design_id": "DESIGN_ID", "operations": [
  { "op": "transform_element", "id": "ELEMENT_ID", "dy": -40 },
  { "op": "reorder_element", "id": "ELEMENT_ID", "to": "front" }
] }
```

Re-skin with another theme or brand colours:

```json
{ "design_id": "DESIGN_ID", "theme": { "palette": ["#0A6E78", "#F0673F"], "fonts": { "display": "Sora" } } }
```

## Undo, redo and versions

Every successful edit is a new version. `update_design` with `action: "undo"` or `"redo"` moves one version; `restore_version: N` jumps to a version. A new edit after an undo discards the redo history. `get_design` lists the ten most recent versions with their summaries.
