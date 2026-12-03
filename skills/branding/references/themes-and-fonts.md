# Built-in themes, type pairings and fonts

Values come from `SEEDS` and `TYPE_PAIRINGS` in `packages/design-system/src/themes.ts` and `FONT_FAMILIES` in `packages/graphics-engine/src/fonts.ts`. At runtime use `search_assets` with `{"kind":"theme"}` or `{"kind":"font"}`, or `get_design_capabilities`.

## Themes (`theme`)

| theme | Scheme | Background | Ink | Brand | Accent | Display / body font | Radius | Density | Decoration |
|---|---|---|---|---|---|---|---|---|---|
| `ink-electric` | dark | #0A0F1F | #F2F5FF | #4D7CFF | #FFB347 | Space Grotesk / Inter | 14 | comfortable | grid |
| `porcelain` | light | #F4F6F8 | #14181F | #1F3A5F | #B8862B | Instrument Serif / Inter | 6 | spacious | minimal |
| `obsidian-gold` | dark | #0E0D0C | #F3EEE4 | #C9A45C | #8FA58A | Playfair Display / DM Sans | 2 | spacious | minimal |
| `citrus-pop` | light | #FFFBF0 | #1B1B1F | #FF4F2E | #2B59FF | Bricolage Grotesque / DM Sans | 22 | comfortable | geometric |
| `forest-calm` | light | #F1F4EC | #1E2A22 | #2F5D46 | #C9822B | Fraunces / Manrope | 18 | spacious | organic |
| `violet-haze` | dark | #120B24 | #F5F0FF | #9B6BFF | #FF7AC6 | Syne / Inter | 20 | comfortable | organic |
| `swiss-red` | light | #F2F2F0 | #111111 | #E4002B | #111111 | Archivo / Inter | 0 | compact | grid |
| `ocean-fintech` | light | #F5F8FB | #0B1B2B | #0A6E78 | #F0673F | Sora / Inter | 12 | comfortable | minimal |
| `mono-noir` | light | #FFFFFF | #0A0A0A | #0A0A0A | #FF3D00 | Unbounded / Inter | 0 | comfortable | minimal |
| `ember-wine` | dark | #2A1215 | #FFEFE6 | #FF8552 | #FFD166 | DM Serif Display / DM Sans | 10 | comfortable | organic |
| `mint-clinic` | light | #F3FBF8 | #0F2A26 | #0C8F70 | #5B5BD6 | Manrope / Manrope | 16 | comfortable | organic |
| `retro-print` | light | #EDE3CF | #2A2118 | #C5411F | #2F6F73 | Bebas Neue / Source Serif 4 | 4 | comfortable | grain |
| `graphite-lime` | dark | #101214 | #ECEFF1 | #B6F23C | #57C7FF | JetBrains Mono / Inter | 8 | compact | grid |
| `blush-studio` | light | #FBF1F0 | #2B1B1F | #B4436C | #C98A5E | Fraunces / DM Sans | 28 | spacious | organic |
| `cobalt-paper` | light | #FFFFFF | #0C1230 | #2440E6 | #FFC531 | Bricolage Grotesque / Inter | 12 | comfortable | geometric |
| `stadium` | dark | #0B0B0C | #FFFFFF | #FFE600 | #FF3B30 | Anton / Archivo | 0 | compact | geometric |

### Keywords that select each theme

The `style` string is split into words. Each theme keyword found in `style` scores 3, each found in `description` scores 1, and the theme name itself in `style` scores 20. The word `dark` or `night` in `style` penalises light themes; `light`, `bright` or `white` penalises dark themes. The best scoring theme wins. If nothing matches, a theme is picked deterministically from the seed.

| theme | Keywords |
|---|---|
| `ink-electric` | tech, technology, modern, bold, startup, ai, futuristic, dark, software, data, cloud, innovation, digital |
| `porcelain` | minimal, editorial, sophisticated, premium, elegant, clean, refined, analytics, calm, quiet, light, magazine, saas |
| `obsidian-gold` | luxury, luxurious, gold, exclusive, fashion, jewelry, private, high-end, elegant, premium, dark, boutique, hotel, jets, aviation |
| `citrus-pop` | playful, fun, vibrant, energetic, youth, food, colorful, friendly, kids, party, summer, bright, pop |
| `forest-calm` | organic, natural, nature, wellness, health, calm, eco, sustainable, green, plant, yoga, farm, outdoor, earthy |
| `violet-haze` | creative, gradient, music, nightlife, event, web3, crypto, gaming, festival, neon, dark, vibrant, party, dj, social |
| `swiss-red` | swiss, brutalist, poster, typographic, grid, stark, architecture, bold, modernist, exhibition, conference, international |
| `ocean-fintech` | finance, fintech, bank, banking, trust, corporate, professional, business, insurance, payments, money, secure, enterprise, b2b |
| `mono-noir` | monochrome, black, white, contrast, fashion, stark, streetwear, gallery, portfolio, studio, minimal |
| `ember-wine` | warm, restaurant, food, coffee, cozy, autumn, wine, bakery, dinner, cafe, rich, dark |
| `mint-clinic` | fresh, medical, healthcare, clinic, friendly, app, light, approachable, clean, fitness, habit, mint |
| `retro-print` | retro, vintage, print, classic, nostalgic, 70s, 80s, heritage, craft, brewery, barber |
| `graphite-lime` | developer, code, terminal, hacker, engineering, cyber, security, devtools, api, infrastructure, open-source, dark |
| `blush-studio` | beauty, soft, feminine, skincare, wedding, pastel, gentle, cosmetics, spa, romantic, floral |
| `cobalt-paper` | confident, modern, saas, product, launch, marketing, bold, blue, clear, light, productivity, b2b, startup |
| `stadium` | sport, sports, fitness, energy, gym, athletic, powerful, impact, racing, esports, bold, dark, loud, sale |

Other style words with a direct effect: `dark` / `light` flip the scheme of the chosen theme, `rounded` or `soft` raise the radius to at least 18, `sharp` or `angular` lower it to at most 2.

## Type pairings

| Pairing | Display | Body | Display weight | Mood |
|---|---|---|---|---|
| editorial-serif | Instrument Serif | Inter | 400 | editorial, refined, calm |
| modern-grotesk | Space Grotesk | Inter | 700 | tech, modern, precise |
| high-fashion | Playfair Display | DM Sans | 500 | luxury, fashion, classic |
| friendly-geometric | Sora | Inter | 600 | friendly, fintech, clean |
| expressive-grotesk | Bricolage Grotesque | DM Sans | 800 | playful, confident, bold |
| soft-serif | Fraunces | Manrope | 500 | organic, warm, human |
| impact-condensed | Anton | Archivo | 400 | sport, loud, poster |
| poster-caps | Bebas Neue | Source Serif 4 | 400 | retro, print, poster |
| art-direction | Syne | Inter | 700 | creative, art, event |
| wide-display | Unbounded | Inter | 700 | fashion, stark, statement |
| engineer | JetBrains Mono | Inter | 700 | developer, technical, data |
| swiss | Archivo | Inter | 800 | swiss, grid, neutral |
| bookish | DM Serif Display | DM Sans | 400 | warm, literary, food |
| all-manrope | Manrope | Manrope | 800 | app, product, neutral |

Pairings are guidance plus one behaviour: when `fonts.display` is set to a family that leads a pairing, that pairing's display weight is applied.

## Bundled fonts (`fonts.display`, `fonts.body`, element `fontFamily`)

| Family | Category | Weights | Italic | Note |
|---|---|---|---|---|
| Inter | sans | 100, 200, 300, 400, 500, 600, 700, 800, 900 | no | Neutral UI workhorse; excellent at small sizes. |
| DM Sans | sans | 100, 200, 300, 400, 500, 600, 700, 800, 900 | no | Low-contrast geometric sans; friendly body text. |
| Manrope | sans | 200, 300, 400, 500, 600, 700, 800 | no | Modern semi-rounded sans for product UI. |
| Sora | sans | 100, 200, 300, 400, 500, 600, 700, 800 | no | Wide geometric sans with a technical feel. |
| Space Grotesk | sans | 300, 400, 500, 600, 700 | no | Quirky grotesk; strong for tech headlines. |
| Archivo | sans | 100, 200, 300, 400, 500, 600, 700, 800, 900 | no | Sturdy grotesque, great heavy weights for posters. |
| Bricolage Grotesque | display | 200, 300, 400, 500, 600, 700, 800 | no | Expressive grotesque with character. |
| Syne | display | 400, 500, 600, 700, 800 | no | Art-direction display face; wide bold weights. |
| Unbounded | display | 200, 300, 400, 500, 600, 700, 800, 900 | no | Very wide rounded display; statement headlines. |
| Anton | display | 400 | no | Condensed impact face; all-caps headlines. |
| Bebas Neue | display | 400 | no | All-caps condensed poster face. |
| Instrument Serif | serif | 400 | yes | Elegant condensed display serif. |
| Playfair Display | serif | 400, 500, 600, 700, 800, 900 | yes | High-contrast transitional serif; luxury. |
| DM Serif Display | serif | 400 | yes | Warm high-contrast display serif. |
| Fraunces | serif | 100, 200, 300, 400, 500, 600, 700, 800, 900 | yes | Soft old-style serif with personality. |
| Source Serif 4 | serif | 200, 300, 400, 500, 600, 700, 800, 900 | yes | Readable text serif. |
| JetBrains Mono | mono | 100, 200, 300, 400, 500, 600, 700, 800 | no | Developer monospace. |
| IBM Plex Mono | mono | 100, 200, 300, 400, 500, 600, 700 | no | Engineered monospace with warmth. |

Rules:

- Only these families exist. In graphics an unknown family name silently falls back to Inter.
- A missing weight resolves to the nearest available weight.
- Glyph coverage is the latin and latin-ext subsets. Other scripts are not supported.
- The mono font of every built-in theme is JetBrains Mono.

## Logo concepts

`monogram`, `overlap`, `bars`, `arcs`, `pinwheel`, `prism`, `orbit`, `wordmark`

## Palette schemes (generate_color_palette `scheme`)

| scheme | Accent | Support |
|---|---|---|
| `complementary` (default) | hue + 180 | hue + 30, slightly less chroma |
| `analogous` | hue + 28 | hue - 28 |
| `triadic` | hue + 120 | hue + 240 |
| `split` | hue + 150 | hue + 210 |
| `mono` | lighter, less chroma | darker |

The result has `palette` (`brand`, `accent`, `support`, `neutralLight`, `neutralDark`), `scales.brand` and `scales.accent` (steps 50 to 950) and `contrast` figures (`brand_on_light`, `brand_on_dark`, `white_on_brand`, `dark_on_accent`).
