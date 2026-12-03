# Exports

`export_design` turns a design into files. The export is stored as an asset and the result tells you where it is.

Source: `packages/export-engine/src/index.ts`, `packages/ui-engine/src/codegen.ts`, the `export_design` tool in `packages/design-engine/src/tools-general.ts`.

## Calling export_design

| Parameter | Applies to | Meaning |
|---|---|---|
| `design_id` | all | The design to export (current version). |
| `format` | all | See the tables below. `jpg` is accepted as `jpeg`. Case does not matter. |
| `artboard_id` | graphics | An artboard id, an artboard name (case-insensitive), or `"all"`. Default: the first artboard. |
| `screen_id` | UI | A screen id or name. Default: the first screen (`html` without `screen_id` exports every screen). |
| `scale` | graphic raster formats | Multiplier from 0.1 to 4. `2` gives retina output, `0.5` halves the size. Default 1. |
| `quality` | graphic `jpeg` and `webp` | 1 to 100. Default 90. |
| `text` | graphic `svg` | `outlines` (default) or `live`. |
| `viewport` | UI `png`, `jpeg`, `pdf`, `figma` | `desktop`, `laptop`, `tablet`, `mobile`, or `{ "width", "height", "name"?, "deviceScaleFactor"? }`. Default: `desktop` for web and dashboard screens, `mobile` for mobile screens. |
| `full_page` | UI `png`, `jpeg` | Capture the whole page height. Default: true for web and dashboard screens, false for mobile screens. |
| `inline` | text formats and `react` | Also return the content in the response (see below). |
| `async` | all | Run as a background task. |

Result:

```json
{
  "design_id": "dsn_k3j2h1g0f9",
  "version": 3,
  "format": "png",
  "filename": "northwind-instagram-post-4-5.png",
  "asset_id": "ast_4b189b191ff38b4b",
  "name": "northwind-instagram-post-4-5",
  "kind": "export",
  "mime": "image/png",
  "size_bytes": 184223,
  "width": 2160,
  "height": 2700,
  "path": "/home/you/.adi/storage/p/prj_default/exports/dsn_k3j2h1g0f9/ast_4b189b191ff38b4b-northwind-instagram-post-4-5.png",
  "url": "https://design.example.com/v1/files/p/prj_default/exports/...png?exp=...&sig=...",
  "note": "..."
}
```

- `path` is present with local storage (always in local MCP mode). `url` is present when the server has a public URL (the API always has one; default `http://localhost:8787`). URLs are signed and valid for 7 days. Add `&download=1` to force a download.
- `files` lists the entries when the export is a zip.
- Raster exports also return the image to the agent as a JPEG, downscaled to fit 1024 x 4000 px.

`inline: true` adds:

- `source_files` for `format: "react"`: an object mapping every file path of the project to its text.
- `content` for single text files (`svg`, `html`, `tailwind`, `json`) up to 600,000 bytes. Zip results have no inline content.

## Graphic formats

| format | File | Contents | Options |
|---|---|---|---|
| `png` | `.png` | Raster of the artboard at `scale`. | `scale`, `artboard_id` |
| `jpeg` | `.jpg` | Raster on a white background (JPEG has no transparency), mozjpeg encoded. | `scale`, `quality`, `artboard_id` |
| `webp` | `.webp` | Raster in WebP. | `scale`, `quality`, `artboard_id` |
| `svg` | `.svg` | Vector. With `text: "outlines"` every glyph is a path, so the file renders identically everywhere and needs no fonts. With `text: "live"` text stays as editable `<text>` elements and the fonts are embedded as `@font-face` data URLs. | `text`, `artboard_id`, `inline` |
| `pdf` | `.pdf` | One page sized to the artboard. Vector when Chrome is available. Without Chrome, a PDF containing a raster image (up to 2x) is produced instead and the `note` says so. | `artboard_id` |
| `json` | `.adi.json` | The complete editable ADI document. | `inline` |
| `figma` | `-figma.zip` | Import bundle, see "Figma interoperability". | none |

Notes:

- `artboard_id: "all"` on a design with several artboards: raster and SVG formats return a zip (`<name>-png.zip`, `<name>-svg.zip`) with one file per artboard (`<name>-<artboard name>.<ext>`); `pdf` returns one PDF with one page per artboard. On a single-artboard design it behaves like a normal export.
- Text in `png`, `jpeg`, `webp`, `pdf` and outlined `svg` is outlines. It cannot be selected or searched in a PDF viewer.
- A render above 40 megapixels (width x height after `scale`) is refused with `payload_too_large`.
- Images referenced by asset id are embedded. Images larger than 2400 px on the long side are downscaled to 2400 px for rendering.
- The `json` document can be sent back with `update_design` (`document` parameter) to replace a design of the same kind. There is no separate import tool, even though the export note mentions one.

## UI formats

| format | File | Contents | Options |
|---|---|---|---|
| `react` | `-react.zip` | A runnable Vite, React 19 and Tailwind CSS v4 project with every screen. | `inline` |
| `html` | `.html`, or `-html.zip` for several screens | One self-contained HTML file per screen with the compiled Tailwind CSS inlined. No JavaScript. Fonts are loaded from Google Fonts. | `screen_id`, `inline` |
| `tailwind` | `-theme.css` | `@import "tailwindcss";` followed by the theme's `@theme` block and the `display` utility. | `inline` |
| `tokens` | `-tokens.zip` | `tokens.json` (W3C DTCG), `tokens.css` (custom properties), `tailwind-theme.css`, `tokens.raw.json`. | none |
| `json` | `.adi.json` | The complete editable ADI document. | `inline` |
| `png` | `.png` | Browser screenshot of one screen. | `screen_id`, `viewport`, `full_page` |
| `jpeg` | `.jpg` | Browser screenshot of one screen. | `screen_id`, `viewport`, `full_page` |
| `pdf` | `.pdf` | Vector PDF of one screen as a single page sized to the full page height (up to 14000 px). Text is real text here (selectable). | `screen_id`, `viewport` |
| `figma` | `-figma.zip` | Import bundle, see "Figma interoperability". | `viewport` |

`png`, `jpeg`, `pdf` and `figma` need Chrome on the server. `react`, `html`, `tailwind`, `tokens` and `json` do not.

For several viewports in one call use `take_design_screenshot` instead of exporting repeatedly.

## The exported React project

```
index.html                    root element and the Google Fonts link for the theme fonts
package.json                  scripts: dev (vite), build (tsc --noEmit && vite build), preview
vite.config.ts                @vitejs/plugin-react and @tailwindcss/vite
tsconfig.json
README.md
src/
  main.tsx                    mounts <App />
  App.tsx                     the single screen, or a simple screen switcher for several
  index.css                   @import "tailwindcss"; the @theme tokens; body defaults
  components/
    primitives.tsx            Icon, Button, Container, SectionHeading, Visual, Sparkline, Avatar, AppPreview
    icons.ts                  bundled icon subset
    web.tsx                   web sections (only if used)
    dashboard.tsx             dashboard shell and cards (only if used)
    mobile.tsx                mobile screen shell and blocks (only if used)
    custom.tsx                renderer for custom trees (only if used)
  screens/
    <Component>.tsx           one per screen; composes the blocks in order
  content/
    <component-slug>.ts       one per screen; all copy and data as typed constants
```

How it is built (`exportReactProject`):

- **Components** are the same files as `packages/ui-engine/src/components/*`. They are read from disk and copied unchanged. Only the files the design uses are included, plus `primitives.tsx` and `icons.ts`.
- **Screens.** Each screen becomes a component named after the screen in PascalCase with the suffix `Page` (web), `Dashboard` or `Screen` (mobile), for example `LandingPagePage`, `AnalyticsOverviewDashboard`, `HomeScreen`. It imports the block components and spreads content into them: `<Hero {...content.hero} />`. Dashboard blocks are wrapped in `<Cell span={n}>` inside `<DashboardShell>`; mobile blocks sit inside `<MobileScreen>`.
- **Content.** Block props are written to `src/content/<slug>.ts` as constants typed with the component's props type (`export const hero: HeroProps = {...}`). The export name is the camelCase component name; repeated blocks get a number suffix (`list`, `list2`). The dashboard shell is `shell`, the mobile tab bar is `tabs`.
- **Theme.** `src/index.css` contains the Tailwind v4 `@theme static` block generated from the design's theme. Changing a variable there re-skins every component.
- **Dependencies.** `react` and `react-dom` 19; dev dependencies `vite` 6, `@vitejs/plugin-react`, `tailwindcss` 4, `@tailwindcss/vite`, `typescript`, React types. No icon, chart or UI library.

Run it:

```bash
npm install
npm run dev
```

What it is not: an application. There is no router, state, data fetching or form handling. Multi-screen exports get a `select` element to switch screens, meant to be replaced. Fonts come from Google Fonts at runtime. ADI generates the project but does not build it; run `npm run build` in your environment to typecheck and bundle.

More detail and file samples: [../skills/frontend-engineering/references/react-export.md](../skills/frontend-engineering/references/react-export.md).

## Figma interoperability

There is no direct Figma file creation. Figma has no public API for writing files, and ADI does not ship a Figma plugin. The `figma` format produces an import bundle that uses import paths Figma supports.

Graphic bundle (`<name>-figma.zip`):

| Entry | Purpose |
|---|---|
| `frames/<artboard>.svg` | One SVG per artboard with live text and readable layer ids. Drag it onto the Figma canvas: it becomes a frame with named vector layers and editable text. |
| `tokens.json` | W3C DTCG tokens for the Tokens Studio for Figma plugin. |
| `document.adi.json` | The ADI document, for round-tripping back into ADI. |
| `README.md` | Import instructions. |

UI bundle (`<name>-figma.zip`):

| Entry | Purpose |
|---|---|
| `frames/<screen>.png` | A pixel-accurate screenshot of each screen, as a reference frame. |
| `html/<screen>.html` | Self-contained HTML of each screen, to be captured with the html.to.design plugin, which converts live HTML into Figma layers. |
| `tokens.json` | W3C DTCG tokens for Tokens Studio. |
| `README.md` | Import instructions. |

Limitations, stated plainly:

- Nothing is created in Figma automatically. A person imports the files.
- SVG import gives vector layers and text, not auto layout, components or variants.
- For text to stay editable with the right typeface, the fonts must be available in Figma (all bundled ADI fonts are on Google Fonts). The embedded `@font-face` data in the SVG is not used by Figma.
- Effects import only as far as Figma's SVG importer supports them. Blur, blend modes and fade masks may differ; grain patterns are flattened.
- UI designs are not exported as SVG. Editable UI layers depend on the third-party html.to.design plugin, and the result depends on that plugin.
- Tokens become Figma styles or variables only through Tokens Studio (a third-party plugin).
- There is no import from Figma into ADI.

## Other ways to get output

| Need | Tool |
|---|---|
| See the current state as an image | `render_design` (stored as an asset, returned to the agent) |
| Screenshots at several viewports | `take_design_screenshot` |
| Tokens without a file | `generate_design_tokens` |
| The raw document | `get_design` with `detail: "full"` |
| A file by HTTP | the `url` in any result, or `GET /v1/assets/{id}/content` with the API key |
