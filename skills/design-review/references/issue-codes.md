# Inspection issue codes

Source: `packages/renderer/src/inspect-graphic.ts`, `packages/renderer/src/inspect-ui.ts`, `packages/design-system/src/tokens.ts` (`checkBrandConsistency`).

## Report shape

```json
{
  "design_id": "dsn_k3j2h1g0f9",
  "version": 3,
  "score": 82,
  "passed": true,
  "summary": "0 error(s), 3 warning(s), 0 note(s). Design passes.",
  "counts": { "error": 0, "warning": 3, "info": 0 },
  "issues": [
    { "code": "tight_margin", "severity": "warning", "message": "...", "elementId": "el_...", "artboardId": "ab_...", "suggestion": "...", "data": { "marginPx": 18 } }
  ],
  "checked": ["bounds", "text_overflow", "..."]
}
```

- Score: 100 - 15 x errors - 6 x warnings - 1 x info, never below 0.
- Passed: zero errors and score >= 80.
- Issues are sorted errors first. Graphic issues carry `artboardId`; UI issues carry `screenId` and `viewport`.
- `fix`, when present, is an array of operations for `edit_graphic` (graphics) or `edit_ui_component` (UI).

## Graphic issues

`min` below means the shorter side of the artboard. Text geometry is the measured ink box of the glyphs, not the text box.

| code | Severity | Trigger | Automatic `fix` |
|---|---|---|---|
| `out_of_bounds` | error | Text ink extends more than 1 px past the artboard. | Yes. Text wider or taller than 95% of the artboard: reduce `fontSize`. Otherwise: `transform_element` back inside with a 5% margin. |
| `low_contrast` | error when the ratio is under 67% of the requirement, else warning | Contrast of text colour against the rendered background behind it is under 4.5:1, or under 3:1 for large text (font size at least 4.5% of `min`). Skipped for text with opacity or alpha of 0.5 or less. | Yes: `update_element` with a `fill` of the same hue that reaches the ratio. |
| `text_overlap` | error | Two text ink boxes overlap by more than 12% of the smaller one. | No. |
| `missing_asset` | error | An image `src` is an asset id that cannot be resolved. | No. |
| `tight_margin` | warning | Text ink is closer to an edge than 2.5% of `min`. Recommended margin: 5% of `min`. | No. |
| `text_overflow` | warning | A word is wider than its text box, or the text is taller than its box (and `fit` is not `shrink`). | Yes: `fit: "shrink"` for width, a larger `height` for height. |
| `text_too_small` | warning | Font size under 1.4% of `min`. | Yes: `fontSize` set to 1.8% of `min`. |
| `misaligned` | warning | Left edges of two left-aligned texts differ by more than 0.75 px but no more than 1.2% of the width (a near miss). | Yes: `transform_element` with `dx`. |
| `zero_size` | warning | A non-line element has no width. | Yes: `remove_element`. |
| `too_many_fonts` | warning | More than three font families in use. | No. |
| `busy_background` | info | Contrast passes on average but the background behind the text varies strongly. | No. Add a scrim or solid panel. |
| `too_many_sizes` | info | More than six distinct font sizes. | No. |
| `weak_hierarchy` | info | With three or more texts, the largest is less than 1.25 times the next size. | No. |
| `no_focal_text` | info | No text has the role headline, brand or stat (not checked for illustrations). | No. |
| `off_palette_color` | info | A text colour is far from every theme colour. | No. |
| `off_brand_font` | info | A text font is not one of the theme fonts. | No. |
| `theme_contrast` | info | The theme's ink on background contrast is under 4.5:1. | No. |

How contrast is measured: the artboard is rendered once without any text at low resolution, and the average colour inside each text's ink box is taken as its background. This accounts for images, gradients and shapes behind text.

### auto_fix (graphics only)

`inspect_design` or `inspect_graphic` with `auto_fix: true`:

1. Collects the `fix` operations of every error and warning (info issues are left alone).
2. Applies them one at a time, skipping any that no longer apply.
3. Saves a version, inspects again, and repeats for up to three rounds.
4. Returns the final report plus `auto_fix: {applied, score_before, score_after, issues_before, issues_after}` and a new preview if anything was applied.

## UI issues

Measured in a real browser at each viewport. `elementId` is the `block_id` of the block containing the problem.

| code | Severity | Trigger | Fix |
|---|---|---|---|
| `horizontal_overflow` | error | The page is wider than the viewport. `data.culprits` lists up to three elements that extend past the edge. | Shorten or restructure content in the named block. |
| `low_contrast` | error when the ratio is under 67% of the requirement, else warning | Text contrast under 4.5:1, or under 3:1 for large text (24 px and up, or 18.66 px and up at weight 700 or more). Text over background images is skipped. | `update_theme` with better `colors.muted` or `colors.ink`, or change the block. |
| `clipped_content` | warning | Text is cut off by a container with hidden overflow (ellipsis truncation is allowed). | Shorten the text. |
| `text_too_small` | warning | Text renders under 11 px. | Change the content or block. |
| `small_tap_target` | warning under 28 px high, else info | On mobile layouts and viewports up to 480 px wide: links, buttons, inputs and selects smaller than 40 x 40 px. Targets at least 40 px high and 24 px wide pass. Inline links in running text are ignored. | Usually a component matter; report it. |
| `missing_alt` | warning | An `img` has no `alt` attribute. | Add alt text (custom trees: `alt` on the node). |
| `no_h1` | warning | A web page has headings but no `h1`. | Add a hero or a page title. |
| `multiple_h1` | warning | More than one `h1`. | Keep one hero-level heading. |
| `heading_skip` | info | A heading level is skipped (reported once). | Reorder sections or accept. |
| `empty_block` | warning | A block renders no visible content. | Automatic: `remove_block`. Or fill in its props. |

Heading checks do not run on mobile app screens. The same finding at several viewports is merged into one issue with a combined `viewport` value such as `"desktop, mobile"`.

Default viewports: desktop (1440 x 900), tablet (834 x 1112) and mobile (390 x 844) for web designs; mobile only for app screens.

## What inspection does not check

- Whether the message is right, the copy is good or the layout is attractive.
- Spelling and grammar.
- Platform safe zones for social formats.
- Image quality or resolution.
- Keyboard and screen reader behaviour beyond alt text and heading order.
- Colour blindness simulation.
