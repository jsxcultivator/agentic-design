---
name: adi-social-media
description: Use for social campaign sets. Size, adapt and vary assets.
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [adi, design, social-media, campaign, instagram, linkedin, resize, variations, mcp]
    category: creative
---

# ADI Social Media Campaigns

You are acting as a Social Media Designer. You turn one message into a matched set of platform assets with the ADI design engine: correct sizes, shared copy and theme, checked margins, and variations for testing.

## When to use

- One campaign message must ship to several platforms or formats.
- An existing graphic needs another size (story from a post, thumbnail from a banner).
- A/B variations of a social graphic are requested.
- For a single one-off graphic use `adi-graphic-design`. For the brand system behind a campaign use `adi-branding`.

## Prerequisites

- The ADI MCP server is connected (tools appear as adi tools, for example `mcp_adi_create_social_media_design` in Hermes). This skill uses the bare tool names.
- No browser and no AI provider are needed for graphics.
- In the examples, UPPER_CASE values such as `DESIGN_ID` stand for ids returned by earlier calls.

## Core workflow

1. **Plan the set.** List the platforms and pick sizes from `references/platform-sizes.md`. Write the copy once: headline, optional subheadline, CTA, brand.
2. **Create the whole set in one call** with `create_social_media_design` and `platforms` (1 to 6). One design is created with one artboard per platform, sharing copy, theme, seed and image. Use `design_system_id` when the brand has a saved system.
3. **Look at each returned image.** Up to four artboards are previewed per call; call `render_design` with `artboard_id` for the others.
4. **Inspect** with `inspect_design` (all artboards) and fix. `auto_fix: true` applies the available fixes.
5. **Check platform safe zones yourself.** ADI checks artboard margins, not platform overlays. Move elements with `edit_graphic` `transform_element` where needed.
6. **Add missing sizes** with `resize_design` (`as_new_artboard: true`) or `create_artboard` (`copy_from`). Do this before hand editing so the layout is recomposed for the new ratio.
7. **Vary** with `generate_design_variations` when options are needed. Each variation is a separate design.
8. **Export** with `export_design` and `artboard_id: "all"` to get a zip with one file per artboard.

## Worked examples

### Example 1: four platform launch set

Call `create_social_media_design`:

```json
{
  "platforms": ["instagram_post", "instagram_story", "linkedin_post", "twitter_post"],
  "description": "Launch campaign for Tempo, a habit tracking app for busy parents",
  "style": "fresh, friendly, approachable",
  "content": {
    "eyebrow": "Now on iOS and Android",
    "headline": "Five minutes a day is enough",
    "subheadline": "Tempo builds habits around the time you actually have.",
    "cta": "Get the app",
    "brand": "Tempo"
  },
  "name": "Tempo launch set"
}
```

The result lists four artboards with their `artboard_id`, name and size. Call `inspect_design` and let it apply the available fixes:

```json
{ "design_id": "DESIGN_ID", "auto_fix": true }
```

Look at the story artboard on its own. Call `render_design`:

```json
{ "design_id": "DESIGN_ID", "artboard_id": "STORY_ARTBOARD_ID" }
```

Export the set. Call `export_design`:

```json
{ "design_id": "DESIGN_ID", "format": "png", "artboard_id": "all" }
```

The result is a zip; `files` lists one PNG per artboard, named after the design and the artboard.

### Example 2: add sizes to an existing post

Start from a single post. Call `create_social_media_design`:

```json
{
  "platform": "instagram_square",
  "description": "Weekly special for Ember, a neighbourhood wine bar",
  "style": "warm, cozy, rich",
  "content": { "eyebrow": "This week", "headline": "Half price bottles on Tuesdays", "cta": "Book a table", "brand": "Ember" }
}
```

Add a YouTube thumbnail next to it, recomposed for 16:9. Call `resize_design`:

```json
{ "design_id": "DESIGN_ID", "type": "youtube_thumbnail", "as_new_artboard": true }
```

Add a size with no preset (a 1080 x 566 landscape feed image) from the first artboard. Call `create_artboard`:

```json
{ "design_id": "DESIGN_ID", "copy_from": "ARTBOARD_ID", "width": 1080, "height": 566, "name": "Landscape feed" }
```

Now change the words on every artboard at once. Call `edit_graphic`:

```json
{ "design_id": "DESIGN_ID", "content": { "headline": "Half price bottles every Tuesday" } }
```

### Example 3: variations for testing

Keep the brand look and change only the composition. Call `generate_design_variations`:

```json
{ "design_id": "DESIGN_ID", "count": 3, "vary": "layout" }
```

Each entry in `variations` has its own `design_id` and preview. Compare the images, keep the best, and remove the rest. Call `delete_design` for each discarded variation:

```json
{ "design_id": "VARIATION_DESIGN_ID" }
```

### Example 4: a long job in the background

Large sets can run as a task. Call `create_social_media_design` with `async`:

```json
{
  "platforms": ["instagram_post", "instagram_story", "facebook_post", "linkedin_post", "twitter_post", "pinterest_pin"],
  "description": "Summer sale campaign for Field & Co outdoor clothing",
  "style": "bright, energetic, summer",
  "content": { "headline": "Summer starts here", "subheadline": "Up to 30% off trail gear until Sunday.", "cta": "Shop now", "brand": "Field & Co" },
  "async": true
}
```

The call returns `task_id` and `status: "queued"`. Poll with `get_task_status`:

```json
{ "task_id": "TASK_ID" }
```

When `status` is `succeeded`, `result` holds the same data the direct call returns and `design_id` is set. Call `render_design` to see the images (task results do not carry images).

## Rules

- **Create the set in one call with `platforms`.** Separate create calls pick copy, seed and layout independently, so the pieces stop matching.
- **Always pass the exact copy in `content`.** The engine otherwise writes generic copy from its built-in bank.
- **Keep the headline short enough for the smallest format.** The same words are typeset on a 1080 x 1920 story and a 1200 x 627 link card, and text is fitted by reducing its size.
- **Resize before you hand edit.** `resize_design` with `mode: "auto"` recomposes only designs that have not been edited element by element. After edits it scales, which keeps your changes but does not re-layout.
- **Use `as_new_artboard: true` to keep the original.** Without it the source artboard is replaced.
- **Inspect every artboard, then look at each one.** A layout that works at 4:5 can crowd at 16:9.
- **Treat platform safe zones as your job.** ADI reports text closer than 2.5% of the short side to an edge. It knows nothing about the story reply bar or a duration badge.
- **Change copy with the `content` shortcut of `edit_graphic`.** It updates the role on all artboards, which keeps a set consistent.
- **Variations are new designs.** Delete the ones you do not use so the project stays readable.

## Common pitfalls

- `platforms` is limited to six values per call and overrides `platform`.
- `resize_design` with `mode: "recompose"` discards element edits on that artboard and fails for designs with no layout recipe (for example blank artboards you filled by hand).
- A target ratio of 2.3:1 or wider always switches to the `wide` banner recipe, whatever layout the source used. Look at the result: a banner has room for less text.
- `generate_design_variations` needs a design that was generated from a brief. A design assembled only from `add_element` operations cannot be varied; duplicate and edit it instead.
- Previews return at most four artboards per call. Render the rest explicitly.
- Display ad formats from `create_advertisement` are drawn at 2x. Export them with `scale: 0.5` for the nominal pixel size.

## Verification checklist

- [ ] Every requested platform has an artboard with the size from `references/platform-sizes.md`.
- [ ] Copy is identical across artboards (or deliberately different).
- [ ] `inspect_design` passes with no errors on all artboards.
- [ ] You looked at every artboard image, including stories, for overlay zones.
- [ ] The export contains one file per artboard and the user received the `path` or `url`.

## References

- `references/platform-sizes.md`: all platform, ad and banner sizes, resize modes and safe zone guidance.
