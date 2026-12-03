# Platform sizes for social and ad work

Values come from `GRAPHIC_TYPES` (`packages/graphics-engine/src/compose.ts`) and `AD_FORMATS` / `BANNER_USES` (`packages/design-engine/src/tools-graphic.ts`).

## create_social_media_design platforms (`platform` / `platforms`)

| platform | Size (px) | Ratio | Label |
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

`platforms` accepts 1 to 6 of these values and overrides `platform`. Each becomes one artboard in the same design, sharing copy, theme, seed and image.

## Other presets usable with resize_design and create_artboard (`type`)

| type | Size (px) | Label |
|---|---|---|
| `advertisement` | 1200 x 628 | Display / social ad |
| `poster` | 1800 x 2400 | Poster (18x24) |
| `banner` | 1500 x 500 | Web / profile banner |
| `leaderboard` | 1456 x 180 | Leaderboard ad (728x90 @2x) |
| `presentation_slide` | 1920 x 1080 | Presentation slide (16:9) |
| `illustration` | 1600 x 1200 | Illustration |
| `logo` | 1200 x 1200 | Logo |
| `custom` | 1200 x 1200 | Custom size |

## Ad formats (create_advertisement `format` / `formats`, max 6)

| format | Size (px) | Notes |
|---|---|---|
| `social_feed` | 1200 x 628 | Social feed ad |
| `square` | 1080 x 1080 | Square ad |
| `story` | 1080 x 1920 | Story ad |
| `leaderboard` | 1456 x 180 | Leaderboard 728x90 @2x |
| `medium_rectangle` | 600 x 500 | Medium rectangle 300x250 @2x |
| `skyscraper` | 320 x 1200 | Skyscraper 160x600 @2x |
| `billboard` | 1940 x 500 | Billboard 970x250 @2x |

Display formats are created at twice the nominal ad size (728x90 is drawn at 1456x180). Export with `scale: 0.5` to get the nominal pixel size.

## Profile and header banners (create_banner `usage`)

| usage | Size (px) |
|---|---|
| `web_hero` | 1600 x 600 |
| `twitter_header` | 1500 x 500 |
| `linkedin_cover` | 1584 x 396 |
| `youtube_channel` | 2048 x 1152 |
| `email_header` | 1200 x 400 |
| `leaderboard` | 1456 x 180 |

## Sizes that have no preset

Pass explicit sizes: `create_graphic` with `{"type":"custom","dimensions":{"width":1080,"height":566}}`, or `resize_design` with `width` and `height`. Limits: 16 to 10000 px per side; a render above 40 megapixels is refused.

## How resize_design behaves

| mode | Behaviour |
|---|---|
| `auto` (default) | Recomposes the layout for the new aspect ratio if the design came from a layout recipe and has not been edited element by element; otherwise scales proportionally. |
| `recompose` | Always re-runs the layout recipe with the stored copy, theme, seed and image. Fails if the design has no recipe. Element edits made earlier are lost on that artboard. |
| `scale` | Scales content proportionally and centres it; full-bleed layers stretch to the new frame. |
| `crop` | Changes the frame only; elements keep their positions. |

A target ratio of 2.3:1 or wider is recomposed with the `wide` recipe. The result reports `resized.method` (`recomposed`, `scaled` or `cropped`).

## Safe zones

ADI does not model platform interface overlays (profile bars, captions, reply fields, crop previews). The built-in margin logic is limited to:

- Layout recipes place text inside an inner margin derived from the canvas size.
- `inspect_design` reports `tight_margin` when text ink is closer to an edge than 2.5% of the shorter side, and recommends at least 5%.
- `out_of_bounds` is an error when text extends past the artboard.

Platform overlays are your responsibility. The values below are rules of thumb, not data from ADI. Check them against each platform's current specification before publishing.

| Format | Keep clear | Why |
|---|---|---|
| instagram_story (1080 x 1920) | roughly the top 250 px and the bottom 340 px | account header at the top, reply bar and stickers at the bottom |
| instagram_post (1080 x 1350) | keep the message inside the central 1080 x 1080 | profile grids crop portrait posts toward the centre |
| youtube_thumbnail (1280 x 720) | bottom right corner | the duration badge covers it |
| twitter_header and linkedin_cover banners | bottom left area | the profile picture overlaps the banner |
| pinterest_pin (1000 x 1500) | bottom edge | title and action overlays |

To move content out of an overlay zone, use `edit_graphic` with `transform_element` (`dy`) on the affected elements, then inspect again.
