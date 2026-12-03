# Graphic types, sizes and layout recipes

Values come from `GRAPHIC_TYPES` and `RECIPES` in `packages/graphics-engine/src/compose.ts` and the size tables in `packages/design-engine/src/tools-graphic.ts`. At runtime, `get_design_capabilities` with `{"section":"graphics"}` returns the same data.

## Type presets (`type` on create_graphic, resize_design, create_artboard)

| type | Size (px) | Ratio | Label |
|---|---|---|---|
| `instagram_post` | 1080 x 1350 | 4:5 | Instagram post (4:5) |
| `instagram_square` | 1080 x 1080 | 1:1 | Instagram square |
| `instagram_story` | 1080 x 1920 | 9:16 | Instagram / TikTok story (9:16) |
| `facebook_post` | 1200 x 630 | 40:21 | Facebook post |
| `twitter_post` | 1600 x 900 | 16:9 | X / Twitter post (16:9) |
| `linkedin_post` | 1200 x 627 | 1.91:1 | LinkedIn post |
| `youtube_thumbnail` | 1280 x 720 | 16:9 | YouTube thumbnail |
| `pinterest_pin` | 1000 x 1500 | 2:3 | Pinterest pin (2:3) |
| `og_image` | 1200 x 630 | 40:21 | Open Graph / link preview |
| `advertisement` | 1200 x 628 | 1.91:1 | Display / social ad |
| `poster` | 1800 x 2400 | 3:4 | Poster (18x24) |
| `banner` | 1500 x 500 | 3:1 | Web / profile banner |
| `leaderboard` | 1456 x 180 | 364:45 | Leaderboard ad (728x90 @2x) |
| `presentation_slide` | 1920 x 1080 | 16:9 | Presentation slide (16:9) |
| `illustration` | 1600 x 1200 | 4:3 | Illustration |
| `logo` | 1200 x 1200 | 1:1 | Logo |
| `custom` | 1200 x 1200 | 1:1 | Custom size |

`logo` is listed for sizing only: create logos with `create_logo`. An unknown `type` is treated as `custom` and a note is returned. Any size from 16 to 10000 px per side can be passed as `dimensions`.

## create_advertisement formats (`format` / `formats`)

| format | Size (px) | Artboard name |
|---|---|---|
| `social_feed` | 1200 x 628 | Social feed ad |
| `square` | 1080 x 1080 | Square ad |
| `story` | 1080 x 1920 | Story ad |
| `leaderboard` | 1456 x 180 | Leaderboard 728x90 @2x |
| `medium_rectangle` | 600 x 500 | Medium rectangle 300x250 @2x |
| `skyscraper` | 320 x 1200 | Skyscraper 160x600 @2x |
| `billboard` | 1940 x 500 | Billboard 970x250 @2x |

## create_poster sizes (`size`)

| size | Size (px) |
|---|---|
| `18x24` | 1800 x 2400 |
| `24x36` | 2400 x 3600 |
| `a4` | 1754 x 2480 |
| `a3` | 2480 x 3508 |
| `square` | 2000 x 2000 |
| `landscape` | 2400 x 1800 |

## create_banner usages (`usage`)

| usage | Size (px) |
|---|---|
| `web_hero` | 1600 x 600 |
| `twitter_header` | 1500 x 500 |
| `linkedin_cover` | 1584 x 396 |
| `youtube_channel` | 2048 x 1152 |
| `email_header` | 1200 x 400 |
| `leaderboard` | 1456 x 180 |

## Layout recipes (`layout`)

| layout | What it produces | Colour schemes it can use |
|---|---|---|
| `bold-type` | Oversized headline anchored bottom-left with brand row and CTA. | base, inverse, brand |
| `editorial` | Centred, framed, quiet typographic layout. | base, inverse |
| `split` | Visual panel (image or procedural art) beside a text panel. | base, inverse |
| `photo` | Full-bleed image or art with scrim and overlaid text. | inverse |
| `geometric` | Large cropped primitives with left-aligned type. | brand, base |
| `glow` | Dark, centred layout with blurred colour fields and grain. | inverse |
| `stat` | One giant number or offer with supporting headline. | base, inverse, brand |
| `wide` | Horizontal banner: text, CTA and an art end-cap. | base, inverse, brand |
| `slide` | Presentation slide: title, bullets and a visual or stat panel. | base, inverse |

Schemes: `base` uses the theme background and ink, `inverse` uses a dark panel (the surface colour on dark themes), `brand` floods the artboard with the brand colour.

### How the engine picks a recipe when `layout` is omitted

1. An aspect ratio of 2.3:1 or wider always uses `wide`.
2. `presentation_slide` always uses `slide`.
3. Otherwise the order depends on the theme's `decoration` value: minimal and grain start with editorial, geometric with geometric, organic with glow, grid with bold-type.
4. An image (`image_asset_id` or a generated image) puts `photo` then `split` first.
5. `content.stat` (or `offer` on create_advertisement) puts `stat` first.
6. Posters prefer `bold-type` then `editorial` and skip `split` unless there is an image. YouTube thumbnails prefer `split` then `bold-type`.
7. `generate_design_variations` walks down this order, then through the colour schemes of each recipe.

An unknown `layout` value is rejected with the list of valid names.

## Native illustration styles (`art_style` on create_illustration)

`bauhaus`, `mesh`, `landscape`, `orbits`, `waves`, `blobs`, `rays`, `stack`

When `art_style` is omitted the style is chosen from words in the description: landscape (landscape, mountain, nature, sunset, sunrise, hill, travel, outdoor, horizon, desert), waves (wave, ocean, sea, flow, water, fluid), orbits (space, orbit, planet, network, system, data, tech, atom, science), bauhaus (geometric, bauhaus, mosaic, tile, pattern, shapes, modernist), mesh (gradient, mesh, aurora, glow, dream, soft), blobs (organic, blob, playful, abstract), rays (burst, ray, retro, sun, sale, energy), stack (card, layer, stack, product, ui, app). With no match it follows the theme decoration.

## Logo concepts (`concept` on create_logo)

`monogram`, `overlap`, `bars`, `arcs`, `pinwheel`, `prism`, `orbit`, `wordmark`

Every logo design has four artboards: Primary lockup (1600 x 900), Reversed lockup (1600 x 900, on the brand colour), Stacked lockup (1200 x 1200) and App icon / mark (1024 x 1024).

## Content fields (`content`)

| Field | Limit | Element role |
|---|---|---|
| `headline` | 200 chars | headline |
| `subheadline` | 400 chars | subheadline |
| `body` | 1200 chars | body |
| `eyebrow` | 80 chars | eyebrow (small label above the headline) |
| `cta` | 40 chars | cta (button label) |
| `brand` | 60 chars | brand |
| `footer` | 120 chars | footer |
| `stat` | 24 chars | stat (big number or offer) |
| `bullets` | 8 items, 200 chars each | bullet list (slides) |
| `date` | 60 chars | date line |
| `url` | 120 chars | url line |

Which fields a recipe actually draws depends on the recipe. Check the returned image and `get_design` with `detail: "outline"` to see which roles exist.

What the engine fills in when fields are missing and no LLM provider is configured:

- No `headline`: one is picked from a built-in copy bank matched to keywords in the description (tech, finance, food, fashion, fitness, sale, event, travel, health, education) or from a generic set. Text in the description such as `headline: "Your words"` is used literally.
- `headline` given but no `subheadline` or `body`: nothing is added, the design stays minimal.
- `cta` and `eyebrow` are only invented when no headline was given. No CTA is invented for logo, illustration, presentation_slide or poster.
- `brand` is extracted from phrases like "for Acme Labs" or "called \"Nimbus\"" when not given.

With an LLM provider configured, a missing headline is written by the model instead (headline, subheadline, cta, eyebrow, brand).
