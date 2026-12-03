# Known limitations and next steps

An honest list of what ADI does not do, or does only in a limited way, as of this version. Everything here was checked against the code. Where a workaround exists it is named.

## Design generation

**Layouts come from templates, not from a generative layout model.** Graphics are composed by nine layout recipes (`bold-type`, `editorial`, `split`, `photo`, `geometric`, `glow`, `stat`, `wide`, `slide`). The engine picks one from the theme, the canvas ratio and the content, and fits your text into it. Results are structurally sound and consistent, but the range of compositions is the range of the recipes. A brief that needs an unusual composition has to be built or adjusted with `edit_graphic` operations.

**User interfaces are assembled from a fixed block catalog.** There are 40 block types (14 web sections, 6 dashboard blocks, 19 mobile blocks and the `custom` block). Anything else must be built with the `custom` element tree, which supports structural HTML tags only: no form inputs, tables, SVG, video or scripts.

**Themes are matched by keywords.** The 16 built-in themes are selected by counting keyword matches in `style` and `description`. There is no semantic understanding of a style description. Unmatched styles get a deterministic pick from the seed.

**Fallback copy is generic and English only.** Without `content` and without an LLM provider, text comes from a small built-in copy bank chosen by keyword. Default UI content (features, testimonials, statistics, customer names, prices) is placeholder material that reads plausibly and is invented. Always supply real copy.

**LLM copywriting covers little.** With a provider configured, the model writes graphic headlines and, for web pages, the hero, features and call-to-action text. Dashboard content, mobile app content and all other web sections are never LLM-written.

**Illustrations are abstract.** Native illustration is procedural vector art in eight styles (`bauhaus`, `mesh`, `landscape`, `orbits`, `waves`, `blobs`, `rays`, `stack`). There is no figurative, character or object drawing without an image provider or an imported image.

**Logos are geometric.** `create_logo` combines a wordmark with one of eight symbol concepts. It does not produce illustrative marks, custom lettering or hand-drawn forms.

## Typography and text

**Latin and latin-ext glyph coverage only.** Fonts are loaded from the `latin` and `latin-ext` subsets of the bundled packages. Cyrillic, Greek, Arabic, Hebrew, CJK, Indic scripts and emoji are not supported in graphics: unsupported characters do not render correctly.

**No complex text shaping.** Glyphs are mapped character by character with pair kerning. There are no ligatures, no contextual alternates, no right-to-left layout and no hyphenation.

**18 bundled font families, no custom fonts.** Uploading or referencing your own font files is not supported. An unknown family name falls back to Inter in graphics without an error.

**Outlined text is not selectable.** In PNG, JPEG, WebP, graphic PDF and default SVG exports text is converted to outlines. It cannot be selected, searched or read by assistive technology in those files. Workaround: SVG with `text: "live"` keeps real text. UI PDFs contain real text.

## Rendering and export

**Chrome is required for UI output.** UI screenshots, UI inspection, UI PNG/JPEG/PDF export and vector PDF for graphics need Chrome or Chromium on the server. Without it, graphic PDF falls back to an embedded raster image, and UI tools that need rendering fail with `provider_unavailable` (create and edit calls still work and return a note).

**Screen RGB only.** Output is sized in pixels in RGB. There is no CMYK, no colour profile management, no bleed, crop marks or print-specific PDF standard. Poster sizes are pixel dimensions with print proportions.

**Static output.** No animation, video, GIF export or interactive prototypes. Animated GIFs are not animated in output.

**Figma via import bundle only.** There is no direct Figma file creation and no import from Figma. The `figma` export is a zip a person imports: SVG frames with named layers and live text for graphics; PNG frames plus HTML for the third-party html.to.design plugin for UI; DTCG tokens for the third-party Tokens Studio plugin. Auto layout and components are not created from SVG.

**Exported code is presentational.** The React export has no routing, state, data fetching or form logic. Multi-screen exports get a simple screen switcher. Fonts load from Google Fonts at runtime. ADI generates the project files but does not install or build them.

**HTML export also relies on Google Fonts.** Exported HTML files link the fonts instead of embedding them, so they need network access to look right.

**Size limits.** Canvas sides 16 to 10000 px, renders up to 40 megapixels, uploads 15 MB by default, images up to 80 megapixels, full-page screenshots capped at 14000 px height.

## UI designs

**One page per web design.** Landing pages and websites are a single scrolling page. There are no multi-page sites, no navigation between pages and no shared layouts across designs other than a common design system.

**Mobile screens are fixed 390 x 844 frames.** There are no other device sizes for mobile designs, and content that does not fit the frame is clipped rather than scrolled. iOS and Android differ only in small details of the screen shell and header.

**No client-side behaviour in previews.** Pages are rendered with JavaScript disabled. Components use native HTML for menus and accordions; anything that needs script cannot be shown or tested.

**UI icons are a bundled subset.** UI blocks can use 131 icons. Other names render as a plain circle. (Graphics can use the full Lucide set.)

**Domain content packs are few.** Mobile apps have screen sets for banking and finance, e-commerce, health and fitness, social, and a general set. Other domains start from the general set and need editing.

## Inspection

**Heuristic, not a full audit.** Inspection finds measurable problems: bounds, overflow, contrast, overlap, alignment near-misses, small text, tap targets, alt text, heading order. It does not judge aesthetics, message, spelling or brand fit, and it is not a complete accessibility audit (no keyboard, focus, ARIA or screen reader checks).

**Contrast on images is approximate.** For graphics, the background behind text is averaged from a low-resolution render; text over a busy image can pass on average and still be hard to read in places (reported as `busy_background`). For UI, text over background images is skipped.

**Automatic fixes are for graphics only**, and only for some issue codes. They can apply without resolving the issue; the result reports the score before and after.

**Platform safe zones are not modelled.** Margins are checked against the artboard edge only, not against social platform overlays.

## Assets and images

**Background removal is not ML matting.** `remove_image_background` is a colour-key flood fill from the image border. It works for plain or softly graded backgrounds (product shots, logos, illustrations). Busy photographic backgrounds, hair and semi-transparent edges give poor results.

**Reference analysis extracts palette and tone only.** `analyze_design_reference` measures colours, light or dark scheme, saturation, contrast and density natively. Layout and typography are only described when a vision-capable LLM provider is configured, and that description is text for the agent, not something the engine acts on.

**Image types.** PNG, JPEG, WebP, GIF and SVG. No PSD, AI, PDF, HEIC or AVIF import. SVGs are sanitised, which removes scripts, external references and animation.

**No stock image or font library.** Images come from imports, generated images or native art.

**Remote imports check the address before fetching, not during.** `import_asset` with a `url` resolves the host and refuses private, loopback and link-local addresses, and re-checks every redirect. The fetch itself then resolves the name again, so a hostile DNS server that changes its answer between the two lookups (DNS rebinding) is not ruled out. Put the API behind an egress firewall if it can reach sensitive internal services.

**SVG uploads are sanitised with pattern matching, not a full XML parser.** Uploaded SVGs are rasterised by resvg (which runs no scripts) and served with a sandboxing Content-Security-Policy, so the sanitiser is a second layer, not the only one.

## AI providers

**Adapters are not live-tested.** The OpenAI, Anthropic, Gemini, Ollama and OpenAI-compatible adapters are implemented with `fetch` and unit-tested against mocked HTTP only. They have not been run against the live vendor APIs in this repository's test run. Default model names may be outdated. See [providers.md](providers.md).

**One text and one image provider at a time**, with no retries, streaming or cost tracking.

## Platform and operations

**In-process task queue.** Background tasks run in memory in the process that accepted them. They do not survive a restart, are not distributed across instances, and at start every queued or running task in the database is marked failed, including tasks of other live instances sharing the database. See [deployment.md](deployment.md).

**No progress notifications over MCP.** Long calls report progress only through the task record (`get_task_status`, or Server-Sent Events on the REST API). The MCP HTTP endpoint is stateless with JSON responses.

**API keys only.** There are no user accounts, single sign-on or OAuth. Two roles exist: admin, and project key bound to one project. There are no per-key scopes, quotas or budgets beyond the request rate limit.

**No concurrency control on a design.** Two clients editing the same design at the same moment can fail or overwrite each other. There is no locking and no real-time collaboration.

**Design systems are immutable through the tools.** `create_design_system` creates one and the REST API lists them (`GET /v1/design-systems`); there is no tool to update or delete one. Create a new one instead.

**Storage is never cleaned up automatically.** Every preview and export is kept as an asset, including those of deleted designs.

**No migration from the embedded database to PostgreSQL.** Moving a local installation to a server means re-creating designs (for example from `json` exports).

**No importing of ADI documents as new designs through a dedicated tool.** A `json` export can replace the document of an existing design of the same kind with `update_design` (`document`).

**Dashboard editor.** In the web editor, text is edited through the properties panel, not in place on the canvas. The editor covers moving, resizing, properties, layers and block props; it is an inspection and correction tool, not a replacement for a full design application.

## Recommended next steps

Roughly in order of value:

1. **Live provider verification.** Run the adapters against real vendor APIs in an opt-in test suite, add retries, and refresh default models.
2. **More layouts and blocks.** Additional graphic recipes (multi-image, quote, carousel series, data-led) and UI blocks (forms, tables for web, blog and article sections, authentication pages), and more mobile domain packs.
3. **Wider script support.** Load more font subsets (Cyrillic, Greek, Vietnamese) and move to a shaping engine (HarfBuzz) for ligatures, complex scripts and right-to-left text.
4. **Custom fonts and brand assets.** Font upload, and logo assets attached to design systems so brand marks are placed automatically.
5. **A durable task queue.** Instance-aware orphan handling as a first step, then an optional database or Redis backed queue with workers for multi-instance deployments.
6. **ML background removal and image understanding** behind the provider abstraction, keeping the native method as the fallback.
7. **Multi-page websites.** Several pages per design with shared navigation, and a router in the React export.
8. **Responsive mobile frames.** More device sizes and scrolling content for mobile screens.
9. **Direct Figma integration** through a companion plugin that reads ADI documents, instead of the import bundle.
10. **Print output.** CMYK conversion, bleed and crop marks, PDF/X.
11. **Deeper accessibility checks.** Focus order, ARIA roles, colour-blindness simulation, an automated audit pass in UI inspection.
12. **Collaboration and governance.** Optimistic locking on design versions, user accounts and scoped keys, storage retention policies, editable design systems.
13. **In-place text editing** and richer direct manipulation in the dashboard editor.
