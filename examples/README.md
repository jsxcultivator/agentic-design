# Examples

## The agent workflow demo

`examples/agent-demo.ts` plays the part of an agent. It starts the ADI MCP server as a separate process, connects to it with a real MCP client over stdio (`@modelcontextprotocol/sdk`), and produces three deliverables using tool calls only. It never touches engine internals, so it shows exactly what Hermes, Claude Code or any other MCP client can do.

Run it from the repository root:

```bash
pnpm install   # once
pnpm demo
```

Requirements: Node 20.11 or newer, and Chrome or Chromium for parts 2 and 3 (set `ADI_CHROME_PATH` if it is not found automatically). No API server, database, API key or AI provider is needed. The demo uses a temporary data directory and removes it at the end, so it does not touch `~/.adi` or `.adi-data`.

Each run deletes and rewrites `examples/output/`.

### What it does

**1. Social media graphic** (works without Chrome)

| Step | Tool | Arguments of note |
|---|---|---|
| Create | `create_graphic` | `type: "instagram_post"`, 1080 x 1350, style "modern, bold, editorial", exact copy for brand Lumen in `content` |
| Targeted edit | `edit_graphic` | `update_element` with `where: { role: "cta" }` changes only the button label |
| Review | `inspect_design` | if it does not pass, called again with `auto_fix: true` |
| Export | `export_design` | `png`, `svg`, `pdf` |

**2. SaaS landing page**

| Step | Tool | Arguments of note |
|---|---|---|
| Create | `create_ui_design` | `type: "landing_page"`, sections hero, features, testimonials, pricing, faq, footer, `responsive: true`, brand Lumen |
| Targeted edit | `edit_ui_component` | `set_prop` on the hero block's `headline` |
| Screenshots | `take_design_screenshot` | `viewports: ["desktop", "mobile"]` |
| Review | `inspect_design` | responsive and accessibility checks |
| Export | `export_design` | `react`, `html`, `tokens` |

**3. Multi-screen banking app**

| Step | Tool | Arguments of note |
|---|---|---|
| Design system | `create_design_system` | name Kite, style "fintech trust", palette `#0B5FFF`, `#FFB020` |
| Create | `create_mobile_app_design` | ten screens, `design_system_id` from the previous step |
| Screenshots | `take_design_screenshot` | one call each for the Home, Cards and Transfer screens |
| Review | `inspect_design` | |
| Export | `export_design` | `react` |

The requested screen names are normalised by the engine: "Home dashboard" becomes Home, "Transaction history" becomes Transactions, "Registration" becomes Register, "Transfers" becomes Transfer.

### Output

```
examples/output/
  summary.json                    design ids, themes, sections or screens, inspection results
  social/
    lumen-instagram.png
    lumen-instagram.svg           text converted to outlines
    lumen-instagram.pdf
  landing/
    lumen-desktop.png             full page at 1440 px
    lumen-mobile.png              full page at 390 px (2x)
    lumen-react.zip               Vite + React 19 + Tailwind v4 project
    lumen.html                    self-contained page
    lumen-tokens.zip              tokens.json (DTCG), tokens.css, tailwind-theme.css
  mobile/
    kite-all-screens.png          board with all ten screens
    kite-home.png
    kite-cards.png
    kite-transfer.png
    kite-react.zip
```

Note: the `tokens` export format is a zip archive (`tokens.json`, `tokens.css`, `tailwind-theme.css`, `tokens.raw.json`).

The console shows each tool call with its duration and the number of images returned, then the inspection score. `summary.json` records the same per deliverable. Scores and the chosen theme are deterministic for the same code, but can change when the engine changes.

To run the exported React project:

```bash
mkdir lumen-app && cd lumen-app
unzip ../examples/output/landing/lumen-react.zip
npm install
npm run dev
```

### Reading the script

The pattern is the one an agent follows:

1. `client.callTool({ name, arguments })` with a JSON brief.
2. Read `structuredContent` (ids, previews, notes). Image content items come back in the same result.
3. Change one thing with an edit tool instead of regenerating.
4. `inspect_design`, then fix.
5. `export_design` and take the file from `path`.

In local stdio mode every result has a local `path`, which the script copies into `examples/output/`. Against a remote API you would download `url` instead.

The same workflows are tested in `tests/e2e/mcp-workflows.test.ts` (`pnpm test:e2e`).

## The same workflows over REST

These use the REST API instead of MCP. Start the API (`pnpm start:api`) and set the key. The examples use `jq` to read ids from the responses.

```bash
export ADI=http://localhost:8787
export ADI_KEY=$(cat .adi-data/admin-key.txt)

# helper: call a tool, print the result
adi() { curl -s -X POST "$ADI/v1/tools/$1" -H "Authorization: Bearer $ADI_KEY" -H "Content-Type: application/json" -d "$2" | jq '.result // .error'; }
```

Every response has the form `{ "ok": true, "result": { ... } }` or `{ "ok": false, "error": { "code", "message", "hint" } }`. Each stored render and export has a signed `url` that can be downloaded without the key.

### 1. Social media graphic

```bash
POST=$(adi create_graphic '{
  "type": "instagram_post",
  "dimensions": { "width": 1080, "height": 1350 },
  "description": "A premium promotional graphic for a technology brand",
  "style": "modern, bold, editorial",
  "content": { "brand": "Lumen", "eyebrow": "New release", "headline": "See every signal sooner", "subheadline": "Lumen 3 turns raw product data into answers your whole team can act on.", "cta": "Start free" }
}')
ID=$(echo "$POST" | jq -r .design_id)

adi edit_graphic "{\"design_id\":\"$ID\",\"operations\":[{\"op\":\"update_element\",\"where\":{\"role\":\"cta\"},\"props\":{\"text\":\"Try Lumen 3 free\"}}]}" > /dev/null
adi inspect_design "{\"design_id\":\"$ID\"}" | jq '{score, passed, counts}'

URL=$(adi export_design "{\"design_id\":\"$ID\",\"format\":\"png\",\"scale\":2}" | jq -r .url)
curl -s -o lumen-instagram.png "$URL"
```

### 2. SaaS landing page with React export and screenshots

```bash
PAGE=$(adi create_ui_design '{
  "type": "landing_page",
  "description": "A premium SaaS landing page for an AI analytics product",
  "style": "minimal, editorial, sophisticated",
  "sections": ["hero", "features", "testimonials", "pricing", "faq", "footer"],
  "responsive": true,
  "brand": "Lumen"
}')
ID=$(echo "$PAGE" | jq -r .design_id)
HERO=$(echo "$PAGE" | jq -r '.screens[0].blocks[] | select(.type == "hero") | .block_id')

adi edit_ui_component "{\"design_id\":\"$ID\",\"operations\":[{\"op\":\"set_prop\",\"block_id\":\"$HERO\",\"path\":\"headline\",\"value\":\"Answers before the meeting ends\"}]}" > /dev/null

# desktop and mobile screenshots
adi take_design_screenshot "{\"design_id\":\"$ID\",\"viewports\":[\"desktop\",\"mobile\"]}" \
  | jq -r '.screenshots[] | "\(.viewport.name) \(.url)"' \
  | while read name url; do curl -s -o "lumen-$name.png" "$url"; done

adi inspect_design "{\"design_id\":\"$ID\"}" | jq '{score, passed, counts}'

# React project as a zip
URL=$(adi export_design "{\"design_id\":\"$ID\",\"format\":\"react\"}" | jq -r .url)
curl -s -o lumen-react.zip "$URL"

# or the source files inline, as JSON { "path": "content" }
adi export_design "{\"design_id\":\"$ID\",\"format\":\"react\",\"inline\":true}" | jq '.source_files | keys'
```

### 3. Multi-screen banking app on a design system

```bash
DS=$(adi create_design_system '{ "name": "Kite", "style": "fintech trust", "palette": ["#0B5FFF", "#FFB020"] }' | jq -r .design_system_id)

APP=$(adi create_mobile_app_design "{
  \"description\": \"A banking application\",
  \"brand\": \"Kite\",
  \"design_system_id\": \"$DS\",
  \"screens\": [\"Onboarding\", \"Login\", \"Registration\", \"Home dashboard\", \"Transaction history\", \"Transaction details\", \"Cards\", \"Transfers\", \"Profile\", \"Settings\"]
}")
ID=$(echo "$APP" | jq -r .design_id)
echo "$APP" | jq -r '.screens[] | "\(.screen_id) \(.name)"'

# the board with all screens
curl -s -o kite-all-screens.png "$(echo "$APP" | jq -r '.previews[0].url')"

# one screen
HOME_ID=$(echo "$APP" | jq -r '.screens[] | select(.name == "Home") | .screen_id')
URL=$(adi take_design_screenshot "{\"design_id\":\"$ID\",\"screen_id\":\"$HOME_ID\"}" | jq -r '.screenshots[0].url')
curl -s -o kite-home.png "$URL"

URL=$(adi export_design "{\"design_id\":\"$ID\",\"format\":\"react\"}" | jq -r .url)
curl -s -o kite-react.zip "$URL"
```

Notes for all three:

- Add `?images=inline` to a tool URL to receive the preview images as base64 in the response (`images[].data_base64`), which is what a vision-capable agent would look at.
- Parts 2 and 3 need Chrome on the API host. Without it the create calls still succeed and return a note, and the screenshot calls fail with `provider_unavailable`.
- On Windows use Git Bash or WSL for these snippets. In PowerShell, call `curl.exe` and build the JSON bodies in files.
- The full REST reference is in [../docs/api.md](../docs/api.md); MCP setup is in [../docs/mcp.md](../docs/mcp.md).
