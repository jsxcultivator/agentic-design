# Deployment

How to run ADI as a shared service. For a local setup see [installation.md](installation.md); for every variable see [configuration.md](configuration.md).

## What you deploy

| Component | Required | Notes |
|---|---|---|
| API (`apps/api`) | yes | REST, MCP over HTTP, rendering, the task queue. One Node process, stateless apart from the in-memory task queue. |
| PostgreSQL | yes for production | Any managed PostgreSQL. Without it the API uses an embedded single-process database in its data directory. |
| Object storage (S3-compatible) | yes when running more than one instance or on ephemeral disks | Otherwise files go to the local data directory. |
| Chrome or Chromium | yes for UI features | Installed in the API container. Graphics work without it. |
| Redis | only with more than one API instance | Used for rate limiting only. |
| Dashboard (`apps/web`) | optional | A Next.js app that talks to the API from the browser. |

Agents connect to `https://<api host>/mcp` (Streamable HTTP) or to the REST API, with an API key.

## Production checklist

- [ ] **`ADI_SECRET`** set to a long random value (for example `openssl rand -hex 32`) and stored in your secret manager. It signs file URLs and encrypts stored provider keys. Keep it stable and identical on every instance. Without it a secret is generated in the data directory, which does not work across instances and is lost with an ephemeral disk.
- [ ] **`ADI_ADMIN_KEY`** set to a long random value (for example `adi_` followed by 32 or more random characters). Otherwise a key is generated at first start and printed to the log.
- [ ] **`DATABASE_URL`** pointing to managed PostgreSQL. Size `ADI_DB_POOL` (default 10 per instance) within the database's connection limit.
- [ ] **S3 storage**: `S3_BUCKET`, `S3_REGION`, credentials (or an instance role), and `S3_ENDPOINT` for non-AWS services. The bucket can be private; files are served through the API.
- [ ] **`ADI_PUBLIC_URL`** set to the public HTTPS origin of the API (for example `https://design.example.com`). Signed file URLs in tool results are built from it. A wrong value gives agents links they cannot open.
- [ ] **`REDIS_URL`** when running more than one API instance, so rate limits are shared.
- [ ] **Chrome in the container.** The provided image installs Chromium and sets `ADI_CHROME_PATH=/usr/bin/chromium` and `ADI_CHROME_NO_SANDBOX=1`.
- [ ] **`ADI_CORS_ORIGINS`** set to the dashboard's origin (for example `https://studio.example.com`). Do not use `*` in production.
- [ ] **TLS** terminated by a reverse proxy or load balancer in front of the API.
- [ ] **`ADI_ALLOW_PRIVATE_URLS`** left unset, so imports cannot reach internal addresses.
- [ ] **Project keys for agents.** Create one project per tenant or team and give agents `project` keys, not the admin key (`POST /v1/keys` or the dashboard).
- [ ] **`NODE_ENV=production`** (set in the image).
- [ ] **Backups** for the database and the bucket (see below).
- [ ] **Health check** on `GET /health`.
- [ ] **Provider keys** (optional) supplied as environment variables or saved through the dashboard.

## Docker image

The root `Dockerfile` has two targets.

```bash
docker build --target api -t adi-api .
docker build --target web -t adi-web --build-arg NEXT_PUBLIC_ADI_API_URL=https://design.example.com .
```

`api` target:

- Based on `node:22-bookworm-slim` with pnpm, Chromium, Liberation fonts and `tini`.
- Runs TypeScript directly: `node_modules/.bin/tsx apps/api/src/main.ts`. There is no compile step.
- Environment baked in: `NODE_ENV=production`, `ADI_CHROME_PATH=/usr/bin/chromium`, `ADI_CHROME_NO_SANDBOX=1`, `ADI_DATA_DIR=/data`, `PORT=8787`.
- Runs as the unprivileged `node` user, exposes 8787, declares the volume `/data`, and has a health check on `/health`.

`web` target:

- Builds the Next.js app in standalone mode and runs `node apps/web/server.js` on port 3000 as the `node` user.
- `NEXT_PUBLIC_ADI_API_URL` is a build argument: it is compiled into the client bundle as the default API URL shown on the connection screen. Users can still enter another URL in the browser.

Minimal run of the API image against managed services:

```bash
docker run -d --name adi-api -p 8787:8787 \
  -e ADI_SECRET="$ADI_SECRET" \
  -e ADI_ADMIN_KEY="$ADI_ADMIN_KEY" \
  -e ADI_PUBLIC_URL=https://design.example.com \
  -e ADI_CORS_ORIGINS=https://studio.example.com \
  -e DATABASE_URL="postgres://adi:password@db.internal:5432/adi" \
  -e S3_BUCKET=adi-assets -e S3_REGION=eu-central-1 \
  -e S3_ACCESS_KEY_ID="$S3_ACCESS_KEY_ID" -e S3_SECRET_ACCESS_KEY="$S3_SECRET_ACCESS_KEY" \
  -e REDIS_URL=redis://redis.internal:6379 \
  --security-opt no-new-privileges:true --cap-drop ALL \
  adi-api
```

About the Chromium sandbox: inside the container Chromium runs with its own sandbox disabled, so the container is the isolation boundary. Pages are still rendered with JavaScript disabled and all network requests blocked. Keep the container unprivileged (`no-new-privileges`, dropped capabilities, non-root user), as the compose file does. If your runtime allows user namespaces for Chromium's sandbox, you can unset `ADI_CHROME_NO_SANDBOX`.

Give the container enough shared memory for Chromium if you see page crashes (`--shm-size=1g`).

## Docker Compose in production

`docker-compose.yml` is written as a local stack: PostgreSQL, Redis, MinIO, the API and the dashboard, with development credentials. To base a single-host production deployment on it, change at least the following:

| Item | Change |
|---|---|
| `ADI_SECRET` | Provide a real secret (the compose default is `dev-only-secret-change-me`). |
| `ADI_ADMIN_KEY` | Provide your own key. |
| `ADI_PUBLIC_URL`, `ADI_CORS_ORIGINS` | Your public API origin and dashboard origin. |
| `web` build argument `NEXT_PUBLIC_ADI_API_URL` | Your public API origin, then rebuild the web image. |
| PostgreSQL password | Replace `adi` / `adi`, or point `DATABASE_URL` at a managed database and remove the service. |
| MinIO credentials | Replace `minioadmin` / `minioadmin` (`MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and the `minio-init` command), or use a managed bucket and remove both MinIO services. |
| MinIO console port `9001` | Do not publish it publicly. |
| Ports `8787` and `3000` | Bind to localhost (`127.0.0.1:8787:8787`) and put a TLS reverse proxy in front. |
| Restart policy | Add `restart: unless-stopped` to the long-running services. |
| Volumes | Back up `pgdata` and `miniodata`. |

Put the secrets in a `.env` file next to the compose file (Compose substitutes `${ADI_SECRET}`, `${ADI_ADMIN_KEY}` and the provider keys) and start with:

```bash
docker compose up -d --build
```

## Behind a reverse proxy with TLS

The API speaks plain HTTP. Terminate TLS in front of it.

- Set `ADI_PUBLIC_URL` to the external HTTPS origin. The API does not derive it from forwarded headers.
- Raise the proxy's request body limit to at least `ADI_MAX_BODY_BYTES` (25 MB by default), or uploads and base64 imports are cut off by the proxy first.
- Raise read timeouts to cover long tool calls (120 seconds or more; multi-screen renders and exports take the longest). Clients can also use `async: true` and poll.
- Disable response buffering for the Server-Sent Events routes (`/v1/events`, `/v1/tasks/{id}/events`). The API sends a ping every 20 seconds, so idle timeouts above that are fine.
- `POST /mcp` answers with a normal JSON response. No WebSocket or sticky session support is needed.
- Forward the `Authorization` header unchanged.

nginx example:

```nginx
server {
  listen 443 ssl;
  server_name design.example.com;
  # ssl_certificate ...; ssl_certificate_key ...;

  client_max_body_size 30m;

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;
  }

  location ~ ^/v1/(events|tasks/[^/]+/events)$ {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_buffering off;
    proxy_read_timeout 1h;
  }
}
```

Serve the dashboard from its own host name (for example `studio.example.com` to port 3000) and list that origin in `ADI_CORS_ORIGINS`. Rate limiting is per API key, not per IP address, so the proxy's address does not matter to it. Add IP-based limits at the proxy if you need them.

## Scaling notes and limits

- **Renders are CPU bound.** resvg rasterising, sharp encoding, React rendering and the Tailwind compile run in the Node process; Chrome runs as child processes. Plan for at least 2 CPU cores and 2 GB of memory per instance with Chrome. `ADI_RENDER_CONCURRENCY` (default 2) caps simultaneous browser pages per instance; raise it only with CPU and memory to match.
- **Synchronous tool calls are not queued.** Each request does its work immediately. Protect the service with the rate limit and your proxy's connection limits.
- **The task queue is per instance.** `async: true` jobs wait in memory in the instance that accepted them and run `ADI_TASK_CONCURRENCY` (default 2) at a time. Task rows are in the database, so `get_task_status` works from any instance, but:
  - a task is lost if its instance stops, and is marked failed when an instance next starts;
  - at start, an instance marks every queued or running task in the database as failed, including tasks that belong to other live instances. With several instances, prefer rolling restarts at quiet times, or avoid `async` and rely on synchronous calls;
  - `cancel_task` only interrupts a running task when the request reaches the instance that runs it. On another instance it marks the task cancelled in the database without stopping the work;
  - Server-Sent Events only carry events of tasks running in the instance you are connected to.
- **Horizontal scaling** therefore works well for synchronous calls (stateless behind a load balancer, shared PostgreSQL, shared bucket, Redis for rate limits, identical `ADI_SECRET`) and with the caveats above for background tasks.
- **Rate limiting** is a fixed window per API key: `ADI_RATE_LIMIT` requests per `ADI_RATE_WINDOW_MS`. With Redis the count is shared; without it each instance counts on its own.
- **Embedded database (PGlite)** is single process and serialises queries. It is fine for one instance with light use and for local MCP. Use PostgreSQL for anything shared.
- **Storage growth.** Every preview render and export is stored as an asset and nothing is deleted automatically (deleting a design keeps its renders). Monitor bucket size (`GET /v1/usage` reports `storageBytes` per project) and add lifecycle rules for the `renders/` prefix if you need to cap it. Signed URLs for deleted objects stop working.
- **Hard limits:** canvas sides 16 to 10000 px, renders up to 40 megapixels, uploads 15 MB by default, images up to 80 megapixels, full page screenshots up to 14000 px high, 200 operations per edit call.

## Backup and restore

Two things hold state:

1. **The database**: projects, API key hashes, designs and all their versions, asset records, tasks, design systems, encrypted provider settings, usage events. Back it up with your PostgreSQL tooling (`pg_dump`, managed snapshots, point-in-time recovery).
2. **The bucket** (or the local storage directory): imported assets, renders, exports. Use bucket versioning or replication, or copy the directory.

Also keep `ADI_SECRET`. Without the same secret, restored provider keys cannot be decrypted (enter them again) and previously issued file URLs are invalid. API keys are unaffected.

Restore order: database first, then the bucket, then start the API with the same `ADI_SECRET`. Designs are self-contained JSON in the database, so designs remain editable and renderable even if some stored renders are missing; only images referenced by asset id need their files.

For a local or single-container setup with the embedded database, stop the process and copy the whole data directory (`pglite/`, `storage/`, `secret`, `admin-key.txt`).

To move from the embedded database to PostgreSQL there is no migration tool. Export designs as `json` (`export_design`) and re-create them, or start fresh.

## Upgrading

1. Back up the database.
2. Deploy the new code or image.
3. On start the API applies pending schema migrations automatically, on PostgreSQL and on the embedded database. Migrations are append-only and recorded in `schema_migrations`.
4. Check `GET /health` and call `get_design_capabilities`.

With several instances, start one upgraded instance first so it runs the migrations, then roll the rest. There are no down migrations: to go back, restore the backup. Stored designs are plain JSON documents; a new version that changes the document model must stay able to read old documents.

After an upgrade, compare the tool list (`GET /v1/tools`) with the skills you have installed in your agents, and update the skills if tools changed.

## Monitoring

- **Logs.** The API writes one JSON line per request to stdout (`t`, `level`, `request_id`, `method`, `path`, `status`, `ms`, `key`, `project`); `/health` is not logged. Errors include a short stack. Every response carries `x-request-id`; a client-supplied `x-request-id` is reused.
- **Health.** `GET /health` returns `{ "ok": true, "service": "adi-api", "version": "0.1.0" }` without touching the database or the browser. It shows that the process is up, not that rendering works.
- **Usage.** `GET /v1/usage?days=30` returns calls, errors and average duration per tool, calls per day, and counts of designs, assets, tasks and storage bytes for the project.
- **Rendering check.** `get_design_capabilities` with `{"section":"providers"}` reports whether Chrome was found.
