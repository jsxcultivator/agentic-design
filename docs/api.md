# REST API

Base URL: `http://localhost:8787` in development. Everything under `/v1` and `/mcp` needs an API key:

```
Authorization: Bearer adi_xxxxxxxxxxxxxxxx
```

`x-api-key: <key>` is accepted too. Admin keys can address any project with the `x-adi-project: <project id>` header (default: `prj_default`). Project keys are bound to one project.

Every JSON response has the shape `{ "ok": true, ..., "request_id": "…" }` or

```json
{ "ok": false, "error": { "code": "invalid_input", "message": "…", "hint": "how to fix it" }, "request_id": "…" }
```

Error codes: `invalid_input` 400, `unauthorized` 401, `forbidden` 403, `not_found` 404, `conflict` 409, `payload_too_large` 413, `unsupported` 422, `rate_limited` 429 (with `retry-after`), `cancelled` 499, `render_failed` / `internal` 500, `provider_unavailable` 503.

Rate limit: 120 requests per minute per key by default (`ADI_RATE_LIMIT`, `ADI_RATE_WINDOW_MS`). Headers `x-ratelimit-limit` and `x-ratelimit-remaining` are returned.

## Tools (the agent surface)

The same tools that MCP exposes are callable over plain HTTP. This is the whole integration for agents without MCP support.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/tools` | `{ count, tools: [{ name, title, group, description, read_only, supports_async, input_schema }] }` (JSON Schema per tool) |
| POST | `/v1/tools/{name}` | Body = tool input. Returns `{ result, image_count }`. Add `?images=inline` to also get `images: [{ mime, label, data_base64 }]`. |

```bash
curl -X POST http://localhost:8787/v1/tools/create_graphic \
  -H "Authorization: Bearer $ADI_API_KEY" -H "Content-Type: application/json" \
  -d '{"type":"instagram_post","description":"A premium promotional graphic for a technology brand","style":"modern, bold, editorial"}'
```

The result contains `design_id`, `previews[]` (each with a signed `url` and, for local storage, a filesystem `path`), `export_formats` and `next_steps`.

Long-running tools accept `"async": true` and return `{ task_id, status: "queued" }`. Poll `get_task_status` or stream `/v1/tasks/{id}/events`.

## MCP over HTTP

`POST /mcp` is a stateless MCP Streamable HTTP endpoint (JSON responses). Authenticate with the same Bearer key. See [mcp.md](mcp.md).

## Designs

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/designs?kind=graphic\|ui&query=&limit=&offset=` | `{ designs: [{ id, projectId, name, kind, type, version, headVersion, createdAt, updatedAt, thumbnail: { asset_id, width, height, url, path } \| null }] }` |
| GET | `/v1/designs/{id}` | `{ design: { …, doc }, versions: [{ version, summary, createdAt }] }`. `doc` is the full editable document (see `packages/shared/src/types.ts`). |
| DELETE | `/v1/designs/{id}` | Soft delete. |
| GET | `/v1/designs/{id}/svg?artboard={artboardId}&format=json` | Graphics only. SVG with `data-id`, `data-type`, `data-role` on every element group. With `format=json`: `{ svg, artboard: { id, name, width, height }, version }`; otherwise the raw SVG. |
| GET | `/v1/designs/{id}/html?screen={screenId}&format=json` | UI only. Self-contained HTML (fonts embedded). With `format=json`: `{ html, version }`. Blocks carry `data-adi-block` / `data-adi-type`. |
| POST | `/v1/designs/{id}/ops` | Body `{ "operations": [ … ] }`. Applies `edit_graphic` or `edit_ui_component` operations without rendering a preview (fast path for editors). Returns `{ result, design }` with the updated design and document. |
| POST | `/v1/designs/{id}/undo` and `/redo` | Returns `{ design }`. |
| GET | `/v1/design-systems` | `{ design_systems: [{ id, name, theme, source, createdAt }] }` |

Graphic operations (`op`): `add_element`, `update_element`, `remove_element`, `transform_element`, `reorder_element`, `duplicate_element`, `group_elements`, `ungroup_element`, `align_elements`, `distribute_elements`, `set_background`, `resize_artboard`.

UI operations (`op`): `update_block`, `set_prop`, `add_block`, `remove_block`, `move_block`, `duplicate_block`, `update_theme`, `add_screen`, `remove_screen`, `update_screen`.

Full parameter lists are in the `edit_graphic` and `edit_ui_component` tool descriptions (`GET /v1/tools`).

## Assets

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/assets?query=&kind=image,svg\|render\|export&limit=` | `{ assets: [{ asset_id, name, kind, mime, size_bytes, width, height, tags, created_at, url, path }] }`. Default kinds: `image,svg`. |
| POST | `/v1/assets` | Upload. Either `multipart/form-data` with a `file` field (optional `name`, `tags`), JSON `{ url }` or `{ data_base64, name, tags }`, or a raw image body with `?name=`. Returns `{ asset }` (201). Files are identified by content (PNG, JPEG, WebP, GIF, SVG), limited to 15 MB, and SVGs are sanitised. |
| GET | `/v1/assets/{id}/content?download=1` | The file bytes (authenticated). |
| DELETE | `/v1/assets/{id}` | |
| GET | `/v1/files/{storageKey}?exp=&sig=` | Signed, expiring link (no API key needed). This is the `url` returned in previews, assets and exports. Valid for 7 days. |

## Tasks and live updates

Every non read-only tool call is recorded as a task.

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/tasks?limit=` | `{ tasks: [{ id, tool, status, progress, message, error, designId, createdAt, updatedAt }] }` |
| GET | `/v1/tasks/{id}` | `{ task }` including `input` and `result`. |
| POST | `/v1/tasks/{id}/cancel` | `{ cancelled: boolean }` |
| GET | `/v1/tasks/{id}/events` | Server-Sent Events for one task; closes when it finishes. |
| GET | `/v1/events` | Server-Sent Events for every task in the project. |

SSE messages: `event: task`, `data: { id, tool, status, progress, message, design_id, error, updated_at }`. A `ping` event is sent every 20 seconds. Status is one of `queued`, `running`, `succeeded`, `failed`, `cancelled`. The stream needs the `Authorization` header, so use `fetch` with a streamed body rather than `EventSource` in browsers.

## Projects, keys, providers, usage

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/me` | `{ key: { id, name, role }, project }` |
| GET | `/v1/projects` | Admin: all projects (with `designs` count). Project key: its own. |
| POST | `/v1/projects` | Admin. `{ name, description? }` |
| DELETE | `/v1/projects/{id}` | Admin. Deletes the project and everything in it. |
| GET | `/v1/keys` | `{ keys: [{ id, projectId, name, prefix, role, createdAt, lastUsedAt, revokedAt }] }` |
| POST | `/v1/keys` | `{ name, project_id?, role?: "project" \| "admin" }`. Returns `{ key, record }`. The plaintext `key` is shown once. |
| DELETE | `/v1/keys/{id}` | Revoke. A key cannot revoke itself. |
| GET | `/v1/providers` | `{ providers: { llm, image, supported, native } }`. API keys are masked. |
| PUT | `/v1/providers` | Admin. `{ llm?: { provider, model?, apiKey?, baseUrl? } \| null, image?: … \| null }`. `null` removes the stored setting. Keys are encrypted at rest and never returned. |
| GET | `/v1/usage?days=30` | `{ usage: { days, totals: { calls, errors, designs, assets, storageBytes, tasks }, byTool: [{ tool, calls, errors, avgMs }], byDay: [{ day, calls }] } }` |

## Health

`GET /health` returns `{ ok: true }` without authentication.
