# Development

How the repository is organised, how to run and test it, and how to extend it.

## Conventions

- **pnpm workspace.** `apps/*` and `packages/*` are workspace packages (`pnpm-workspace.yaml`). The root `package.json` holds the scripts and the shared dev dependencies.
- **TypeScript source is run directly.** Server code (API, MCP server, all packages) runs through `tsx`. There is no build step and no `dist` folder. Only `apps/web` (Next.js) is built.
- **Workspace packages import each other from source.** Each package's `package.json` points `main`, `types` and `exports` at `./src/index.ts`. Relative imports inside a package include the `.ts` extension (`./engine.ts`); `allowImportingTsExtensions` is on. The exception is `packages/ui-engine/src/components`, where imports have no extension because those files are copied into exported projects.
- **ES modules everywhere** (`"type": "module"`), strict TypeScript, `moduleResolution: Bundler`, JSX with the automatic runtime (`tsconfig.base.json`).
- **One tsconfig for the server side.** The root `tsconfig.json` includes `packages/*/src`, `apps/api/src`, `apps/mcp-server/src`, `tests`, `examples` and `scripts`. `apps/web` has its own.
- **Errors are `AdiError`** (`packages/shared/src/util.ts`) with a stable `code`, a `message` and a `hint` that tells an agent how to recover. Throw these from anything a tool can reach; write the hint for an agent reader.
- **Determinism.** Composition code takes randomness from `rng(seed)` in `@adi/shared`, never from `Math.random()`, so the same brief and seed give the same design.
- **Ids** come from `newId(prefix)`: `dsn_` designs, `ab_` artboards, `el_` elements, `grp_` groups, `scr_` screens, `blk_` blocks, `ast_` assets, `tsk_` tasks, `dsy_` design systems, `prj_` projects, `key_` API keys.
- **Lint rules** (`eslint.config.js`): typescript-eslint recommended, unused variables are errors unless prefixed with `_`, `prefer-const`, `eqeqeq`. `any` is a warning in source and allowed in tests, scripts and examples.
- **Documentation and skills avoid em dashes** and keep to facts that are true in the code.

## Scripts

Run from the repository root.

| Command | What it does |
|---|---|
| `pnpm install` | Installs all workspace dependencies. |
| `pnpm start:api` | Starts the API on port 8787 (`tsx apps/api/src/main.ts`). Prints an admin key on the first start and saves it to `<data dir>/admin-key.txt`. |
| `pnpm dev:api` | Same with `tsx watch` (restarts on file changes). |
| `pnpm mcp` | Starts the stdio MCP server in local mode (data in `~/.adi` unless `ADI_DATA_DIR` is set). |
| `pnpm dev:web` | Starts the dashboard on port 3000 (`next dev`). |
| `pnpm build:web` | Production build of the dashboard. |
| `pnpm typecheck` | `tsc --noEmit` for the server side, then the web app's typecheck. |
| `pnpm lint` | ESLint over the whole repository. |
| `pnpm test` | Unit tests (`vitest run`, files in `tests/unit`). |
| `pnpm test:e2e` | End-to-end agent workflows (`vitest run -c vitest.e2e.config.ts`, files in `tests/e2e`). |
| `pnpm demo` | Runs `examples/agent-demo.ts` and writes results to `examples/output/`. |

Run any TypeScript file ad hoc with `pnpm exec tsx path/to/file.ts`.

## Adding a tool

Tools are defined once and exposed everywhere.

1. Pick the file by group: `packages/design-engine/src/tools-graphic.ts`, `tools-ui.ts` or `tools-general.ts`.
2. Add a `defineTool({...})` entry to the exported array:

```ts
defineTool({
  name: 'flip_artboard', title: 'Flip artboard', group: 'graphic',
  description: 'Mirror every element of an artboard horizontally. Saves a new version and returns a preview.',
  shape: {
    design_id: z.string(),
    artboard_id: z.string().optional().describe('Artboard to flip. Default: the first.'),
  },
  handler: async (e, ctx, i) => {
    const d = await loadGraphic(e, ctx, i.design_id);
    const doc = deepClone(d.doc);
    // ... change doc ...
    const saved = await e.store.saveDesign(d, doc, 'Flipped artboard');
    return e.designOutput(ctx, saved, { artboardId: i.artboard_id });
  },
}),
```

3. That is all the wiring. The tool is now:
   - registered on the MCP server (`createMcpServer` iterates `TOOLS`),
   - callable at `POST /v1/tools/flip_artboard`,
   - listed with its JSON Schema in `GET /v1/tools` (which the dashboard and the remote MCP proxy read).

Guidelines:

- `shape` is a zod raw shape. It is validated in strict mode, so every accepted parameter must be declared. Add `.describe(...)` to each: descriptions are what agents read.
- Reuse the fragments in `tooling.ts`: `hex`, `dimensions`, `content`, `themeShape`, `seed`, `asyncFlag`.
- Flags: `readOnly: true` (no task record, marked read-only for MCP clients), `longRunning: true` (accepts `async: true`; include `async: asyncFlag` in the shape), `destructive: true`.
- Return `{ data, images?, designId? }`. For anything that creates or changes a design, return `engine.designOutput(ctx, design, {...})` so the response has the standard fields and a preview.
- Save changes with `engine.store.saveDesign(design, doc, summary)`: it creates the next version.
- Report progress with `ctx.progress?.(fraction, message)` and honour `ctx.signal` in loops (`ctx.signal?.throwIfAborted()`).
- Throw `invalid(message, hint)` or `new AdiError(code, message, { hint })`. Never return an error as data.
- Write the description for an agent: what it does, what comes back, which tool to use instead when this is the wrong one.
- Add a unit test, and document the tool: regenerate or edit the reference in [mcp.md](mcp.md) and mention it in the relevant skill.

## Adding a graphic layout recipe

Recipes live in `packages/graphics-engine/src/compose.ts`.

1. Write a function `(b: Builder) => void`. The builder gives you the canvas (`b.W`, `b.H`), margin and unit (`b.m`, `b.u`), theme (`b.t`), content (`b.c`), tone colours for the chosen scheme (`b.tone`), a seeded random generator (`b.r`) and helpers that add elements: `b.text(role, string, opts)` (fits text to a box and sets the role), `b.rect(...)`, `b.circle(...)`, `b.pill(label, x, y, opts)` (CTA button). Look at `boldType` and `editorial` for the patterns in use.
2. Register it in `RECIPES`:

```ts
'my-layout': { run: myLayout, scheme: ['base', 'inverse'], about: 'One sentence an agent can choose by.' },
```

3. Optionally add it to the preference lists in `pickRecipe` so the engine chooses it automatically for some theme decorations or types. Without that it is available through the `layout` parameter only.

Rules for recipes:

- Handle any aspect ratio between tall story and landscape (`b.landscape` helps). Very wide canvases are routed to `wide`.
- Only draw content fields that are present; never invent text.
- Place every text through `b.text` so fitting, roles and theme fonts are applied. Give primary text the role `headline`.
- Use `b.tone` colours, not raw theme colours, so all listed schemes work.
- Check the result with `inspect_design`: a new recipe should pass for typical copy lengths.

Use `scripts/sheet.ts` to render a contact sheet of variants while you work. The recipe table in `skills/graphic-design/references/graphic-types-and-layouts.md` should then be updated.

New graphic size presets go into `GRAPHIC_TYPES` in the same file. Ad, poster and banner size tables are in `tools-graphic.ts`.

## Adding a theme

Themes are the `SEEDS` array in `packages/design-system/src/themes.ts`:

```ts
{ name: 'my-theme',
  c: ['#bg', '#surface', '#surface2', '#ink', '#muted', '#line', '#brand', '#accent'],
  f: ['Display Family', 'Body Family', 700, -0.03],          // display, body, display weight, tracking (em), optional true for uppercase
  radius: 12, density: 'comfortable', decoration: 'geometric',
  keywords: ['words', 'that', 'select', 'it'] },
```

- `onBrand`, `onAccent` and the status colours are derived automatically.
- `decoration` (`minimal`, `geometric`, `organic`, `grid`, `grain`) steers layout and art choices.
- `keywords` are matched against the words of `style` (weight 3) and `description` (weight 1).
- Check contrast: ink and muted on bg should reach 4.5:1 (`themeReport` in `tools-ui.ts` and the unit tests show how).
- Fonts must be in `FONT_FAMILIES`.
- Add a `TYPE_PAIRINGS` entry if the pairing is new.
- Update `skills/branding/references/themes-and-fonts.md`.

## Adding a UI block

1. **Component.** Add a React component and its exported props interface to the matching file in `packages/ui-engine/src/components/`: `web.tsx` (page sections), `dashboard.tsx` or `mobile.tsx`. Conventions:
   - Name the props interface `<Component>Props`; the code generator imports it by that name.
   - Style only with Tailwind classes and the theme utilities (`bg-surface`, `text-muted`, `border-line`, `bg-brand`, `text-on-brand`, `rounded-ui`, `shadow-soft`, `display`). No hard-coded colours.
   - No client-side JavaScript: pages are rendered with scripts disabled. Use native elements (`details`, `summary`) for disclosure.
   - Make it responsive with Tailwind breakpoints, and keep tap targets at least 44 px on mobile.
   - Import only from `./primitives` and `./icons`. The file is copied as it is into exported projects, so it must not depend on anything else.
2. **Registry.** Add an entry to `BLOCKS` in `packages/ui-engine/src/registry.ts`:

```ts
team: def('Team', 'web', web.Team, 'page', 'Grid of team members.', ['title', 'text', 'members']),
```

   Arguments: component name, file, component, layout (`page`, `dashboard`, `mobile`), one-line description, the props an agent will most often edit, and optional variants. Dashboard types start with `d.`, mobile types with `m.`.
3. **Default content.** So the block has sensible props when composed: add an entry for it in `landingContent` (`content.ts`) for web sections, in `dashboardContent` for dashboard blocks, or in the screen packs in `mobile-content.ts` for mobile blocks. Add it to a `UI_TYPES` section list in `compose.ts` if it should appear by default.
4. **Variants** (optional): list them in the registry entry and handle the `variant` prop in the component. `pickVariant` in `compose.ts` chooses defaults.

The block is then usable in `sections`, `add_block`, `create_ui_component`, rendered in previews and included in React exports, and it appears in `get_design_capabilities`. Update `skills/ui-design/references/block-catalog.md`.

New icons for UI blocks go into `packages/ui-engine/src/components/icons.ts` (inner SVG markup of Lucide icons, taken from the `lucide-static` package). Add entries by hand in the same format.

## Adding a font

1. Add the fontsource package to `packages/graphics-engine/package.json` (for example `@fontsource/outfit`) and run `pnpm install`.
2. Add the family to `FONT_FAMILIES` in `packages/graphics-engine/src/fonts.ts`:

```ts
'Outfit': { pkg: 'outfit', category: 'sans', note: 'Geometric sans for headlines and UI.' },
```

   `pkg` is the fontsource package name without the scope. Set `italic: true` if the package ships italic files.
3. The font is now available to graphics (outlined from the bundled `woff` files), to UI rendering (embedded as `woff2` data URLs) and in `listFonts()`.

Requirements: the package must contain `latin` subset files named `<pkg>-latin-<weight>-normal.woff` and `.woff2` (static weights, not only a variable font). Exported HTML and React projects load fonts from Google Fonts by family name, so the family should exist there under the same name. Update `skills/branding/references/themes-and-fonts.md`.

## Tests

| Location | Runner | Contents |
|---|---|---|
| `tests/unit/foundations.test.ts` | `pnpm test` | Colour maths, design system and tokens |
| `tests/unit/graphics.test.ts` | `pnpm test` | Fonts and text layout, copy derivation, composition, SVG and rasterising, element operations, graphic inspection |
| `tests/unit/ui.test.ts` | `pnpm test` | UI composition, UI operations, HTML rendering, React export |
| `tests/unit/assets-providers.test.ts` | `pnpm test` | Upload validation, SSRF blocking, storage, background removal, image analysis, provider adapters (mocked HTTP), secret encryption, rate limiting |
| `tests/unit/api.test.ts` | `pnpm test` | REST API in-process: authentication, project access control, rate limiting, tools over REST, design editing, uploads, tasks and events, MCP over HTTP |
| `tests/e2e/mcp-workflows.test.ts` | `pnpm test:e2e` | A real MCP client against the real server: discovery, error handling, graphic, landing page with React export and screenshots, edit and re-export, multi-screen mobile app, assets, async tasks, variations, and a stdio child process |
| `tests/helpers.ts` | | `testEngine()` (in-memory database, temporary storage), image helpers, a zip reader |

Notes:

- Tests use `Engine.create({ memoryDb: true, ... })`, so they need no database server.
- Vitest runs test files one at a time in a single fork (`fileParallelism: false`), because the embedded database and the browser are shared resources.
- Tests that need Chrome check `hasBrowser` from `tests/helpers.ts`. Install Chrome to run them all. In containers and CI set `ADI_CHROME_NO_SANDBOX=1`.
- Provider adapters are tested against mocked `fetch` only. No test calls a live vendor API.
- CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit tests and the web build, then the e2e tests and the demo, then both Docker image builds.

## Development scripts in `scripts/`

| Script | Purpose | Run |
|---|---|---|
| `scripts/smoke.ts` | Exercises the tool layer end to end against an in-memory engine and writes images to `examples/output/tmp`. | `pnpm exec tsx scripts/smoke.ts` |
| `scripts/sheet.ts` | Renders a contact sheet of graphic briefs to judge layout quality. Takes a set name as argument (default `social`). | `pnpm exec tsx scripts/sheet.ts social` |
| `scripts/ui-sheet.ts` | Renders UI briefs to screenshots for visual review. Takes a set name (default `landing`). Needs Chrome. | `pnpm exec tsx scripts/ui-sheet.ts landing` |

`examples/output/tmp` is ignored by git.

## Database changes

Schema migrations are the `MIGRATIONS` array in `packages/design-engine/src/db.ts`. It is append-only: add a new string with the SQL for the next version and never edit an existing entry. Migrations run at start on both PostgreSQL and PGlite and are recorded in `schema_migrations`. Write SQL that both accept, and separate statements with a semicolon followed by a newline (the runner splits on that).

## Where documentation lives

| Change | Update |
|---|---|
| Tool added or changed | `docs/mcp.md` (tool reference), the relevant `skills/*/SKILL.md` |
| Graphic type, size or recipe | `skills/graphic-design/references/graphic-types-and-layouts.md`, `skills/social-media/references/platform-sizes.md` |
| Element type or graphic operation | `skills/graphic-design/references/graphic-operations.md` |
| Block, UI type, screen template, UI icon | `skills/ui-design/references/block-catalog.md`, `skills/frontend-engineering/references/custom-tree.md` (icon list) |
| UI operation | `skills/ui-design/references/ui-operations.md` |
| Theme, pairing, font | `skills/branding/references/themes-and-fonts.md` |
| Inspection rule | `skills/design-review/references/issue-codes.md` |
| Tokens | `skills/design-systems/references/tokens.md` |
| Export format or React codegen | `docs/exports.md`, `skills/frontend-engineering/references/react-export.md` |
| Environment variable | `docs/configuration.md`, `.env.example` |
| REST route | `docs/api.md` |
