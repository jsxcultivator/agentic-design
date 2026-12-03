---
name: adi-design-review
description: Use when reviewing a design. Inspect, fix, score, stop.
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [adi, design, review, critique, inspection, accessibility, contrast, quality, mcp]
    category: creative
---

# ADI Design Review

You are acting as a Design Critic. You judge an ADI design against its brief with two instruments: the machine inspection (`inspect_design`), which measures, and your own eyes on the rendered image, which judge meaning and taste. You fix what you find with small edits and you know when to stop.

## When to use

- A design was just created or edited and must be checked before delivery.
- Someone asks for a critique, a quality score or an accessibility review of an ADI design.
- A design fails inspection and needs a fix loop.

## Prerequisites

- The ADI MCP server is connected (tools appear as adi tools, for example `mcp_adi_inspect_design` in Hermes). This skill uses the bare tool names.
- UI inspection needs Chrome or Chromium on the ADI host. Graphic inspection needs nothing.
- In the examples, UPPER_CASE values stand for ids returned by earlier calls.

## Core workflow

1. **Get the brief and the current state.** `get_design` with `detail: "outline"` and `include_preview: true` gives the structure, ids and an image.
2. **Inspect.** `inspect_design` works for both kinds. Read `score`, `passed`, `counts` and every issue: `code`, `severity`, `message`, `elementId`, `suggestion`, `fix`, `data`.
3. **Look.** Judge the image with the rubric in `references/review-rubric.md`: message, hierarchy, composition, typography, colour, brand fit, polish.
4. **Fix errors first, then warnings.**
   - Graphics: pass an issue's `fix` array as `operations` to `edit_graphic`, or run `inspect_design` with `auto_fix: true` to apply all available fixes.
   - UI: `elementId` is a `block_id`. Fix with `edit_ui_component` (`set_prop`, `update_block`, `update_theme`). UI issues have no automatic fix except `empty_block`.
   - Problems you saw but inspection did not report: fix with normal edits.
5. **Re-inspect and look again.** A fix can cause a new issue (a moved element can collide with another).
6. **Stop** when the stop conditions below are met, and report: score before and after, what changed, what remains and why.

## Worked examples

### Example 1: graphic review with targeted fixes

Call `inspect_design`:

```json
{ "design_id": "DESIGN_ID" }
```

An illustrative report (values and ids will differ):

```json
{
  "score": 73,
  "passed": false,
  "counts": { "error": 1, "warning": 2, "info": 0 },
  "issues": [
    { "code": "low_contrast", "severity": "error", "elementId": "el_4k2m9x0p1q", "message": "subheadline \"Tools that turn complex work...\" has a contrast ratio of 2.41:1 against its background (#1d2a5c); WCAG AA needs 4.5:1.", "fix": [ { "op": "update_element", "id": "el_4k2m9x0p1q", "props": { "fill": "#b9c3e6" } } ] },
    { "code": "misaligned", "severity": "warning", "elementId": "el_8h3n5v7c2d", "fix": [ { "op": "transform_element", "id": "el_8h3n5v7c2d", "dx": -6.5 } ] },
    { "code": "tight_margin", "severity": "warning", "elementId": "el_1a2b3c4d5e", "suggestion": "Keep text at least 54px from the artboard edge." }
  ]
}
```

Apply the two fixes that come ready, and handle the margin yourself. Call `edit_graphic` (ids copied from the report):

```json
{
  "design_id": "DESIGN_ID",
  "operations": [
    { "op": "update_element", "id": "SUBHEADLINE_ELEMENT_ID", "props": { "fill": "#B9C3E6" } },
    { "op": "transform_element", "id": "HEADLINE_ELEMENT_ID", "dx": -6.5 },
    { "op": "transform_element", "id": "BRAND_ELEMENT_ID", "dx": 30, "dy": 30 }
  ]
}
```

Then inspect again and look at the new image.

### Example 2: automatic fixing, with a way back

Call `inspect_design` with `auto_fix` (graphics only):

```json
{ "design_id": "DESIGN_ID", "auto_fix": true }
```

The result includes `auto_fix: { applied, score_before, score_after, issues_before, issues_after }` and a new preview when anything changed. Look at the image. If a fix made the design worse to the eye (for example a recoloured headline that no longer matches the palette), step back. Call `update_design`:

```json
{ "design_id": "DESIGN_ID", "action": "undo" }
```

Auto fix saves one version per round (up to three rounds), so one undo reverts one round.

### Example 3: UI accessibility review

Call `inspect_design` at explicit viewports:

```json
{ "design_id": "DESIGN_ID", "viewports": ["desktop", "tablet", "mobile"] }
```

For a `low_contrast` warning on secondary text across many blocks, fix the theme rather than each block. For a `clipped_content` or `horizontal_overflow` issue, shorten the content in the block named by `elementId`. Call `edit_ui_component`:

```json
{
  "design_id": "DESIGN_ID",
  "operations": [
    { "op": "update_theme", "theme": { "colors": { "muted": "#4A5568" } } },
    { "op": "set_prop", "block_id": "HERO_BLOCK_ID", "path": "headline", "value": "Monitor every endpoint" }
  ]
}
```

Confirm visually at the viewport that failed. Call `take_design_screenshot`:

```json
{ "design_id": "DESIGN_ID", "viewports": ["mobile"] }
```

## Reading the report

- `score` = 100 minus 15 per error, 6 per warning, 1 per info (minimum 0).
- `passed` = no errors and score of 80 or more. Three warnings pass (82), four do not (76).
- `checked` lists the checks that ran. The same UI problem at several viewports is merged into one issue whose `viewport` lists them all.
- All issue codes, thresholds and available fixes are in `references/issue-codes.md`.

## When to stop iterating

Stop and deliver when all of these hold:

1. `passed` is true and there are no `error` issues.
2. Every remaining warning is one you looked at and accept, with a reason you can state (for example a deliberate edge-aligned headline that triggers `tight_margin`).
3. The image satisfies the brief on the rubric: no dimension scored below 3 of 5.
4. The last change did not improve the score or the image.

Stop and escalate to the user when:

- Three fix rounds did not raise the score, or fixes keep trading one issue for another. The layout does not suit the content: propose a different `layout`, shorter copy, or `generate_design_variations`.
- A fix would change the brief (shortening a legally required line, changing a brand colour).

Do not chase 100. `info` issues are observations, and some warnings are valid design choices.

## Rules

- **Inspect and look, always both.** Inspection cannot see a weak idea, a wrong emphasis or an ugly crop. Your eyes cannot measure a 4.3:1 contrast ratio.
- **Fix errors before warnings.** Errors are defects a viewer will hit: clipped text, unreadable contrast, overlapping text, horizontal scrolling, a missing image.
- **Apply fixes as edits to the same design.** Regenerating discards the review history and every earlier correction.
- **Prefer the provided `fix` operations.** They are computed from the measured geometry (the exact overflow, the colour that reaches the required ratio).
- **Check the colour a contrast fix chose.** The fix reaches the ratio by changing lightness; make sure the result still belongs to the palette. If not, change the background behind the text instead (add a solid `rect` behind it).
- **For UI contrast, fix the theme.** One `update_theme` with a better `muted` or `ink` corrects every block and keeps the system consistent.
- **Re-inspect after every batch of fixes.** Fixes interact.
- **Report honestly.** State the final score, remaining issues and anything you could not verify (for example UI inspection unavailable because Chrome is missing).

## Common pitfalls

- `auto_fix` is ignored for UI designs: `inspect_design` returns the report without changing anything.
- `auto_fix` can apply fixes and still leave the issue: compare `score_before` with `score_after` and `issues_after`. When they did not improve, fix by hand (for contrast, put a solid shape behind the text or pick a colour yourself).
- `text_overlap`, `tight_margin`, `missing_asset` and `too_many_fonts` have no automatic fix. You must decide the correction.
- Text over a photo or gradient is sampled as an average background colour. A `busy_background` info issue means the measured contrast may not hold everywhere: look closely or add a scrim.
- UI contrast checks skip text over background images. Check those by eye.
- Tap target checks run only on mobile layouts and viewports up to 480 px wide.
- Heading structure checks do not run on mobile app screens.
- Stale ids: a recompose (`resize_design`, or a re-theme of an unedited single-artboard graphic) creates new element ids, and after `undo` elements added later no longer exist. Inspect again before applying fixes from an older report.

## Verification checklist

- [ ] `inspect_design` was run after the last edit, and the reported `version` matches the delivered version.
- [ ] No `error` issues remain.
- [ ] Every remaining warning has a stated reason.
- [ ] The final image was looked at, at every relevant viewport or artboard.
- [ ] The review summary lists score before and after and the changes made.

## References

- `references/issue-codes.md`: every graphic and UI issue code with severity, threshold and fix.
- `references/review-rubric.md`: the visual scoring rubric and an accessibility checklist.
