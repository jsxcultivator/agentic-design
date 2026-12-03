# Architecture

ADI (Agentic Design Infrastructure) is a design engine built to be driven by agents. An agent calls a tool with a brief, gets back a real, editable design document plus a rendered image, inspects it, edits single elements, and exports files. Everything else in the system exists to make that loop reliable.

## System overview

```
  Agents: Hermes, Claude Code, Cursor, OpenAI Agents SDK, function-calling models, scripts
      |                         |                              |
      | MCP over stdio          | MCP Streamable HTTP          | REST (JSON)
      v                         v                              v
+--------------------+   +---------------------------------------------------+
| apps/mcp-server    |   | apps/api (Hono)                                   |
|  local: in-process |   |  POST /mcp          POST /v1/tools/{name}         |
|  remote: proxy ----+-->|  API keys, projects, rate limit, signed file URLs |
+---------+----------+   +---------------------------+-----------------------+
          |                                          |          ^
          +--------------------+---------------------+          | REST
                               v                                |
+----------------------------------------------------------+  +-------------------+
| packages/design-engine: the tool layer                   |  | apps/web (Next.js)|
|  TOOLS registry (41 tools), zod validation, task runner, |  | dashboard, editor |
|  Engine service: themes, copy, previews, assets          |  +-------------------+
+----+--------------+--------------+--------------+---------+
     |              |              |              |
     v              v              v              v
+-----------+ +-----------+ +---------------+ +----------------+
| graphics- | | ui-engine | | design-system | | asset-manager  |
| engine    | | React +   | | themes,       | | upload checks, |
| layouts,  | | Tailwind  | | tokens        | | SVG sanitise,  |
| text, SVG | | blocks    | |               | | safe fetch,    |
+-----+-----+ +-----+-----+ +---------------+ | storage driver |
      |             |                         +--------+-------+
      v             v                                  |
+----------------------------------+                   |
| renderer                         |                   |
|  resvg (graphics, no browser)    |                   |
|  sandboxed Chrome (UI)           |                   |
|  inspections                     |                   |
+----------------+-----------------+                   |
                 v                                     v
+----------------------------------+   +----------------------------------+
| export-engine                    |   | Store (SQL)        | Storage     |
|  PNG JPEG WebP SVG PDF           |   | PostgreSQL or      | local disk  |
|  React HTML tokens Figma bundle  |   | embedded PGlite    | or S3       |
+----------------------------------+   +----------------------------------+
```

Optional services: Redis (rate limiting across API instances) and AI providers (copywriting, image generation, reference description). The engine works without them.

## Repository layout

A pnpm workspace. Server packages are TypeScript run directly with `tsx`; workspace packages import each other from `src` (there is no build step outside the web app).

| Path | Responsibility |
|---|---|
| `packages/shared` | Document model types (`types.ts`), colour maths (`color.ts`: OKLCH, contrast, tonal scales), ids, `AdiError`, seeded random numbers. No dependencies on other packages. |
| `packages/design-system` | 16 built-in themes and type pairings, style-to-theme resolution, theme patching, palette generation (`themes.ts`); token generation in DTCG, CSS and Tailwind v4 form, brand consistency check (`tokens.ts`). |
| `packages/graphics-engine` | Graphic composition: layout recipes (`compose.ts`), font loading and text measuring, fitting and outlining (`fonts.ts`, `text.ts`), SVG serialisation (`svg.ts`), element operations (`ops.ts`), procedural vector art (`art.ts`), logos (`logo.ts`), fallback copy bank (`copy.ts`), Lucide icons (`icons.ts`). |
| `packages/ui-engine` | UI composition: React components (`components/*.tsx`), block registry (`registry.ts`), page, dashboard and mobile composition (`compose.ts`, `content.ts`, `mobile-content.ts`), block operations (`ops.ts`), server rendering with in-process Tailwind v4 compile (`render.ts`), React project code generation (`codegen.ts`). |
| `packages/renderer` | Rasterising SVG with resvg (`raster.ts`), sandboxed headless Chrome for screenshots, PDF and measurement (`browser.ts`), graphic inspection (`inspect-graphic.ts`), UI inspection (`inspect-ui.ts`). |
| `packages/export-engine` | All export formats for graphics and UI, zip bundles, the Figma import bundle. |
| `packages/asset-manager` | Storage drivers for local disk and S3 (`storage.ts`), upload validation by content, SVG sanitising, SSRF-safe remote fetch (`validate.ts`), native background removal and image analysis (`image.ts`). |
| `packages/design-engine` | The service that ties it together: `Engine` (`engine.ts`), persistence (`store.ts`, `db.ts`), AI provider adapters (`providers.ts`), rate limiters (`ratelimit.ts`), the tool runner (`tooling.ts`) and the tool definitions (`tools-graphic.ts`, `tools-ui.ts`, `tools-general.ts`). |
| `apps/mcp-server` | MCP server: in-process (local) and proxy (remote) variants, stdio entry point and launcher. |
| `apps/api` | REST API and MCP over HTTP: authentication, projects, keys, designs, assets, tasks, Server-Sent Events, provider settings, usage. |
| `apps/web` | Next.js dashboard: designs with a visual editor, assets, tasks, projects, agent connection help, API keys, providers. It talks to the REST API only. |
| `tests` | Vitest unit tests (`tests/unit`) and end-to-end agent workflows (`tests/e2e`). |
| `examples` | `agent-demo.ts`: a real MCP client running three workflows. |
| `scripts` | Development utilities (contact sheets, smoke run). |
| `skills` | Agent skills (working methods for agents). |

Dependency direction: `shared` <- `design-system` <- `graphics-engine` <- `ui-engine` <- `renderer` <- `export-engine` <- `design-engine` <- apps. `asset-manager` depends only on `shared`.

## The two document models

A design is a plain JSON document plus metadata (`id`, `projectId`, `name`, `kind`, `type`, `version`, `headVersion`). There are two kinds. Both carry their own copy of a `Theme`. Types are defined in `packages/shared/src/types.ts`.

### Graphic: artboards and elements

```json
{
  "kind": "graphic",
  "theme": { "name": "cobalt-paper", "dark": false, "colors": { "bg": "#FFFFFF", "ink": "#0C1230", "brand": "#2440E6", "accent": "#FFC531" }, "fonts": { "display": "Bricolage Grotesque", "body": "Inter", "mono": "JetBrains Mono", "displayWeight": 700, "displayTracking": -0.035 }, "radius": 12, "density": "comfortable", "decoration": "geometric", "keywords": [] },
  "artboards": [
    {
      "id": "ab_7f3k2m9x0p",
      "name": "Instagram post (4:5)",
      "width": 1080,
      "height": 1350,
      "background": "#2440E6",
      "elements": [
        { "id": "el_a1b2c3d4e5", "type": "rect", "role": "decoration", "x": 620, "y": -80, "width": 540, "height": 540, "fill": "#FFC531", "radius": 270 },
        { "id": "el_f6g7h8i9j0", "type": "text", "role": "headline", "text": "Plan the week in ten minutes", "x": 86, "y": 610, "width": 908, "height": 356, "fontFamily": "Bricolage Grotesque", "fontSize": 112, "fontWeight": 700, "fill": "#ffffff", "lineHeight": 1.04, "letterSpacing": -0.035 },
        { "id": "grp_k1l2m3n4o5", "type": "group", "name": "cta", "x": 86, "y": 1140, "width": 300, "height": 84, "children": [] }
      ]
    }
  ],
  "meta": { "type": "instagram_post", "recipe": "geometric", "description": "Launch announcement for Northwind", "style": "bold, modern", "seed": 7, "variant": 0, "content": { "headline": "Plan the week in ten minutes", "brand": "Northwind" }, "edited": false }
}
```

(The theme colours are abbreviated: a full theme has 13 colour roles.)

- Element types: `text`, `rect`, `ellipse`, `line`, `path`, `image`, `icon`, `pattern`, `group`. All positions are absolute artboard pixels.
- `role` (headline, subheadline, body, eyebrow, cta, brand, footer, stat, image, decoration, logo-mark, background, label) lets agents address elements by meaning.
- `meta` keeps the brief (`description`, `style`, `content`, `seed`, `variant`, `recipe`), which makes resizing by recomposition and variations possible. `edited` becomes true after element operations.

### UI: screens and blocks

```json
{
  "kind": "ui",
  "platform": "web",
  "theme": { "name": "porcelain", "dark": false, "colors": { "bg": "#F4F6F8", "ink": "#14181F", "brand": "#1F3A5F" }, "fonts": { "display": "Instrument Serif", "body": "Inter", "mono": "JetBrains Mono", "displayWeight": 400, "displayTracking": -0.02 }, "radius": 6, "density": "spacious", "decoration": "minimal", "keywords": [] },
  "screens": [
    {
      "id": "scr_p9o8i7u6y5",
      "name": "Landing Page",
      "layout": "page",
      "blocks": [
        { "id": "blk_q1w2e3r4t5", "type": "nav", "props": { "brand": "Relay", "links": [ { "label": "Pricing" } ], "cta": { "label": "Start free" } } },
        { "id": "blk_z9x8c7v6b5", "type": "hero", "variant": "editorial", "props": { "headline": "Know your API is down before your customers do", "primary": { "label": "Start monitoring free" } } }
      ]
    }
  ],
  "meta": { "type": "landing_page", "description": "Landing page for Relay", "brand": "Relay", "seed": 12345, "responsive": true }
}
```

- `layout` is `page` (scrolling website), `dashboard` (app shell with a 12 column grid) or `mobile` (390 x 844 phone frame). A screen can carry `shell` data (dashboard navigation, mobile tab bar).
- A block has a `type` from the registry (`packages/ui-engine/src/registry.ts`), an optional `variant`, and `props` that are passed to the React component of that type.
- There is no styling in the document. Components use theme utilities, so the theme alone decides the look.

## Lifecycle of a tool call

All three entry points (MCP in-process, MCP over HTTP, REST) end in the same function: `runTool` in `packages/design-engine/src/tooling.ts`.

1. **Entry.** REST and HTTP MCP authenticate the API key, resolve the project and apply the rate limit. Local stdio MCP uses the default project with no key.
2. **Validation.** The input is parsed with the tool's zod shape in strict mode. Unknown or malformed parameters produce `invalid_input` with the list of accepted parameters.
3. **Read-only tools** (`get_design`, `list_designs`, `search_assets`, `generate_design_tokens`, ...) run directly and return.
4. **Task record.** For every other tool a row is created in `tasks` with the (size-limited) input. With `async: true` on a long-running tool the job is queued in the in-process queue and the call returns the `task_id`. Otherwise it executes immediately.
5. **Handler.** The tool handler resolves the theme (design system, reference image, or style words), obtains copy (given content, or an LLM if configured, or the built-in copy bank), composes or edits the document, and saves it through the store. Each change is a new version.
6. **Preview render.** `Engine.designOutput` renders previews: graphics through resvg, UI through Chrome. If Chrome is missing, UI previews are skipped with a note and the rest still works.
7. **Asset storage.** Preview renders (graphics at up to 1600 px on the long side, UI screenshots at full size) are written to storage under `p/<project>/renders/<design>/` and recorded as assets. Signed URLs and local paths are attached.
8. **Response.** The handler returns `data` (JSON) and `images` (downscaled copies for the agent). MCP maps this to text, image and structured content; REST returns JSON with optional inline base64 images.
9. **Bookkeeping.** The task is marked succeeded or failed (progress events are emitted for Server-Sent Events) and a usage event is recorded.

Cancellation: every task has an abort controller, and the request's abort signal is passed into the tool context. `cancel_task` or the REST cancel route aborts a task, which then ends as `cancelled`.

## Versioning and undo

- `designs` holds the current document, `version` and `head_version`. `design_versions` holds every version with a summary line.
- Each saving change (`edit_graphic`, `edit_ui_component`, `resize_design`, `update_design`, auto fix) inserts version `n + 1` and sets both pointers.
- Undo, redo and restore only move the `version` pointer and copy that version's document into place (`checkoutVersion`). No new version is created.
- Saving after an undo deletes versions above the current one: the redo history is discarded, as in an ordinary editor.
- Edits are atomic. Operation lists are applied to a clone of the document; the first failure throws and nothing is saved.
- Deleting a design is a soft delete (`deleted_at`). Its renders and exports stay as assets.

## Rendering pipeline

### Graphics

1. Layout recipes place elements using real font metrics: text is measured and fitted with the bundled font files (opentype.js), with balanced line breaks and shrink-to-fit.
2. `artboardToSvg` serialises the artboard. In the default `outlines` mode every glyph becomes a path, so the SVG needs no fonts. Images are embedded as data URLs.
3. resvg rasterises the SVG to PNG with system fonts disabled. sharp converts to JPEG or WebP when asked.
4. No browser, no network and no system fonts are involved, so the same document renders identically on every machine. Renders above 40 megapixels are refused.

### UI

1. `ScreenView` builds a React tree from the screen's blocks using the registry components and renders it to static HTML on the server (`renderToStaticMarkup`).
2. The Tailwind v4 compiler runs in-process: class names are extracted from the HTML and compiled against the theme's `@theme` block. Fonts are embedded as data URLs.
3. The result is one self-contained HTML document with no scripts and no external requests.
4. For screenshots, PDF and inspection, that HTML is loaded into headless Chrome in a fresh incognito context with JavaScript disabled and every non-`data:` request blocked. A small semaphore limits concurrent pages (`ADI_RENDER_CONCURRENCY`).
5. The same component source files are copied into the React export, which is why screenshots and exported code match.

## Inspection

Inspection produces machine-readable issues with ids, so agents can fix exactly what is wrong.

- **Graphics** (`inspect-graphic.ts`): geometry checks on the measured ink box of each text (bounds, overflow, margins, overlap, alignment near-misses, size, hierarchy). For contrast, the artboard is rendered once without text at low resolution and the pixels behind each text are sampled, so images and gradients are accounted for. Theme consistency is checked for colours and fonts. Many issues include a ready-to-apply `fix` (edit operations). `auto_fix` applies them (errors and warnings only) for up to three rounds.
- **UI** (`inspect-ui.ts`): the page is rendered in Chrome at desktop, tablet and mobile widths. A measurement script collects geometry and computed styles (overflow, clipped text, text and background colours, tap target sizes, alt attributes, headings, empty blocks). All judgement happens in Node. Issues reference block ids. Findings repeated across viewports are merged.
- **Scoring** is shared: 100 minus 15 per error, 6 per warning, 1 per info; a design passes with no errors and a score of 80 or more.

## Security model

| Concern | Mechanism |
|---|---|
| API authentication | Keys of the form `adi_...`. Only a SHA-256 hash and a short prefix are stored; the plaintext is shown once at creation. Keys can be revoked. |
| Authorisation | Keys have a role. A `project` key is bound to one project. An `admin` key can address any project (`x-adi-project`) and manage projects, keys and providers. Every store query is scoped by project id. |
| Rate limiting | Fixed window per API key (default 120 requests per 60 seconds), in memory or in Redis when `REDIS_URL` is set. |
| Request size | Body limit (default 25 MB). Uploads are limited to 15 MB by default. |
| Upload validation | File type is detected from content, never from the declared type or extension. Allowed: PNG, JPEG, WebP, GIF, SVG. Images must decode and stay under 80 megapixels. |
| SVG sanitising | Scripts, `foreignObject`, embedded documents, animation elements, event handler attributes, external references, `javascript:` URLs, external `url()` and `@import` are removed before storage. |
| SSRF protection | Remote imports allow only http(s), resolve the host and refuse private, loopback, link-local and multicast addresses, re-check every redirect (maximum four), and cap the size. `ADI_ALLOW_PRIVATE_URLS=1` disables the address check for trusted networks. |
| Local file access | `import_asset` with `path` works only in local stdio mode. The REST API rejects paths. |
| File downloads | Previews and exports are served through HMAC-SHA256 signed, expiring URLs (7 days), so files can be opened without sending the API key. Stored SVG and HTML are served with a restrictive Content-Security-Policy and `nosniff`. |
| Rendering untrusted content | Chrome pages run in a new incognito context with JavaScript disabled and all network requests blocked. The Chromium sandbox stays on unless disabled explicitly or when running as root in a container. Graphics never touch a browser. |
| Provider secrets | API keys saved through the dashboard are encrypted with AES-256-GCM using a key derived from `ADI_SECRET`. Status endpoints return masked keys only. |
| No code execution | Tools accept data, never code. The custom component `tree` is rendered through an allow-list of tags and attributes with URL filtering. Storage keys are validated against path traversal. |
| Transport headers | `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, CORS restricted to configured origins. |

Things the engine does not do: TLS termination (use a reverse proxy), user accounts or SSO (access is by API key), per-key quotas beyond the rate limit.

## Architecture decisions

**An SVG-shaped document model with outlined text.** Graphics are stored as JSON elements that map directly to SVG. Text is converted to outlines at render time using bundled open-source fonts. Reason: output is identical on every machine and in every viewer, there is no dependency on installed fonts, and the engine can measure text exactly, which layout and inspection rely on. Cost: text in PNG and PDF output is not selectable; a `live` text mode exists for SVG export.

**resvg for graphics, Chrome only for UI.** Graphics are rasterised by resvg, a small native library. Reason: fast, deterministic, no browser process for the most common operation, and graphics work on hosts without Chrome. UI needs a real CSS engine for responsive layout, so screenshots, UI inspection and vector PDF use headless Chrome.

**One tool registry shared by MCP and REST.** Tools are defined once with `defineTool` (name, description, zod shape, handler). The MCP server, the REST route `/v1/tools/{name}`, the JSON Schema catalog and the dashboard all read the same list. Reason: no drift between interfaces; adding a tool exposes it everywhere.

**React components as the single source for render and export.** UI blocks are real React and Tailwind components. The renderer imports them; the exporter copies the same source files into the generated project. Reason: what the agent saw in a screenshot is what the exported code renders, without a second code generator to keep in sync.

**Tailwind v4 compiled in-process.** The Tailwind compiler is called as a library with a theme-specific `@theme` block and only the classes present in the markup. Reason: no CDN and no network at render time (pages are sandboxed), small CSS, and a theme change is a change of CSS variables.

**PGlite as the zero-setup PostgreSQL.** Without `DATABASE_URL` the same SQL and migrations run on PGlite, an embedded PostgreSQL build, stored in the data directory. Reason: local use, the stdio MCP server and tests need no database server, while production uses real PostgreSQL with no second SQL dialect to maintain. Cost: PGlite is single connection, so queries are serialised, and the first start is slower.

**An in-process task queue instead of a Redis job system.** Background tasks run in a small queue inside the API or MCP process, with task rows persisted in the database. Reason: design operations take seconds, not minutes, and a separate worker fleet would be operational weight without benefit at this scale. Cost: tasks do not survive a restart (they are marked failed on boot) and are not distributed across instances. Redis is used only for rate limiting across instances.

**Fetch-based provider adapters.** OpenAI, Anthropic, Gemini, Ollama and OpenAI-compatible endpoints are small adapters written with `fetch` behind two interfaces (`LlmProvider`, `ImageProvider`). Reason: no vendor SDKs in the core, easy to add a provider, and the native engine keeps working when none is configured. The adapters are unit-tested against mocked HTTP only (see [providers.md](providers.md)).

**Deterministic composition from seeds.** Layout, theme choice and procedural art use a seeded random generator. Reason: the same brief and seed reproduce the same design, which makes variations, resizing by recomposition and testing practical.

**Template-driven layout, not a generative model.** Graphics come from layout recipes and UI from typed blocks. Reason: results are structurally sound and editable every time, and fast. Cost: the range of layouts is the set of recipes and blocks (see [limitations.md](limitations.md)).
