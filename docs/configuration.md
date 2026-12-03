# Configuration

ADI is configured with environment variables only. Every variable is optional for local development. The API reads the real process environment; it does not load `.env` files by itself (see "Using a .env file" below).

Defaults and behaviour below were taken from the source: `apps/api/src/main.ts`, `apps/api/src/app.ts`, `apps/mcp-server/src/main.ts`, `packages/design-engine/src/{engine,db,providers,ratelimit,tooling}.ts`, `packages/asset-manager/src/{storage,validate}.ts`, `packages/renderer/src/browser.ts`, `apps/web/src/lib/api.ts`.

## Server

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8787` | Port of the API. Takes precedence over `ADI_PORT`. |
| `ADI_PORT` | `8787` | Port of the API when `PORT` is not set. |
| `ADI_HOST` | `0.0.0.0` | Address the API binds to. Use `127.0.0.1` to accept local connections only. |
| `ADI_PUBLIC_URL` | `http://localhost:<port>` | Public origin of the API. Used to build the signed download URLs returned in previews and exports. Set it to the address clients really use. |
| `ADI_DATA_DIR` | `.adi-data` (API, relative to the working directory); `~/.adi` (stdio MCP server) | Directory for the embedded database (`pglite/`), local storage (`storage/`), the generated secret (`secret`) and `admin-key.txt`. |
| `ADI_CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated origins allowed to call the API from a browser. `*` allows any origin. |
| `ADI_MAX_BODY_BYTES` | `26214400` (25 MB) | Maximum request body size. Larger requests get `payload_too_large`. |
| `ADI_TASK_CONCURRENCY` | `2` | How many background (`async: true`) tasks run at the same time in one process. |
| `NODE_ENV` | unset | With `production`, the API logs a warning at start when `ADI_SECRET` is not set. |

## Security

| Variable | Default | Purpose |
|---|---|---|
| `ADI_SECRET` | generated on first start and saved to `<data dir>/secret` | Secret for signing file URLs (HMAC-SHA256) and encrypting provider API keys stored in the database (AES-256-GCM). Set a long random value in production and keep it stable: changing it invalidates existing signed URLs and stored provider keys. |
| `ADI_ADMIN_KEY` | unset | An admin API key of your choice. When set, the key is registered at start if it does not exist yet, and nothing is printed. When unset and no API key exists, a key is generated, printed once and saved to `<data dir>/admin-key.txt`. |
| `ADI_RATE_LIMIT` | `120` | Requests allowed per API key per window. |
| `ADI_RATE_WINDOW_MS` | `60000` | Length of the rate limit window in milliseconds. |
| `ADI_MAX_UPLOAD_BYTES` | `15728640` (15 MB) | Maximum size of an imported or uploaded image, and of a remote file fetched by URL. |
| `ADI_ALLOW_PRIVATE_URLS` | unset | Set to `1` to let `import_asset` and similar tools fetch URLs that resolve to private or loopback addresses. Leave unset on servers reachable by untrusted clients. |

## Database

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | unset | PostgreSQL connection string, for example `postgres://user:password@host:5432/adi`. When unset, an embedded PGlite database in `<data dir>/pglite` is used with the same schema. |
| `ADI_DB_POOL` | `10` | Maximum connections in the PostgreSQL pool. |

Migrations run automatically at start on both databases.

## Storage

| Variable | Default | Purpose |
|---|---|---|
| `ADI_STORAGE_DIR` | `<data dir>/storage` | Directory for assets, renders and exports when local storage is used. |
| `S3_BUCKET` | unset | Bucket name. Setting it switches storage to S3 (or any S3-compatible service such as MinIO, Cloudflare R2, Backblaze B2). |
| `S3_REGION` | `us-east-1` | Region. |
| `S3_ENDPOINT` | unset (AWS) | Endpoint URL for S3-compatible services, for example `http://minio:9000`. |
| `S3_ACCESS_KEY_ID` | unset | Access key. When both key variables are unset, the AWS SDK's default credential chain is used. |
| `S3_SECRET_ACCESS_KEY` | unset | Secret key. |
| `S3_FORCE_PATH_STYLE` | `true` when `S3_ENDPOINT` is set, otherwise `false` | Set to `true` or `false` to force path-style or virtual-host addressing. |
| `S3_PREFIX` | unset | Key prefix inside the bucket, for example `adi/prod`. |

With S3 storage, results contain signed `url` values but no local `path`. Files are always served through the API (`/v1/files/...`), never directly from the bucket, so the bucket can stay private.

## Redis

| Variable | Default | Purpose |
|---|---|---|
| `REDIS_URL` | unset | Redis connection string, for example `redis://localhost:6379`. Used only for rate limiting, so limits hold across several API instances. Without it, limits are counted in memory per process. Redis is not used for tasks or caching. |

## Rendering

| Variable | Default | Purpose |
|---|---|---|
| `ADI_CHROME_PATH` | auto-detected | Path of the Chrome, Chromium or Edge executable used for UI screenshots, UI inspection and vector PDF. |
| `PUPPETEER_EXECUTABLE_PATH` | unset | Checked after `ADI_CHROME_PATH`. |
| `CHROME_BIN` | unset | Checked after `PUPPETEER_EXECUTABLE_PATH`. |
| `ADI_CHROME_NO_SANDBOX` | unset | Set to `1` to start Chrome with `--no-sandbox` (needed in most containers). Applied automatically when the process runs as root. |
| `ADI_RENDER_CONCURRENCY` | `2` | Maximum browser pages rendering at the same time. Further renders wait. |
| `ADI_RENDER_TIMEOUT_MS` | `30000` | Timeout for loading and rendering one page in Chrome. |

Graphics rendering (resvg) has no settings.

## AI providers

All optional. Settings saved through the dashboard or `PUT /v1/providers` take precedence over these variables. See [providers.md](providers.md).

| Variable | Default | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | unset | Enables OpenAI for text and for image generation. |
| `ANTHROPIC_API_KEY` | unset | Enables Anthropic for text. |
| `GEMINI_API_KEY` | unset | Enables Google Gemini for text and image generation. |
| `GOOGLE_API_KEY` | unset | Alternative name for `GEMINI_API_KEY`. |
| `OLLAMA_BASE_URL` | unset | Enables a local Ollama server for text, for example `http://localhost:11434`. |
| `ADI_LLM_PROVIDER` | chosen from the keys present: anthropic, then openai, then gemini, then ollama | Text provider: `openai`, `anthropic`, `gemini`, `ollama` or `openai-compatible`. |
| `ADI_LLM_MODEL` | provider default | Text model name. |
| `ADI_LLM_BASE_URL` | provider default | Base URL override for the text provider (required in practice for `openai-compatible`). |
| `ADI_LLM_API_KEY` | unset | API key for the `openai-compatible` text provider. |
| `ADI_IMAGE_PROVIDER` | chosen from the keys present: openai, then gemini | Image provider: `openai`, `gemini` or `openai-compatible`. |
| `ADI_IMAGE_MODEL` | provider default | Image model name. |
| `ADI_IMAGE_BASE_URL` | provider default | Base URL override for the image provider. |
| `ADI_IMAGE_API_KEY` | unset | API key for the `openai-compatible` image provider. |

## MCP stdio server

Read by `apps/mcp-server` (`pnpm mcp` or `node apps/mcp-server/bin/adi-mcp.mjs`).

| Variable | Default | Purpose |
|---|---|---|
| `ADI_API_URL` | unset | When set, the stdio server becomes a proxy to this ADI API instead of running the engine locally. |
| `ADI_API_KEY` | unset | API key for `ADI_API_URL`. Required in proxy mode. |
| `ADI_PROJECT` | `prj_default` | Local mode: project to work in (must exist). Proxy mode: sent as `x-adi-project` (admin keys only). |
| `ADI_DATA_DIR` | `~/.adi` | Local mode data directory. |

In local mode the server also honours every engine variable above that applies without an API: `ADI_SECRET`, `DATABASE_URL`, `ADI_DB_POOL`, storage and S3 variables, rendering variables, provider variables, `ADI_MAX_UPLOAD_BYTES`, `ADI_ALLOW_PRIVATE_URLS`, `ADI_TASK_CONCURRENCY`.

## Web dashboard

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_ADI_API_URL` | `http://localhost:8787` | API URL the dashboard suggests on its connection screen. It is compiled into the web build, so set it at build time (`pnpm build:web` or the `NEXT_PUBLIC_ADI_API_URL` Docker build argument). |

## Sample .env

The repository contains `.env.example`. A fuller version:

```bash
# --- Server
PORT=8787
ADI_HOST=0.0.0.0
ADI_PUBLIC_URL=http://localhost:8787
ADI_CORS_ORIGINS=http://localhost:3000
ADI_DATA_DIR=.adi-data

# --- Security (set both in production)
ADI_SECRET=replace-with-a-long-random-string
ADI_ADMIN_KEY=adi_replace-with-a-long-random-admin-key
ADI_RATE_LIMIT=120
ADI_RATE_WINDOW_MS=60000

# --- Database: embedded PGlite when unset
# DATABASE_URL=postgres://adi:password@localhost:5432/adi
# ADI_DB_POOL=10

# --- Storage: local disk when S3_BUCKET is unset
# S3_BUCKET=adi-assets
# S3_REGION=us-east-1
# S3_ENDPOINT=http://localhost:9000
# S3_ACCESS_KEY_ID=minioadmin
# S3_SECRET_ACCESS_KEY=minioadmin
# S3_FORCE_PATH_STYLE=true
# S3_PREFIX=

# --- Redis: only for rate limiting across several API instances
# REDIS_URL=redis://localhost:6379

# --- Rendering
# ADI_CHROME_PATH=/usr/bin/chromium
# ADI_CHROME_NO_SANDBOX=1
# ADI_RENDER_CONCURRENCY=2
# ADI_RENDER_TIMEOUT_MS=30000
# ADI_TASK_CONCURRENCY=2

# --- AI providers (optional)
# OPENAI_API_KEY=
# ANTHROPIC_API_KEY=
# GEMINI_API_KEY=
# OLLAMA_BASE_URL=http://localhost:11434
# ADI_LLM_PROVIDER=
# ADI_LLM_MODEL=
# ADI_LLM_BASE_URL=
# ADI_LLM_API_KEY=
# ADI_IMAGE_PROVIDER=
# ADI_IMAGE_MODEL=
# ADI_IMAGE_BASE_URL=
# ADI_IMAGE_API_KEY=

# --- Dashboard (build time)
NEXT_PUBLIC_ADI_API_URL=http://localhost:8787
```

## Using a .env file

The API does not read `.env` on its own. Options:

```bash
# Node's built-in loader (Node 20.6 or newer)
node --env-file=.env node_modules/tsx/dist/cli.mjs apps/api/src/main.ts

# or export the file into the shell first (bash)
set -a; . ./.env; set +a
pnpm start:api
```

Docker Compose substitutes `${VAR}` references in `docker-compose.yml` from a `.env` file next to it (`ADI_SECRET`, `ADI_ADMIN_KEY` and the provider keys). Process managers such as systemd (`EnvironmentFile=`) work as well.

## Values read once at start

`ADI_MAX_BODY_BYTES`, `ADI_MAX_UPLOAD_BYTES`, `ADI_TASK_CONCURRENCY`, `ADI_RENDER_CONCURRENCY`, `ADI_RENDER_TIMEOUT_MS`, `ADI_DB_POOL` and the Chrome path variables are read when the process starts. Restart after changing them. Provider settings saved through the API take effect immediately.
