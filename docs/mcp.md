# MCP server

ADI exposes its whole design engine as Model Context Protocol tools. An agent that speaks MCP can create graphics and interfaces, receive rendered images, inspect and edit designs, and export files without any ADI-specific client code.

- Server name: `adi-design` (title "Agentic Design Infrastructure").
- Capabilities: tools only (41 tools). No resources or prompts.
- The server sends usage instructions to the client during initialisation (create, look, inspect, refine with edits, export).
- Source: `apps/mcp-server/src/index.ts` (server), `apps/mcp-server/src/main.ts` (stdio entry), `apps/api/src/app.ts` (HTTP endpoint). The tools themselves live in `packages/design-engine/src/tools-*.ts` and are shared with the REST API.

## Three ways to connect

| Mode | Transport | Start | Auth | Data | When to use |
|---|---|---|---|---|---|
| Local | stdio | `node <repo>/apps/mcp-server/bin/adi-mcp.mjs` | none | `~/.adi` (or `ADI_DATA_DIR`), embedded database, local files | One agent on one machine. Zero setup. |
| Remote proxy | stdio | same command with `ADI_API_URL` and `ADI_API_KEY` set | API key | on the API server | The client only supports stdio, but the engine runs elsewhere. |
| HTTP | Streamable HTTP | `POST <api>/mcp` on a running API | `Authorization: Bearer <key>` | on the API server | Clients with HTTP MCP support, shared or hosted deployments. |

Details:

- **Local mode** runs the complete engine inside the MCP process: database (PGlite), storage, renderer. No API server is involved. Local file paths are accepted by `import_asset` (`path`). Results contain a local `path` for every render and export. The project is `prj_default` unless `ADI_PROJECT` names another existing project.
- **Remote proxy mode** starts when `ADI_API_URL` is set (`ADI_API_KEY` is then required; the process exits without it). The tool list is fetched from `GET /v1/tools` and every call is forwarded to `POST /v1/tools/{name}?images=inline`. `ADI_PROJECT` is sent as the `x-adi-project` header (admin keys only).
- **HTTP mode** is stateless: each POST creates a server bound to the project of the API key, answers with JSON, and closes. There are no sessions and no server-initiated streams; `GET /mcp` returns 405. Rate limits of the REST API apply.

The launcher `apps/mcp-server/bin/adi-mcp.mjs` runs the TypeScript entry through `tsx`, so there is no build step. Run `pnpm install` in the repository once before connecting.

Alternative start command: `pnpm --silent --dir <repo> mcp`. Keep `--silent`: without it pnpm prints the script banner to stdout, which corrupts the stdio protocol stream. The `node` form avoids the issue and is used in all examples below.

The server writes logs to stderr only (`[adi-mcp] local mode, data in ...`).

Replace `<repo>` below with the absolute path of your checkout, for example `/home/you/adi` or `C:/Users/you/adi`. Use forward slashes on Windows.

## Hermes

Hermes connects to MCP servers listed under `mcp_servers` in its `config.yaml` (`~/.hermes/config.yaml`, or `%LOCALAPPDATA%\hermes\config.yaml` on Windows, or the active profile's config). Tools are registered as `mcp_<server>_<tool>`, so with the server name `adi` you get `mcp_adi_create_graphic`, `mcp_adi_inspect_design` and so on. Restart Hermes after changing the configuration.

Local stdio (recommended for a single machine):

```yaml
mcp_servers:
  adi:
    command: "node"
    args: ["<repo>/apps/mcp-server/bin/adi-mcp.mjs"]
    env:
      ADI_DATA_DIR: "/home/you/.adi"            # optional, this is the default location
      # ADI_CHROME_PATH: "/usr/bin/chromium"    # only if Chrome is not found automatically
      # OPENAI_API_KEY: "sk-..."                # optional AI providers, see providers.md
    timeout: 300
    connect_timeout: 120
```

Notes for Hermes:

- Hermes passes only a filtered environment to stdio servers. Anything ADI needs (data directory, Chrome path, provider keys) must be listed under `env`.
- `timeout: 300` leaves room for multi-screen UI renders. `connect_timeout: 120` covers the first start, when the embedded database is initialised.
- Windows example for `args`: `["C:/Users/you/adi/apps/mcp-server/bin/adi-mcp.mjs"]`.

Remote API through the stdio proxy:

```yaml
mcp_servers:
  adi:
    command: "node"
    args: ["<repo>/apps/mcp-server/bin/adi-mcp.mjs"]
    env:
      ADI_API_URL: "https://design.example.com"
      ADI_API_KEY: "adi_your_key"
    timeout: 300
```

Remote API over HTTP (no local checkout needed):

```yaml
mcp_servers:
  adi:
    url: "https://design.example.com/mcp"
    headers:
      Authorization: "Bearer adi_your_key"
    timeout: 300
```

For a local API started with `pnpm start:api` the URL is `http://localhost:8787/mcp`.

Then install the skills so Hermes knows how to use the tools well: see [skills.md](skills.md).

Quick check inside Hermes: ask "Call get_design_capabilities from the adi server and list the graphic types." A list starting with `instagram_post` confirms the connection.

## Claude Code

Local stdio:

```bash
claude mcp add adi -- node <repo>/apps/mcp-server/bin/adi-mcp.mjs
```

With environment variables:

```bash
claude mcp add adi --env ADI_DATA_DIR=/home/you/.adi -- node <repo>/apps/mcp-server/bin/adi-mcp.mjs
```

Remote over HTTP:

```bash
claude mcp add --transport http adi https://design.example.com/mcp --header "Authorization: Bearer adi_your_key"
```

Tools appear as `mcp__adi__create_graphic` and so on. Check with `claude mcp list`. Add `--scope project` to store the server in the project's `.mcp.json`.

## Cursor, Windsurf and other `mcp.json` clients

These clients read a JSON file with an `mcpServers` object (Cursor: `.cursor/mcp.json` in a project or `~/.cursor/mcp.json`; Windsurf: `~/.codeium/windsurf/mcp_config.json`).

Local stdio:

```json
{
  "mcpServers": {
    "adi": {
      "command": "node",
      "args": ["<repo>/apps/mcp-server/bin/adi-mcp.mjs"],
      "env": { "ADI_DATA_DIR": "/home/you/.adi" }
    }
  }
}
```

Remote proxy over stdio (works in every client that supports stdio):

```json
{
  "mcpServers": {
    "adi": {
      "command": "node",
      "args": ["<repo>/apps/mcp-server/bin/adi-mcp.mjs"],
      "env": { "ADI_API_URL": "https://design.example.com", "ADI_API_KEY": "adi_your_key" }
    }
  }
}
```

Remote over HTTP, for clients that support URL entries:

```json
{
  "mcpServers": {
    "adi": {
      "url": "https://design.example.com/mcp",
      "headers": { "Authorization": "Bearer adi_your_key" }
    }
  }
}
```

The key for the remote URL differs between clients and versions (Windsurf has used `serverUrl`). If the URL form is not accepted, use the stdio proxy form, which is client independent.

## OpenAI Agents SDK (Python)

Local stdio:

```python
import asyncio
from agents import Agent, Runner
from agents.mcp import MCPServerStdio

async def main():
    async with MCPServerStdio(
        name="adi",
        params={
            "command": "node",
            "args": ["<repo>/apps/mcp-server/bin/adi-mcp.mjs"],
            "env": {"ADI_DATA_DIR": "/home/you/.adi"},
        },
        client_session_timeout_seconds=300,
    ) as adi:
        agent = Agent(
            name="Designer",
            instructions="You design with the ADI tools. Create, look at the image, inspect_design, fix with edits, then export.",
            mcp_servers=[adi],
        )
        result = await Runner.run(agent, "Create an Instagram post announcing our spring sale, 30% off, brand Field & Co.")
        print(result.final_output)

asyncio.run(main())
```

Remote over Streamable HTTP:

```python
from agents.mcp import MCPServerStreamableHttp

adi = MCPServerStreamableHttp(
    name="adi",
    params={
        "url": "https://design.example.com/mcp",
        "headers": {"Authorization": "Bearer adi_your_key"},
    },
    client_session_timeout_seconds=300,
)
```

Use it in the same `async with` pattern. When `env` is given for a stdio server, include `PATH` if your SDK version does not inherit it.

## Any MCP client

Everything a client needs:

| | Local | Remote proxy | HTTP |
|---|---|---|---|
| Command | `node` | `node` | none |
| Arguments | `<repo>/apps/mcp-server/bin/adi-mcp.mjs` | same | none |
| Environment | optional `ADI_DATA_DIR`, `ADI_PROJECT`, `ADI_CHROME_PATH`, provider keys | `ADI_API_URL`, `ADI_API_KEY`, optional `ADI_PROJECT` | none |
| URL | none | none | `<api origin>/mcp` |
| Headers | none | none | `Authorization: Bearer <key>` (or `x-api-key`), optional `x-adi-project` for admin keys |

Raw HTTP check with curl:

```bash
curl -s http://localhost:8787/mcp \
  -H "Authorization: Bearer $ADI_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Agents without MCP: plain function calling over REST

For models and frameworks that only support function calling (for example Qwen through an OpenAI-compatible endpoint), the REST API offers the same tools:

1. `GET /v1/tools` returns every tool with a JSON Schema (`input_schema`).
2. Map each entry to a function definition.
3. When the model calls a function, `POST /v1/tools/{name}` with the arguments as the body.
4. Return `result` to the model as the function result. Add `?images=inline` to receive images as base64 if the model can see them.

```python
import json, os, requests
from openai import OpenAI

ADI = "http://localhost:8787"
H = {"Authorization": f"Bearer {os.environ['ADI_KEY']}", "Content-Type": "application/json"}

catalog = requests.get(f"{ADI}/v1/tools", headers=H).json()["tools"]
tools = [{"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["input_schema"]}} for t in catalog]

client = OpenAI(base_url=os.environ["LLM_BASE_URL"], api_key=os.environ["LLM_API_KEY"])  # any OpenAI-compatible endpoint
messages = [
    {"role": "system", "content": "You design with the ADI tools. Create, inspect_design, fix with edits, then export_design."},
    {"role": "user", "content": "Make a LinkedIn post announcing our new Berlin office. Brand: Harbor."},
]
while True:
    reply = client.chat.completions.create(model=os.environ["LLM_MODEL"], messages=messages, tools=tools).choices[0].message
    messages.append(reply)
    if not reply.tool_calls:
        print(reply.content)
        break
    for call in reply.tool_calls:
        r = requests.post(f"{ADI}/v1/tools/{call.function.name}", headers=H, data=call.function.arguments).json()
        payload = r["result"] if r["ok"] else {"error": r["error"]}
        messages.append({"role": "tool", "tool_call_id": call.id, "content": json.dumps(payload)})
```

Some providers limit the number of functions per request. Filter `catalog` by `group` (`graphic`, `ui`, `general`) or by name when you need a smaller set. The REST API is documented in [api.md](api.md).

## What a tool call returns

A successful call has three parts:

```json
{
  "content": [
    { "type": "text", "text": "{ \"design_id\": \"dsn_k3j2h1g0f9\", ... }" },
    { "type": "image", "data": "<base64>", "mimeType": "image/png" }
  ],
  "structuredContent": { "design_id": "dsn_k3j2h1g0f9", "...": "..." }
}
```

- `content[0]` is the result as pretty-printed JSON text. `structuredContent` is the same object for clients that support structured results.
- Image items follow, one per rendered view (for graphics, at most the first four artboards). Graphics come as PNG scaled to at most 1024 px on the long side. UI screenshots come as JPEG at most 1100 px wide and 7000 px high. The all-screens board of a mobile app comes as a JPEG of at most 1800 px.
- A larger copy is stored as an asset: graphics previews at up to 1600 px on the long side, UI screenshots at full size. Use `export_design` for full resolution output. Each entry in `previews` (or `screenshots`) has `asset_id`, size, and a location: `path` (local storage) and/or `url` (a signed link valid for 7 days, when the server has a public URL).

Typical result of a create or edit tool:

| Field | Meaning |
|---|---|
| `design_id`, `name`, `kind`, `type`, `version` | Identity and current version of the design |
| `theme` | Name, light or dark, main colours, fonts, radius |
| `layout`, `artboards[]` | Graphics: recipe used, and each artboard with `artboard_id`, name, size, element count |
| `platform`, `screens[]` | UI: each screen with `screen_id`, name, layout and `blocks[]` (`block_id`, `type`, `variant`) |
| `previews[]` | Stored renders (see above) |
| `export_formats` | Formats valid for `export_design` on this design |
| `notes` | What the engine assumed or could not do (engine-written copy, stand-in brand, missing provider, missing Chrome) |
| `next_steps` | Suggested follow-up tools |
| `task_id` | The task record of this call |

## Errors

Tool failures are returned as results with `isError: true`, not as protocol errors, so the agent can read them and recover:

```json
{
  "isError": true,
  "content": [ { "type": "text", "text": "{ \"error\": { ... } }" } ],
  "structuredContent": {
    "error": {
      "code": "invalid_input",
      "message": "Invalid input for create_graphic: unknown parameter(s): colour.",
      "hint": "Accepted parameters: type, dimensions, description, name, content, style, theme, palette, fonts, dark, design_system_id, reference_asset_id, layout, image_asset_id, generate_image, seed, async."
    }
  }
}
```

| code | Meaning |
|---|---|
| `invalid_input` | Arguments failed validation, or an operation is not valid. The `hint` lists what is accepted. |
| `not_found` | Unknown design, element, block, artboard, screen, asset, task or tool. The `hint` usually lists known ids. |
| `unauthorized`, `forbidden` | Missing or wrong API key, project not allowed, local paths disabled, private URL blocked. |
| `rate_limited` | Too many requests for this API key (HTTP modes). |
| `payload_too_large` | Upload over the size limit, or a render over 40 megapixels. |
| `unsupported` | File type not accepted. |
| `conflict` | The request conflicts with existing state. |
| `provider_unavailable` | Chrome not found for a UI render, or an AI provider call failed. |
| `render_failed` | The renderer failed. Retry once. |
| `cancelled` | The task was cancelled. |
| `internal` | Unexpected error. |

Failed edit calls change nothing: operation lists are applied atomically.

## Long-running calls and tasks

Every tool call that is not read-only is recorded as a task (also in local mode). Tools marked "Async" in the reference accept `async: true`:

1. The call returns at once with `{ "task_id": "tsk_...", "status": "queued", "poll_with": "get_task_status" }`.
2. `get_task_status` returns `status` (`queued`, `running`, `succeeded`, `failed`, `cancelled`), `progress` from 0 to 1, an optional `message`, and when finished `result` (the same data the direct call returns) or `error`.
3. Task results carry no images. Call `render_design` with the `design_id` to see the outcome.
4. `cancel_task` stops a queued or running task.

Background tasks run in a queue inside the server process, two at a time by default (`ADI_TASK_CONCURRENCY`). Tasks that were queued or running when the process stopped are marked failed at the next start. In HTTP deployments, task progress is also available as Server-Sent Events (see [api.md](api.md)).

Most calls finish in a few seconds, so `async` is optional. It is useful when the client has a short tool timeout, or for large jobs such as six-artboard sets and ten-screen mobile apps.

## Tool reference

Generated from the zod shapes in `packages/design-engine/src/tools-*.ts` (41 tools). Schemas are strict: unknown parameters are rejected with `invalid_input`. "Async" means the tool accepts `async: true` and can run as a background task. Read-only tools are not recorded as tasks.

### Graphic tools

| Tool | Purpose | Async | Read-only |
|---|---|---|---|
| [`create_graphic`](#create_graphic) | Create a professional, fully editable graphic from a brief and get a rendered preview back. | yes | no |
| [`create_social_media_design`](#create_social_media_design) | Create a social media graphic sized correctly for one or several platforms. | yes | no |
| [`create_advertisement`](#create_advertisement) | Create a display or social advertisement. | yes | no |
| [`create_poster`](#create_poster) | Create a print-proportioned poster with bold typographic hierarchy. | yes | no |
| [`create_banner`](#create_banner) | Create a wide banner (website hero, profile header, email header, leaderboard). | yes | no |
| [`create_presentation_slide`](#create_presentation_slide) | Create a 16:9 presentation slide. | yes | no |
| [`create_logo`](#create_logo) | Create a logo system for a brand name: primary lockup, reversed lockup, stacked lockup and an app-icon mark, all as editable vectors. | yes | no |
| [`create_illustration`](#create_illustration) | Create an illustration. | yes | no |
| [`edit_graphic`](#edit_graphic) | Change individual elements of a graphic without regenerating it. | no | no |
| [`resize_design`](#resize_design) | Resize a graphic to new dimensions or a platform preset. | no | no |
| [`remove_image_background`](#remove_image_background) | Remove the background from an image and store the result as a transparent PNG asset. | yes | no |
| [`inspect_graphic`](#inspect_graphic) | Check a graphic for design problems: text outside the artboard, overflowing text boxes, low contrast against the actual rendered background, overlapping text, near-miss alignment, tight margins, tiny type, weak hierarchy, too many fonts, missing images and off-theme colours. | no | no |
| [`generate_design_variations`](#generate_design_variations) | Create several alternative versions of an existing design, each saved as its own design with a preview. | yes | no |

### UI tools

| Tool | Purpose | Async | Read-only |
|---|---|---|---|
| [`create_ui_design`](#create_ui_design) | Create a complete user-interface design from a brief and get a rendered screenshot back. | yes | no |
| [`create_landing_page`](#create_landing_page) | Create a responsive marketing landing page. | yes | no |
| [`create_website_design`](#create_website_design) | Create a website home page for a given category: saas, ecommerce, portfolio or marketing. | yes | no |
| [`create_dashboard_design`](#create_dashboard_design) | Create a responsive application dashboard: sidebar navigation, top bar, KPI cards, charts, tables and activity feeds. | yes | no |
| [`create_mobile_app_design`](#create_mobile_app_design) | Create a multi-screen mobile app design (390x844 frames) in which every screen shares the same design system: colours, type, components and tab bar. | yes | no |
| [`create_ui_component`](#create_ui_component) | Create a single reusable UI component as its own design. | yes | no |
| [`edit_ui_component`](#edit_ui_component) | Change parts of a UI design (any block on any screen, or the theme) without regenerating it. | no | no |
| [`create_design_system`](#create_design_system) | Create a reusable design system (colour roles and tonal scales, type pairing and scale, spacing, radii, shadows) and save it. | yes | no |
| [`generate_design_tokens`](#generate_design_tokens) | Generate design tokens (colours with tonal scales, typography, spacing, radii, shadows, breakpoints) from a design, a saved design system, or a style description. | no | yes |
| [`generate_component_variations`](#generate_component_variations) | Generate alternative versions of a UI component or section: different structural variants where the block has them (hero: split/centered/editorial, features: grid/bento/rows, testimonials: cards/spotlight) and different art directions. | yes | no |
| [`inspect_ui_design`](#inspect_ui_design) | Render a UI design in a real browser at desktop, tablet and mobile widths and report problems: horizontal overflow, clipped text, WCAG contrast failures, text that is too small, undersized tap targets, missing alt text, heading structure and empty blocks. | no | no |

### General tools

| Tool | Purpose | Async | Read-only |
|---|---|---|---|
| [`get_design`](#get_design) | Read a design. | no | yes |
| [`list_designs`](#list_designs) | List designs in the current project, newest first. | no | yes |
| [`update_design`](#update_design) | Document-level changes: rename, re-theme (works for graphics and UI), undo / redo, restore an earlier version, or replace the whole document with edited JSON. | no | no |
| [`duplicate_design`](#duplicate_design) | Copy a design (its current version) into a new, independent design. | no | no |
| [`delete_design`](#delete_design) | Delete a design from the project. | no | no |
| [`create_artboard`](#create_artboard) | Add an artboard to a graphic design: blank (then fill it with edit_graphic add_element), or a copy of an existing artboard adapted to a new size (copy_from). | no | no |
| [`render_design`](#render_design) | Render the current version of a design and return the image(s) so you can look at it. | yes | no |
| [`take_design_screenshot`](#take_design_screenshot) | Screenshot a design at one or more viewport sizes in a real browser. | yes | no |
| [`inspect_design`](#inspect_design) | Quality-check any design and get machine-readable issues with ids and suggested corrections. | no | no |
| [`export_design`](#export_design) | Export a design to a real file and get a download URL / local path. | yes | no |
| [`import_asset`](#import_asset) | Add an image to the project asset library from a public URL, base64 data, or (local servers only) a file path. | yes | no |
| [`search_assets`](#search_assets) | Search what you can design with. | no | yes |
| [`get_task_status`](#get_task_status) | Check a background task started with async=true (or any past tool call). | no | yes |
| [`cancel_task`](#cancel_task) | Cancel a queued or running background task. | no | yes |
| [`analyze_design_reference`](#analyze_design_reference) | Analyse a screenshot or design image and extract its visual characteristics: dominant palette, light/dark scheme, saturation, contrast and density, plus the closest built-in themes and a suggested theme you can reuse. | yes | no |
| [`generate_color_palette`](#generate_color_palette) | Generate a harmonious palette and tonal scales (50-950) from one seed colour, with WCAG contrast figures. | no | yes |
| [`get_design_capabilities`](#get_design_capabilities) | Discover everything this design engine can do: graphic types and sizes, layout recipes, illustration styles, logo concepts, UI types, UI block catalog, built-in themes, fonts, export formats, rendering availability and configured AI providers. | no | yes |

### Parameters by tool

#### create_graphic

Create a professional, fully editable graphic from a brief and get a rendered preview back. The engine chooses palette, typography and layout from `style`, typesets your `content`, and returns a design_id plus a PNG preview. Types: instagram_post, instagram_square, instagram_story, facebook_post, twitter_post, linkedin_post, youtube_thumbnail, pinterest_pin, og_image, advertisement, poster, banner, leaderboard, presentation_slide, illustration, custom. For logos use create_logo.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `type` | string | no | Graphic type preset (sets the canvas size). Default instagram_post. Use "custom" with dimensions for anything else. |
| `dimensions` | object {width, height} | no | Canvas size in pixels. |
| `description` | string (max 2000) | yes | What to design, in natural language. Mention the brand, purpose and audience. |
| `name` | string (max 120) | no | Name for the design document. |
| `content` | object {headline?, subheadline?, body?, eyebrow?, cta?, brand?, footer?, stat?, bullets?, date?, url?} | no | Exact words to typeset. Anything omitted is written by the engine (or by the configured LLM). For best results always pass at least headline. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `layout` | string | no | Force a layout recipe: bold-type (Oversized headline anchored bottom-left with brand row and CTA.) editorial (Centred, framed, quiet typographic layout.) split (Visual panel (image or procedural art) beside a text panel.) photo (Full-bleed image or art with scrim and overlaid text.) geometric (Large cropped primitives with left-aligned type.) glow (Dark, centred layout with blurred colour fields and grain.) stat (One giant number or offer with supporting headline.) wide (Horizontal banner: text, CTA and an art end-cap.) slide (Presentation slide: title, bullets and a visual or stat panel.) Omit to let the engine choose. |
| `image_asset_id` | string | no | Asset id (from import_asset) of a photo/illustration to feature. |
| `generate_image` | boolean | no | Generate imagery with the configured image provider and compose it into the layout. Falls back to native vector art if no provider is configured. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_social_media_design

Create a social media graphic sized correctly for one or several platforms. Passing several platforms produces one design with an artboard per platform that share copy, theme and art direction (a ready-made campaign set).

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `platform` | `instagram_post`, `instagram_square`, `instagram_story`, `facebook_post`, `twitter_post`, `linkedin_post`, `youtube_thumbnail`, `pinterest_pin`, `og_image` | no | Target platform/format. Default instagram_post. |
| `platforms` | array of `instagram_post`, `instagram_square`, `instagram_story`, `facebook_post`, `twitter_post`, `linkedin_post`, `youtube_thumbnail`, `pinterest_pin`, `og_image` (max 6) | no | Several formats at once (overrides platform). |
| `description` | string (max 2000) | yes | What to design, in natural language. Mention the brand, purpose and audience. |
| `name` | string (max 120) | no | Name for the design document. |
| `content` | object {headline?, subheadline?, body?, eyebrow?, cta?, brand?, footer?, stat?, bullets?, date?, url?} | no | Exact words to typeset. Anything omitted is written by the engine (or by the configured LLM). For best results always pass at least headline. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `layout` | string | no | Force a layout recipe: bold-type (Oversized headline anchored bottom-left with brand row and CTA.) editorial (Centred, framed, quiet typographic layout.) split (Visual panel (image or procedural art) beside a text panel.) photo (Full-bleed image or art with scrim and overlaid text.) geometric (Large cropped primitives with left-aligned type.) glow (Dark, centred layout with blurred colour fields and grain.) stat (One giant number or offer with supporting headline.) wide (Horizontal banner: text, CTA and an art end-cap.) slide (Presentation slide: title, bullets and a visual or stat panel.) Omit to let the engine choose. |
| `image_asset_id` | string | no | Asset id (from import_asset) of a photo/illustration to feature. |
| `generate_image` | boolean | no | Generate imagery with the configured image provider and compose it into the layout. Falls back to native vector art if no provider is configured. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_advertisement

Create a display or social advertisement. Pass `offer` (e.g. "40% OFF") to make the offer the hero of the layout. Several `formats` produce a matched ad set in one design.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `format` | `social_feed`, `square`, `story`, `leaderboard`, `medium_rectangle`, `skyscraper`, `billboard` | no | Ad format. Default social_feed (1200x628). |
| `formats` | array of `social_feed`, `square`, `story`, `leaderboard`, `medium_rectangle`, `skyscraper`, `billboard` (max 6) | no | Several ad formats at once (overrides `format`); one artboard per format. |
| `offer` | string (max 24) | no | Short offer or number to feature, e.g. "50% OFF", "$9/mo". |
| `description` | string (max 2000) | yes | What to design, in natural language. Mention the brand, purpose and audience. |
| `name` | string (max 120) | no | Name for the design document. |
| `content` | object {headline?, subheadline?, body?, eyebrow?, cta?, brand?, footer?, stat?, bullets?, date?, url?} | no | Exact words to typeset. Anything omitted is written by the engine (or by the configured LLM). For best results always pass at least headline. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `layout` | string | no | Force a layout recipe: bold-type (Oversized headline anchored bottom-left with brand row and CTA.) editorial (Centred, framed, quiet typographic layout.) split (Visual panel (image or procedural art) beside a text panel.) photo (Full-bleed image or art with scrim and overlaid text.) geometric (Large cropped primitives with left-aligned type.) glow (Dark, centred layout with blurred colour fields and grain.) stat (One giant number or offer with supporting headline.) wide (Horizontal banner: text, CTA and an art end-cap.) slide (Presentation slide: title, bullets and a visual or stat panel.) Omit to let the engine choose. |
| `image_asset_id` | string | no | Asset id (from import_asset) of a photo/illustration to feature. |
| `generate_image` | boolean | no | Generate imagery with the configured image provider and compose it into the layout. Falls back to native vector art if no provider is configured. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_poster

Create a print-proportioned poster with bold typographic hierarchy.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `size` | `18x24`, `24x36`, `a4`, `a3`, `square`, `landscape` | no | Poster proportion. Default 18x24. |
| `dimensions` | object {width, height} | no | Canvas size in pixels. |
| `description` | string (max 2000) | yes | What to design, in natural language. Mention the brand, purpose and audience. |
| `name` | string (max 120) | no | Name for the design document. |
| `content` | object {headline?, subheadline?, body?, eyebrow?, cta?, brand?, footer?, stat?, bullets?, date?, url?} | no | Exact words to typeset. Anything omitted is written by the engine (or by the configured LLM). For best results always pass at least headline. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `layout` | string | no | Force a layout recipe: bold-type (Oversized headline anchored bottom-left with brand row and CTA.) editorial (Centred, framed, quiet typographic layout.) split (Visual panel (image or procedural art) beside a text panel.) photo (Full-bleed image or art with scrim and overlaid text.) geometric (Large cropped primitives with left-aligned type.) glow (Dark, centred layout with blurred colour fields and grain.) stat (One giant number or offer with supporting headline.) wide (Horizontal banner: text, CTA and an art end-cap.) slide (Presentation slide: title, bullets and a visual or stat panel.) Omit to let the engine choose. |
| `image_asset_id` | string | no | Asset id (from import_asset) of a photo/illustration to feature. |
| `generate_image` | boolean | no | Generate imagery with the configured image provider and compose it into the layout. Falls back to native vector art if no provider is configured. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_banner

Create a wide banner (website hero, profile header, email header, leaderboard). The layout adapts to very wide aspect ratios.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `usage` | `web_hero`, `twitter_header`, `linkedin_cover`, `youtube_channel`, `email_header`, `leaderboard` | no | Where the banner is used (sets the size). Default twitter_header 1500x500. |
| `dimensions` | object {width, height} | no | Canvas size in pixels. |
| `description` | string (max 2000) | yes | What to design, in natural language. Mention the brand, purpose and audience. |
| `name` | string (max 120) | no | Name for the design document. |
| `content` | object {headline?, subheadline?, body?, eyebrow?, cta?, brand?, footer?, stat?, bullets?, date?, url?} | no | Exact words to typeset. Anything omitted is written by the engine (or by the configured LLM). For best results always pass at least headline. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `layout` | string | no | Force a layout recipe: bold-type (Oversized headline anchored bottom-left with brand row and CTA.) editorial (Centred, framed, quiet typographic layout.) split (Visual panel (image or procedural art) beside a text panel.) photo (Full-bleed image or art with scrim and overlaid text.) geometric (Large cropped primitives with left-aligned type.) glow (Dark, centred layout with blurred colour fields and grain.) stat (One giant number or offer with supporting headline.) wide (Horizontal banner: text, CTA and an art end-cap.) slide (Presentation slide: title, bullets and a visual or stat panel.) Omit to let the engine choose. |
| `image_asset_id` | string | no | Asset id (from import_asset) of a photo/illustration to feature. |
| `generate_image` | boolean | no | Generate imagery with the configured image provider and compose it into the layout. Falls back to native vector art if no provider is configured. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_presentation_slide

Create a 16:9 presentation slide. With only a title it becomes a title slide; with bullets/body it becomes a content slide with a visual or stat panel. Pass `slides` to build a multi-slide deck in one design (one artboard per slide, shared theme).

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `title` | string (max 200) | no | Slide title. |
| `subtitle` | string (max 400) | no | Line under the title. |
| `bullets` | array of string (max 200) (max 7) | no | Bullet points (max 7). |
| `body` | string (max 1200) | no | Paragraph text. |
| `stat` | string (max 24) | no | Big number for the side panel, e.g. "38%". |
| `section` | string (max 80) | no | Small label above the title. |
| `brand` | string (max 60) | no | Brand name shown on the slides. |
| `footer` | string (max 120) | no | Footer line. Multi-slide decks default to "n / total". |
| `slides` | array of object {title, subtitle?, bullets?, body?, stat?, section?} (max 20) | no | Multiple slides (overrides the single-slide fields). |
| `description` | string (max 2000) | no | Topic / context of the presentation (used for theme and art direction). |
| `name` | string (max 120) | no | Name for the design document. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `image_asset_id` | string | no | Asset id (from import_asset) of a photo/illustration to feature. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_logo

Create a logo system for a brand name: primary lockup, reversed lockup, stacked lockup and an app-icon mark, all as editable vectors. Concepts: monogram, overlap, bars, arcs, pinwheel, prism, orbit, wordmark. Use generate_design_variations to explore alternatives.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `name` | string (max 40) | yes | Brand name to typeset. |
| `tagline` | string (max 80) | no | Tagline set under the wordmark. |
| `description` | string (max 1000) | no | What the brand does and how it should feel. |
| `concept` | `monogram`, `overlap`, `bars`, `arcs`, `pinwheel`, `prism`, `orbit`, `wordmark` | no | Symbol concept. Omit to let the engine pick. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_illustration

Create an illustration. By default this produces native, editable vector art in one of these styles: bauhaus, mesh, landscape, orbits, waves, blobs, rays, stack (chosen from your description). With generate_image=true and an image provider configured, a generated raster image is placed on the artboard instead.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `description` | string (max 2000) | yes | Subject and mood of the illustration. |
| `art_style` | `bauhaus`, `mesh`, `landscape`, `orbits`, `waves`, `blobs`, `rays`, `stack` | no | Force a native vector style. |
| `dimensions` | object {width, height} | no | Canvas size in pixels. |
| `name` | string (max 120) | no | Name for the design. |
| `generate_image` | boolean | no | Use the configured image provider instead of native vector art. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### edit_graphic

Change individual elements of a graphic without regenerating it. Saves a new version and returns an updated preview.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `operations` | array of object {op} (max 200) | no | Ordered edit operations (see tool description). |
| `content` | object {headline?, subheadline?, body?, eyebrow?, cta?, brand?, footer?, stat?, bullets?, date?, url?} | no | Replace text by role across all artboards. |
| `background` | hex colour string or object {type} | no | New background fill for every artboard. |
| `theme` | object {style?, theme?, palette?, fonts?, dark?} | no | Re-skin the design: colours and fonts that came from the old theme are remapped. |
| `render` | boolean | no | Return an updated preview (default true). |

#### resize_design

Resize a graphic to new dimensions or a platform preset. mode="auto" re-composes the layout for the new aspect ratio when the design has not been hand-edited (best quality) and otherwise scales it proportionally. Set as_new_artboard=true to keep the original and add the new size alongside it.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `type` | string | no | Preset to resize to: instagram_post, instagram_square, instagram_story, facebook_post, twitter_post, linkedin_post, youtube_thumbnail, pinterest_pin, og_image, advertisement, poster, banner, leaderboard, presentation_slide, illustration, logo, custom. |
| `width` | integer 16 to 10000 | no | Width in pixels. |
| `height` | integer 16 to 10000 | no | Height in pixels. |
| `mode` | `auto`, `recompose`, `scale`, `crop` | no | `auto` (default): recompose when the design is unedited and came from a layout recipe, otherwise scale. `recompose`: force re-layout. `scale`: proportional scale. `crop`: change the frame only. |
| `artboard_id` | string | no | Artboard to resize. Default: the first. |
| `as_new_artboard` | boolean | no | Keep the source artboard and add the resized one next to it. |

#### remove_image_background

Remove the background from an image and store the result as a transparent PNG asset. Uses a native edge-connected colour-key algorithm: reliable for product shots, logos and illustrations on plain or softly graded backgrounds; busy photographic backgrounds will leave residue. Returns the new asset id for use in image elements.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `asset_id` | string | no | Id of an existing asset (`ast_...`). |
| `url` | string (URL) | no | Public http(s) URL of the image. |
| `data_base64` | string | no | Base64 file content (a data: URL prefix is accepted). |
| `tolerance` | number 0.01 to 0.6 | no | How different from the background a pixel must be to survive (0.01 strict - 0.6 aggressive). Default 0.12. |
| `feather` | number 0 to 8 | no | Edge softening radius in px. |
| `name` | string (max 120) | no | Name for the cutout asset. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### inspect_graphic

Check a graphic for design problems: text outside the artboard, overflowing text boxes, low contrast against the actual rendered background, overlapping text, near-miss alignment, tight margins, tiny type, weak hierarchy, too many fonts, missing images and off-theme colours. Returns machine-readable issues with element ids and ready-to-apply `fix` operations. Set auto_fix=true to apply every available fix and re-inspect.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `artboard_id` | string | no | Artboard id (`ab_...`). Default: the first artboard. |
| `auto_fix` | boolean | no | Apply all suggested fixes, save a new version, and return the re-inspection. |

#### generate_design_variations

Create several alternative versions of an existing design, each saved as its own design with a preview. vary="layout" keeps the theme and changes composition; "theme" keeps the layout and changes art direction; "both" changes both. Works for graphics, logos (different symbol concepts) and UI designs (different section variants and themes). Copy stays the same.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `count` | integer 2 to 6 | no | Default 3. |
| `vary` | `layout`, `theme`, `both` | no | Default both. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_ui_design

Create a complete user-interface design from a brief and get a rendered screenshot back. `type` selects what is built: landing_page (Landing page), saas_website (SaaS website), marketing_website (Marketing website), ecommerce_website (E-commerce website), portfolio_website (Portfolio website), dashboard (Dashboard), admin_dashboard (Admin dashboard), analytics_dashboard (Analytics dashboard), web_app (Web application), mobile_app (Mobile application). Web designs are responsive React + Tailwind under the hood; mobile_app produces multiple connected screens sharing one design system. Returns design_id, screen/block ids for editing, previews and export formats.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `type` | string | no | UI type. Default landing_page. |
| `sections` | array of string (max 16) | no | Web only: ordered sections. Available: nav, hero, logos, features, steps, stats, testimonials, pricing, faq, cta, products, gallery, content, footer. |
| `screens` | array of string or object {name, blocks?} (max 16) | no | Mobile only: screen names (e.g. onboarding, login, home, transactions, cards, transfer, profile, settings) or full specs with blocks. |
| `platform` | `web`, `ios`, `android` | no | Target platform. |
| `responsive` | boolean | no | Web designs are always responsive; this flag controls whether inspection checks tablet and mobile viewports (default true). |
| `description` | string (max 2000) | yes | What to design: product, audience and purpose. |
| `name` | string (max 120) | no | Name for the new design or asset. |
| `brand` | string (max 60) | no | Product / company name shown in the UI. |
| `content` | object | no | Exact copy/data per section, keyed by section type, e.g. {"hero":{"headline":"...","text":"...","primary":{"label":"Start free"}},"pricing":{"tiers":[...]}}. Omitted sections get engine-written copy for the detected domain. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_landing_page

Create a responsive marketing landing page. Default sections: nav, hero, logos, features, steps, testimonials, pricing, faq, cta, footer. Available sections: nav, hero, logos, features, steps, stats, testimonials, pricing, faq, cta, products, gallery, content, footer.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `sections` | array of string (max 16) | no | Ordered web section types. Omit for the default set of the type. |
| `description` | string (max 2000) | yes | What to design: product, audience and purpose. |
| `name` | string (max 120) | no | Name for the new design or asset. |
| `brand` | string (max 60) | no | Product / company name shown in the UI. |
| `content` | object | no | Exact copy/data per section, keyed by section type, e.g. {"hero":{"headline":"...","text":"...","primary":{"label":"Start free"}},"pricing":{"tiers":[...]}}. Omitted sections get engine-written copy for the detected domain. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_website_design

Create a website home page for a given category: saas, ecommerce, portfolio or marketing. Each category has its own section set, copy and imagery treatment.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `category` | `saas`, `ecommerce`, `portfolio`, `marketing` | no | Website category. Default marketing. |
| `sections` | array of string (max 16) | no | Ordered web section types. Omit for the default set of the type. |
| `description` | string (max 2000) | yes | What to design: product, audience and purpose. |
| `name` | string (max 120) | no | Name for the new design or asset. |
| `brand` | string (max 60) | no | Product / company name shown in the UI. |
| `content` | object | no | Exact copy/data per section, keyed by section type, e.g. {"hero":{"headline":"...","text":"...","primary":{"label":"Start free"}},"pricing":{"tiers":[...]}}. Omitted sections get engine-written copy for the detected domain. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_dashboard_design

Create a responsive application dashboard: sidebar navigation, top bar, KPI cards, charts, tables and activity feeds. The data domain (analytics, finance, commerce) is inferred from the description. Override any block via content, e.g. {"shell":{"title":"...","nav":[...]},"d.kpis":{"items":[...]}}.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `variant` | `analytics`, `admin`, `web_app` | no | Dashboard flavour. Default `admin`. |
| `description` | string (max 2000) | yes | What to design: product, audience and purpose. |
| `name` | string (max 120) | no | Name for the new design or asset. |
| `brand` | string (max 60) | no | Product / company name shown in the UI. |
| `content` | object | no | Exact copy/data per section, keyed by section type, e.g. {"hero":{"headline":"...","text":"...","primary":{"label":"Start free"}},"pricing":{"tiers":[...]}}. Omitted sections get engine-written copy for the detected domain. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_mobile_app_design

Create a multi-screen mobile app design (390x844 frames) in which every screen shares the same design system: colours, type, components and tab bar. Domains with full screen sets: banking/finance, e-commerce, social, health/fitness, plus a general set. Default screens depend on the domain (banking: onboarding, login, register, home, transactions, transaction_detail, cards, transfer, profile, settings). The preview shows all screens side by side. Mobile blocks: m.header, m.onboarding, m.form, m.balance, m.actions, m.list, m.card, m.chart, m.detail, m.keypad, m.profile, m.settings, m.search, m.chips, m.products, m.feed, m.stats, m.banner, m.button.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `screens` | array of string or object {name, blocks?} (max 16) | no | Screen names or full specs. Omit for the domain default set. |
| `platform` | `ios`, `android` | no | Default ios. |
| `description` | string (max 2000) | yes | What to design: product, audience and purpose. |
| `name` | string (max 120) | no | Name for the new design or asset. |
| `brand` | string (max 60) | no | Product / company name shown in the UI. |
| `content` | object | no | Exact copy/data per section, keyed by section type, e.g. {"hero":{"headline":"...","text":"...","primary":{"label":"Start free"}},"pricing":{"tiers":[...]}}. Omitted sections get engine-written copy for the detected domain. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### create_ui_component

Create a single reusable UI component as its own design. Either name a built-in block via `component` (nav, hero, logos, features, steps, stats, testimonials, pricing, faq, cta, products, gallery, content, footer, d.kpis, d.chart, d.donut, d.table, d.activity, d.progress, m.header, m.onboarding, m.form, m.balance, m.actions, m.list, m.card, m.chart, m.detail, m.keypad, m.profile, m.settings, m.search, m.chips, m.products, m.feed, m.stats, m.banner, m.button, custom) and override its `props`, or describe it and let the engine match one, or build something bespoke with `tree`: a safe element tree of {tag, className (Tailwind classes; theme utilities: bg-bg, bg-surface, bg-surface2, text-ink, text-muted, border-line, bg-brand, text-on-brand, bg-accent, rounded-ui, rounded-ui-lg, rounded-pill, shadow-soft, display), text, icon, href, children}. No executable code is accepted.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `description` | string (max 2000) | no | Describes the component; the engine matches a built-in block from the wording. |
| `component` | string | no | Block type to build (see the block catalog). |
| `props` | object | no | Props merged over the block defaults. |
| `tree` | object | no | Safe element tree `{tag, className, text, icon, href, src, alt, children}` for a bespoke component. |
| `name` | string (max 120) | no | Name for the new design or asset. |
| `brand` | string (max 60) | no | Product or company name shown in the design. |
| `platform` | `web`, `ios`, `android` | no | Target platform. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `design_system_id` | string | no | Use a saved design system (from create_design_system) so this design matches others. |
| `reference_asset_id` | string | no | Asset id of a screenshot/design to take visual inspiration (palette, tone) from. |
| `seed` | integer | no | Seed for deterministic output. Same inputs + seed = same design. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### edit_ui_component

Change parts of a UI design (any block on any screen, or the theme) without regenerating it. Saves a new version and returns an updated screenshot.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `operations` | array of object {op} (max 200) | yes | Ordered edit operations (see the tool description and the operation reference). |
| `screen_id` | string | no | Screen to show in the returned preview. |
| `render` | boolean | no | Return an updated preview image (default true). |

#### create_design_system

Create a reusable design system (colour roles and tonal scales, type pairing and scale, spacing, radii, shadows) and save it. Pass its design_system_id to any create_* tool so graphics and interfaces stay visually consistent. Build it from a style description, brand colours, an existing design (from_design_id) or a reference image (reference_asset_id). Returns tokens and a rendered style guide.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `name` | string (max 80) | yes | Name of the design system. |
| `description` | string (max 1000) | no | Optional context for the style guide. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `radius` | number 0 to 40 | no | Base corner radius in px. |
| `colors` | object | no | Override individual colour roles: bg, surface, surface2, ink, muted, line, brand, accent. |
| `from_design_id` | string | no | Copy the theme of this existing design. |
| `reference_asset_id` | string | no | Asset id of a reference image to derive palette and tone from. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### generate_design_tokens

Generate design tokens (colours with tonal scales, typography, spacing, radii, shadows, breakpoints) from a design, a saved design system, or a style description. Formats: json (W3C DTCG, works with Tokens Studio / Style Dictionary), css (custom properties), tailwind (Tailwind v4 @theme), raw.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | no | Take the theme from this design. |
| `design_system_id` | string | no | Id of a saved design system (`dsy_...`). |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `theme` | string | no | Force a built-in theme by name (see get_design_capabilities). |
| `palette` | array of hex colour string (max 4) | no | Brand colours, most important first: [brand, accent, background]. |
| `fonts` | object {display?, body?} | no | Font family names from get_design_capabilities. |
| `dark` | boolean | no | Force a dark (true) or light (false) scheme. |
| `format` | `json`, `css`, `tailwind`, `raw`, `all` | no | Default all. |

#### generate_component_variations

Generate alternative versions of a UI component or section: different structural variants where the block has them (hero: split/centered/editorial, features: grid/bento/rows, testimonials: cards/spotlight) and different art directions. Start from an existing design_id (optionally a block_id inside it) or from a component name. Each variation is saved as its own design.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | no | Id of the design (`dsn_...`). |
| `block_id` | string | no | Block id (`blk_...`) inside `design_id`. |
| `component` | string | no | Block type to vary when no `design_id` is given. |
| `description` | string (max 2000) | no | Describes the component (used to match a block and pick themes). |
| `props` | object | no | Props merged over the source block props. |
| `count` | integer 2 to 6 | no | Default 3. |
| `vary` | `structure`, `theme`, `both` | no | Default both. |
| `style` | string (max 200) | no | Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### inspect_ui_design

Render a UI design in a real browser at desktop, tablet and mobile widths and report problems: horizontal overflow, clipped text, WCAG contrast failures, text that is too small, undersized tap targets, missing alt text, heading structure and empty blocks. Issues reference block ids so they can be fixed with edit_ui_component.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `screen_id` | string | no | Screen id (`scr_...`) or screen name. Default: the first screen. |
| `viewports` | array of `desktop`, `laptop`, `tablet`, `mobile` or object {width, height, name?} (max 6) | no | Viewport names (`desktop`, `laptop`, `tablet`, `mobile`) or `{width, height, name?}` objects. Default: desktop, tablet and mobile for web; mobile for app screens. |

#### get_design

Read a design. detail="summary" returns theme, artboards/screens and version; "outline" adds every element (id, role, box, key props) or every block (id, type, props preview) so you know what to target in edits; "full" returns the complete editable JSON document.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `detail` | `summary`, `outline`, `full` | no | Default outline. |
| `include_preview` | boolean | no | Also render and return a preview image. |

#### list_designs

List designs in the current project, newest first.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `kind` | `graphic`, `ui` | no | Only graphics or only UI designs. |
| `query` | string (max 100) | no | Filter by name or type. |
| `limit` | integer 1 to 200 | no | Maximum number of results. |
| `offset` | integer >= 0 | no | Number of results to skip. |

#### update_design

Document-level changes: rename, re-theme (works for graphics and UI), undo / redo, restore an earlier version, or replace the whole document with edited JSON. For element-level changes use edit_graphic or edit_ui_component.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `name` | string (max 120) | no | New name for the design. |
| `theme` | object {style?, theme?, palette?, colors?, fonts?, radius?, dark?, design_system_id?} | no | Re-skin the whole design. |
| `action` | `undo`, `redo` | no | `undo` or `redo` one version. |
| `restore_version` | integer >= 1 | no | Version number to check out. |
| `document` | object | no | Full replacement document (as returned by get_design detail="full"). |
| `render` | boolean | no | Return an updated preview image (default true). |

#### duplicate_design

Copy a design (its current version) into a new, independent design. Useful before exploring a risky change.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `name` | string (max 120) | no | Name of the copy. Default "<name> (copy)". |

#### delete_design

Delete a design from the project. Its stored renders and exports remain available as assets.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |

#### create_artboard

Add an artboard to a graphic design: blank (then fill it with edit_graphic add_element), or a copy of an existing artboard adapted to a new size (copy_from). Use presets via `type` or explicit width/height.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `name` | string (max 80) | no | Artboard name. |
| `type` | string | no | Size preset: instagram_post, instagram_square, instagram_story, facebook_post, twitter_post, linkedin_post, youtube_thumbnail, pinterest_pin, og_image, advertisement, poster, banner, leaderboard, presentation_slide, illustration, logo, custom. |
| `width` | integer 16 to 10000 | no | Width in pixels. |
| `height` | integer 16 to 10000 | no | Height in pixels. |
| `background` | hex colour string | no | Background colour (hex). Default: the theme background. |
| `copy_from` | string | no | Artboard id to adapt to the new size. |

#### render_design

Render the current version of a design and return the image(s) so you can look at it. Graphics: PNG per artboard. UI: full-page desktop screenshot (web) or all phone screens side by side (mobile). Renders are stored as assets. For specific viewports use take_design_screenshot; for final files use export_design.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `artboard_id` | string | no | Graphics: render only this artboard (default: up to the first four). |
| `screen_id` | string | no | UI: render this screen (default: first screen, or all mobile screens side by side). |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### take_design_screenshot

Screenshot a design at one or more viewport sizes in a real browser. UI designs: viewports are desktop (1440x900), laptop (1280x800), tablet (834x1112), mobile (390x844 @2x) or custom {width, height}. full_page captures the whole scroll height. Graphics: renders the artboard at `scale`. Each screenshot is stored as an asset and returned as an image.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `viewports` | array of `desktop`, `laptop`, `tablet`, `mobile` or object {width, height, name?, deviceScaleFactor?} (max 6) | no | Default ["desktop","mobile"] for web, ["mobile"] for mobile apps. |
| `screen_id` | string | no | UI only: screen id or name. Default: the first screen. |
| `artboard_id` | string | no | Graphics only: artboard to render. Default: the first. |
| `full_page` | boolean | no | Default true for web pages, false for mobile screens. |
| `scale` | number 0.1 to 4 | no | Graphics only: render scale. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### inspect_design

Quality-check any design and get machine-readable issues with ids and suggested corrections. Works for both kinds: graphics are checked for bounds, overflow, contrast against the real rendered background, overlaps, alignment, margins and hierarchy; UI designs are rendered in a browser at several viewports and checked for overflow, clipping, contrast, tap targets and structure. Returns a 0-100 score and `passed`. Loop: create -> inspect_design -> fix -> inspect_design until passed.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `auto_fix` | boolean | no | Graphics only: apply the suggested fixes automatically. |
| `viewports` | array of `desktop`, `laptop`, `tablet`, `mobile` or object {width, height, name?, deviceScaleFactor?} (max 6) | no | UI only. |
| `screen_id` | string | no | Screen id (`scr_...`) or screen name. Default: the first screen. |
| `artboard_id` | string | no | Artboard id (`ab_...`). Default: the first artboard. |

#### export_design

Export a design to a real file and get a download URL / local path. Graphics: png, jpeg, webp, svg, pdf, json, figma (svg supports text="live" for editable text; pdf is vector; artboard_id="all" exports every artboard). UI: react, html, tailwind, tokens, json, png, jpeg, pdf, figma (react = runnable Vite + React + Tailwind v4 project zip; html = self-contained page; tailwind = theme CSS; tokens = DTCG/CSS/Tailwind bundle). Set inline=true to also get text content in the response (for react this returns every source file so you can write them to disk directly). figma = import bundle with documented limitations.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `design_id` | string | yes | Id of the design (`dsn_...`). |
| `format` | string | yes | Target format (see description). |
| `artboard_id` | string | no | Graphics: artboard id, or "all". |
| `screen_id` | string | no | Screen id (`scr_...`) or screen name. Default: the first screen. |
| `scale` | number 0.1 to 4 | no | Raster scale (2 = retina). |
| `quality` | integer 1 to 100 | no | JPEG/WebP quality 1 to 100. |
| `text` | `outlines`, `live` | no | SVG text mode. |
| `viewport` | `desktop`, `laptop`, `tablet`, `mobile` or object {width, height, name?, deviceScaleFactor?} | no | UI raster/PDF export viewport: a name or `{width, height, name?, deviceScaleFactor?}`. |
| `full_page` | boolean | no | Capture the whole scroll height (default true for web pages, false for mobile screens). |
| `inline` | boolean | no | Include text content / source files in the response. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### import_asset

Add an image to the project asset library from a public URL, base64 data, or (local servers only) a file path. Files are type-checked by content (PNG, JPEG, WebP, GIF, SVG), size-limited, and SVGs are sanitised. Use the returned asset_id as an image element `src`, as image_asset_id on create tools, or as reference_asset_id for style inspiration.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `url` | string (URL) | no | Public http(s) URL of the image. |
| `data_base64` | string | no | Base64 file content (a data: URL prefix is accepted). |
| `path` | string | no | Local file path (only when the server allows local paths, e.g. stdio MCP). |
| `name` | string (max 120) | no | Asset name. Default: derived from the URL or file name. |
| `tags` | array of string (max 40) (max 12) | no | Tags stored with the asset. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### search_assets

Search what you can design with. kind="asset" (default) searches the project library of imported/generated images, renders and exports by name or tag; "icon" searches 1,500+ built-in Lucide icons (use the name in icon elements); "font" lists bundled font families and weights; "theme" lists built-in art directions; "template" lists layout recipes and UI block types.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `query` | string (max 100) | no | Search text. |
| `kind` | `asset`, `image`, `render`, `export`, `icon`, `font`, `theme`, `template` | no | What to search. Default `asset`. |
| `limit` | integer 1 to 200 | no | Maximum number of results. |

#### get_task_status

Check a background task started with async=true (or any past tool call). Returns status (queued, running, succeeded, failed, cancelled), progress 0-1 and, when finished, the same result the tool would have returned synchronously.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `task_id` | string | yes | Task id (`tsk_...`) returned by an async call or in any tool result. |

#### cancel_task

Cancel a queued or running background task.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `task_id` | string | yes | Task id (`tsk_...`) returned by an async call or in any tool result. |

#### analyze_design_reference

Analyse a screenshot or design image and extract its visual characteristics: dominant palette, light/dark scheme, saturation, contrast and density, plus the closest built-in themes and a suggested theme you can reuse. With a vision-capable LLM configured it also describes layout and typography. Use the result (or just pass reference_asset_id to a create tool) to make an original design in a similar spirit; nothing from the reference is copied.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `asset_id` | string | no | Id of an existing asset (`ast_...`). |
| `url` | string (URL) | no | Public http(s) URL of the image. |
| `data_base64` | string | no | Base64 file content (a data: URL prefix is accepted). |
| `save_as_design_system` | string (max 80) | no | Save the suggested theme as a design system with this name. |
| `async` | boolean | no | Return immediately with a task_id and poll get_task_status. Default false (wait for the result). |

#### generate_color_palette

Generate a harmonious palette and tonal scales (50-950) from one seed colour, with WCAG contrast figures. Schemes: complementary, analogous, triadic, split, mono.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `seed_color` | hex colour string | yes | Seed colour (hex). |
| `scheme` | `complementary`, `analogous`, `triadic`, `split`, `mono` | no | Harmony scheme. Default `complementary`. |

#### get_design_capabilities

Discover everything this design engine can do: graphic types and sizes, layout recipes, illustration styles, logo concepts, UI types, UI block catalog, built-in themes, fonts, export formats, rendering availability and configured AI providers. Call this once when unsure what to pass to another tool.

| Parameter | Type | Required | Meaning |
|---|---|---|---|
| `section` | `all`, `graphics`, `ui`, `themes`, `fonts`, `exports`, `providers` | no | Limit the answer to one section. Default `all`. |

