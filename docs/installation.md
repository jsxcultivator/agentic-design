# Installation

This guide takes you from a clone to a first design in a few minutes. For every setting see [configuration.md](configuration.md); for production see [deployment.md](deployment.md).

## Prerequisites

| Requirement | Version | Needed for |
|---|---|---|
| Node.js | 20.11 or newer (developed on Node 26; the Docker image uses Node 22) | everything |
| pnpm | 10 (the repository pins `pnpm@10.28.0`) | installing the workspace |
| Chrome, Chromium or Edge | any recent version | UI screenshots, UI inspection, vector PDF. Graphics work without it. |
| Docker with Compose | optional | the container stack |

No database server, Redis or object store is needed for local use: ADI falls back to an embedded PostgreSQL (PGlite) and the local file system.

Enable pnpm through Corepack if you do not have it:

```bash
corepack enable
corepack prepare pnpm@10.28.0 --activate
```

## 1. Clone and install

```bash
git clone <repository url> adi
cd adi
pnpm install
```

`pnpm install` builds a few native dependencies (sharp, resvg, esbuild, the Tailwind compiler). They are allowed in `pnpm-workspace.yaml`, so no prompt appears. There is no build step for the server: TypeScript runs directly through `tsx`.

## 2. Run the API

```bash
pnpm start:api
```

The API listens on port 8787. On the very first start it prints an admin API key once:

```
  Admin API key (shown once, also saved to /path/to/adi/.adi-data/admin-key.txt):

    adi_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

A JSON log line confirms what is in use:

```json
{"level":"info","msg":"ADI API listening","url":"http://localhost:8787","mcp":"http://localhost:8787/mcp","database":"pglite (embedded)","storage":"local","redis":false}
```

Use `pnpm dev:api` instead for automatic restarts while changing code.

## 3. Find the admin key

The key is stored in `<data dir>/admin-key.txt`. The data directory is `.adi-data` in the directory you started the API from, unless `ADI_DATA_DIR` is set.

```bash
cat .adi-data/admin-key.txt
export ADI_KEY=$(cat .adi-data/admin-key.txt)
```

PowerShell: `$env:ADI_KEY = (Get-Content .adi-data\admin-key.txt).Trim()`

The key is generated only when no API key exists yet. To choose your own, set `ADI_ADMIN_KEY` before the first start. If you lose the key, see Troubleshooting.

## 4. First tool call with curl

```bash
curl -s http://localhost:8787/health

curl -s -X POST http://localhost:8787/v1/tools/create_graphic \
  -H "Authorization: Bearer $ADI_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "instagram_post",
    "description": "Launch announcement for Northwind, a planning tool for small agencies",
    "style": "bold, modern",
    "content": { "headline": "Plan the week in ten minutes", "cta": "Start free", "brand": "Northwind" }
  }'
```

The response contains `result.design_id` and `result.previews[0]` with a `url` (a signed link you can open in a browser) and a `path` (the PNG on disk). Continue with `inspect_design`, `edit_graphic` and `export_design` using the same pattern. The REST API is described in [api.md](api.md).

## 5. Run the dashboard

In a second terminal:

```bash
pnpm dev:web
```

Open http://localhost:3000, enter the API URL (`http://localhost:8787`) and the admin key. The dashboard lists designs with previews, opens them in a visual editor, shows assets and tasks, manages projects, API keys and AI providers, and has a page with connection snippets for agents. The connection is kept in the browser's local storage.

The API allows the origins `http://localhost:3000` and `http://127.0.0.1:3000` by default (`ADI_CORS_ORIGINS`). `pnpm build:web` creates a production build.

## 6. Run the MCP server

For an agent on the same machine you do not need the API at all. The stdio MCP server runs the whole engine in its own process:

```bash
pnpm mcp
```

It waits for an MCP client on stdin and stdout and logs `[adi-mcp] local mode, data in ...` to stderr. Normally you do not start it yourself: you register the command in your agent, which launches it. The command to register is:

```
node <absolute path to adi>/apps/mcp-server/bin/adi-mcp.mjs
```

Local mode stores its data in `~/.adi` (not in `.adi-data`), so designs made through the local MCP server and designs made through the API are separate unless you point both at the same directory with `ADI_DATA_DIR`. Do not run two processes on the same embedded database directory at the same time.

To let agents use the running API instead, connect them to `http://localhost:8787/mcp` with the API key. Client by client instructions are in [mcp.md](mcp.md).

## 7. Try the demo

```bash
pnpm demo
```

This runs `examples/agent-demo.ts`: a real MCP client that creates a social graphic, a landing page and a banking app and writes the files to `examples/output/`. See [../examples/README.md](../examples/README.md).

## Docker Compose

The repository root contains a `Dockerfile` (targets `api` and `web`) and a `docker-compose.yml` that starts the full stack:

| Service | Image | Purpose | Published port |
|---|---|---|---|
| `postgres` | postgres:17-alpine | database | none |
| `redis` | redis:7-alpine | rate limiting | none |
| `minio` | minio/minio | S3-compatible asset storage (bucket `adi-assets`, created by the one-shot `minio-init` service) | 9001 (console) |
| `api` | built from `Dockerfile`, target `api` (includes Chromium) | REST API and MCP over HTTP | 8787 |
| `web` | built from `Dockerfile`, target `web` | dashboard | 3000 |

```bash
docker compose up --build
```

Then:

- Dashboard: http://localhost:3000
- API: http://localhost:8787 (MCP at http://localhost:8787/mcp)
- MinIO console: http://localhost:9001 (user and password `minioadmin`)

Get the admin key from the API logs (printed on first start):

```bash
docker compose logs api | grep -A3 "Admin API key"
```

Or choose it yourself, together with the secret, before the first start:

```bash
ADI_ADMIN_KEY=adi_my-long-random-admin-key ADI_SECRET=$(openssl rand -hex 32) docker compose up --build
```

Provider keys in your shell (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) are passed through to the API container. Data lives in the named volumes `pgdata`, `miniodata` and `adidata`. `docker compose down` keeps them; `docker compose down -v` deletes them.

The compose file is a local stack with development credentials. Read [deployment.md](deployment.md) before exposing it.

## Troubleshooting

**Chrome not found.** UI tools return `provider_unavailable` ("No Chrome/Chromium executable was found") or a note "Preview skipped". ADI looks at `ADI_CHROME_PATH`, `PUPPETEER_EXECUTABLE_PATH`, `CHROME_BIN`, then the usual install locations of Chrome and Edge on Windows, Chrome and Chromium on macOS, and `/usr/bin/google-chrome`, `/usr/bin/google-chrome-stable`, `/usr/bin/chromium`, `/usr/bin/chromium-browser`, `/snap/bin/chromium` on Linux. Install a browser or set the path:

```bash
export ADI_CHROME_PATH=/usr/bin/chromium
```

Check with the `get_design_capabilities` tool (`{"section":"providers"}`): `rendering.ui_screenshots` reports `chrome (available)` or `unavailable`.

**Chrome fails to start in a container.** Set `ADI_CHROME_NO_SANDBOX=1` (the Docker image does). It is applied automatically when the process runs as root.

**Port in use.** `EADDRINUSE` on start: set another port, for example `PORT=8790 pnpm start:api`, and use that port in the dashboard and in `ADI_PUBLIC_URL`. The dashboard port is fixed to 3000 in `apps/web/package.json`; run `pnpm --filter @adi/web exec next dev -p 3001` for another one and add that origin to `ADI_CORS_ORIGINS`.

**Slow first start.** The first start creates the embedded database and runs the migrations, which can take several seconds (longer on slow disks). Later starts are faster. MCP clients with a short connection timeout may give up on the first launch: raise the timeout (for Hermes `connect_timeout: 120`) or run `pnpm mcp` once by hand and stop it with Ctrl+C.

**Lost admin key.** Keys are stored as hashes and cannot be recovered. Either start once with `ADI_ADMIN_KEY=<new key>` set (the key is registered as an additional admin key), or, for a throwaway local setup, stop the API and delete the data directory.

**401 after deleting data or changing `ADI_SECRET`.** A new data directory means new keys. Changing `ADI_SECRET` invalidates signed file URLs and makes stored provider API keys unreadable (enter them again); API keys themselves keep working.

**`pnpm install` fails on native modules.** sharp and resvg download prebuilt binaries. Behind a proxy set `HTTPS_PROXY`. On unusual platforms a compiler toolchain may be needed.

**Windows notes.**

- Everything runs natively on Windows; WSL is not required. Chrome and Edge are found in their default locations.
- Use forward slashes or escaped backslashes in JSON configuration, for example `"C:/Users/you/adi/apps/mcp-server/bin/adi-mcp.mjs"`.
- In PowerShell set variables with `$env:NAME = "value"` before the command (`$env:PORT = "8790"; pnpm start:api`).
- In Git Bash the `curl` examples work as written. In PowerShell use `curl.exe` and mind the quoting of JSON, or put the body in a file and pass `-d "@body.json"`.
- The admin key file path is printed with mixed separators; the file is `<data dir>\admin-key.txt`.

**Embedded database locked or corrupted after a crash.** PGlite allows one process per data directory. Make sure no second API or MCP process uses the same `ADI_DATA_DIR`.
