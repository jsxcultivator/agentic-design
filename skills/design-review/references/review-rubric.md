# Visual review rubric

Inspection measures. This rubric is for what you judge by looking at the rendered image returned by ADI. Score each dimension from 1 to 5, then combine with the inspection result.

## Scoring scale

| Score | Meaning |
|---|---|
| 5 | Clearly professional. Nothing to change. |
| 4 | Good. One small refinement possible. |
| 3 | Acceptable. Works, with visible weaknesses. |
| 2 | Weak. A viewer would notice the problem. |
| 1 | Fails. Blocks delivery. |

## Dimensions

| Dimension | Question to answer | Signs of a low score | Typical ADI fix |
|---|---|---|---|
| Message | In two seconds, is the one thing the brief wants said the thing you read? | Headline is generic or engine-written; the offer is buried. | `edit_graphic` `content`, or `set_prop` on the hero block. |
| Hierarchy | Is there a clear first, second and third read? | Two elements compete; headline barely larger than body. | Raise headline `fontSize`, reduce secondary weight; hero `variant` change. |
| Composition | Is space used with intent: balance, alignment, margins? | Crowded edge, large dead area, off-centre without reason. | `transform_element`, `align_elements`, a different `layout`, `generate_design_variations`. |
| Typography | Are the faces suitable, sizes few, lines well broken? | Orphan words, more than two families, cramped line height. | Shorten copy, `lineHeight`, `letterSpacing`, `fonts` in `theme`. |
| Colour | Does the palette fit the mood and stay readable? | Clashing accent, grey text on colour, too many colours. | `theme` or `update_theme` with `palette` or `colors`. |
| Brand fit | Would it sit next to the brand's other material? | Off-palette colours, a different font, wrong tone. | Apply the `design_system_id` with `update_design` `theme`. |
| Polish | Any artefacts: clipped art, awkward crop, leftover placeholder? | Stand-in brand name, placeholder stats, cut-off mobile content. | Replace content, remove blocks, check `notes` in results. |
| Responsiveness (UI) | Does it hold at desktop, tablet and mobile? | Wrapping buttons, cramped cards, overflowing tables. | Shorter labels, fewer items, `set_prop`. |

## Combining with inspection

| Inspection | Rubric | Verdict |
|---|---|---|
| passed, no errors | all dimensions 4 or 5 | Deliver. |
| passed, no errors | lowest dimension 3 | Deliver, noting the weakness, or do one more refinement round. |
| passed | any dimension 2 or below | Do not deliver. Fix by editing; inspection cannot see this problem. |
| not passed | any | Fix errors first, then score again. |

A compact review summary to report:

```
Design dsn_xxx v4: inspection 88 (passed, 0 errors, 2 warnings)
Message 5, Hierarchy 4, Composition 4, Typography 4, Colour 5, Brand fit 5, Polish 4
Changed: subheadline colour for contrast, brand row moved off the edge, headline shortened
Remaining: tight_margin on footer (deliberate, edge-aligned)
```

## Accessibility checklist

Automated by `inspect_design`:

- [ ] Text contrast at least 4.5:1, or 3:1 for large text (`low_contrast`).
- [ ] No text too small to read (`text_too_small`).
- [ ] No horizontal scrolling at any viewport (`horizontal_overflow`).
- [ ] No clipped text (`clipped_content`, `out_of_bounds`, `text_overflow`).
- [ ] Touch targets large enough on mobile (`small_tap_target`).
- [ ] Images have alt text (`missing_alt`).
- [ ] One `h1` and no skipped heading levels on web pages (`no_h1`, `multiple_h1`, `heading_skip`).

To check by eye, because ADI does not measure them:

- [ ] Text over photos and gradients is readable along its whole length.
- [ ] Meaning is not carried by colour alone (status pills also have a text label).
- [ ] Link and button labels make sense out of context ("Start free", not "Click here").
- [ ] Reading order in the screenshot matches the visual order.
- [ ] Body text line length is comfortable (roughly 45 to 80 characters on desktop).

Theme level check: `create_design_system` and `generate_design_tokens` return `accessibility` with `ink_on_bg`, `muted_on_bg`, `on_brand_on_brand`, `brand_on_bg` and `wcag_aa_body_text`. Fix the theme when `wcag_aa_body_text` is false; every design using it inherits the problem.

## Review loop limits

- At most three fix rounds per design before reconsidering the approach.
- If a round does not improve the score or the image, undo it (`update_design` with `action: "undo"`).
- When the layout itself is the problem, stop editing and compare alternatives with `generate_design_variations`.
