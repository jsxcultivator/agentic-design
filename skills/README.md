# Agent skills for ADI

Skills are instruction files that teach an agent how to do professional design work with the ADI tools. The MCP server gives an agent the tools; a skill gives it the working method: which tool to call when, what to pass, how to check the result, and when to stop.

Each skill is a folder with a `SKILL.md` (YAML frontmatter plus a Markdown body) and a `references/` folder with lookup tables generated from the ADI source code. The format is the Hermes skill format, which is also what Claude Code reads. Other agents can use the same text as a prompt.

The skills assume the ADI MCP server is connected (see [../docs/mcp.md](../docs/mcp.md)). They refer to tools by their bare names (`create_graphic`). Your client adds its own prefix, for example `mcp_adi_create_graphic` in Hermes or `mcp__adi__create_graphic` in Claude Code.

## The skills

| Folder | Skill name | Persona | What it covers |
|---|---|---|---|
| `graphic-design/` | `adi-graphic-design` | Graphic Designer | Marketing graphics, ads, posters, banners and slides: brief to checked, exported file. |
| `social-media/` | `adi-social-media` | Social Media Designer | Campaign sets across platforms: sizes, safe zones, resizing, multi-artboard designs, variations. |
| `ui-design/` | `adi-ui-design` | UI/UX Designer | Landing pages, websites, dashboards and mobile apps, with responsive and accessibility checks. |
| `branding/` | `adi-branding` | Brand Designer | Palette, design system, logo set, applications, and brand guidelines assembled from tool output. |
| `design-review/` | `adi-design-review` | Design Critic | The inspect and fix loop, reading issues, visual rubric, accessibility review, when to stop. |
| `design-systems/` | `adi-design-systems` | Design Systems Lead | Tokens in every format, theme changes, re-theming existing work, graphic and UI consistency. |
| `frontend-engineering/` | `adi-frontend-engineering` | Frontend Design Engineer | React and Tailwind v4 export, the exported project, bespoke components from safe trees, following a visual reference. |

Reference files:

| File | Content |
|---|---|
| `graphic-design/references/graphic-types-and-layouts.md` | Type presets and sizes, ad, poster and banner sizes, layout recipes, illustration styles, content fields |
| `graphic-design/references/graphic-operations.md` | Every `edit_graphic` operation, element types and properties, edit recipes |
| `social-media/references/platform-sizes.md` | Platform and ad sizes, resize modes, safe zone guidance |
| `ui-design/references/block-catalog.md` | UI types, every block with props and variants, mobile screen templates, bundled icons, viewports |
| `ui-design/references/ui-operations.md` | Every `edit_ui_component` operation, theme overrides, how `content` is keyed |
| `branding/references/themes-and-fonts.md` | Built-in themes with keywords, type pairings, bundled fonts, logo concepts, palette schemes |
| `branding/references/brand-guidelines-template.md` | Structure of a guidelines document and the tool output that fills it |
| `design-review/references/issue-codes.md` | All inspection issue codes with severity, thresholds and fixes |
| `design-review/references/review-rubric.md` | Visual scoring rubric and accessibility checklist |
| `design-systems/references/tokens.md` | Token structure, output formats with samples, theme resolution |
| `frontend-engineering/references/react-export.md` | Exported project structure, naming rules, generated file samples |
| `frontend-engineering/references/custom-tree.md` | The custom component tree format, allowed tags, theme utilities, icons |

Conventions used in every skill:

- Examples show tool arguments as JSON that is valid against the tool schemas.
- UPPER_CASE strings such as `DESIGN_ID`, `DESIGN_SYSTEM_ID` or `HERO_BLOCK_ID` are placeholders for ids returned by earlier calls.

## Installing

### 1. Hermes

Hermes loads skills from its skills directory, grouped in category folders. Copy (or symlink) each skill folder into a category folder there. The skills declare the category `creative`.

| Install | Skills directory |
|---|---|
| Default | `~/.hermes/skills/` |
| With `HERMES_HOME` set | `$HERMES_HOME/skills/` |
| A named profile | `~/.hermes/profiles/<profile>/skills/` |
| Windows (this repository's development machine) | `C:/Users/Administrator/AppData/Local/hermes/skills/` |

The folder name inside the category should match the skill name, so `skills/graphic-design` becomes `<skills dir>/creative/adi-graphic-design`.

bash (macOS, Linux, Git Bash):

```bash
# run from the repository root
DEST="${HERMES_HOME:-$HOME/.hermes}/skills/creative"
mkdir -p "$DEST"
for dir in skills/*/; do
  name="adi-$(basename "$dir")"
  rm -rf "$DEST/$name"
  cp -R "$dir" "$DEST/$name"
done
ls "$DEST"
```

To link instead of copy (so `git pull` updates the skills), replace the `cp` line with `ln -s "$(pwd)/${dir%/}" "$DEST/$name"`.

PowerShell (Windows):

```powershell
# run from the repository root
$dest = if ($env:HERMES_HOME) { "$env:HERMES_HOME\skills\creative" } else { "$env:LOCALAPPDATA\hermes\skills\creative" }
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Get-ChildItem -Directory skills | ForEach-Object {
  $target = Join-Path $dest ("adi-" + $_.Name)
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Copy-Item -Recurse $_.FullName $target
}
Get-ChildItem $dest
```

If your Hermes home is somewhere else, set `$dest` to `<hermes home>\skills\creative`.

Alternative without copying: if your Hermes configuration has a `skills.create_dir` setting, pointing it at this repository's `skills/` folder makes Hermes use that directory for skills. Check the Hermes documentation for your version before relying on this.

After installing, start a new Hermes session. The skills are listed by name (`adi-graphic-design`, ...) and loaded when a task matches their description, or on request ("load the adi-ui-design skill").

### 2. Claude Code

Claude Code reads skills from `~/.claude/skills/<name>/SKILL.md` (personal) or `.claude/skills/<name>/SKILL.md` inside a project. It uses the frontmatter `name` and `description` to decide when to load a skill, and reads the files in `references/` on demand.

bash:

```bash
# personal install; use DEST=".claude/skills" for a project-level install
DEST="$HOME/.claude/skills"
mkdir -p "$DEST"
for dir in skills/*/; do
  name="adi-$(basename "$dir")"
  rm -rf "$DEST/$name"
  cp -R "$dir" "$DEST/$name"
done
```

PowerShell:

```powershell
$dest = "$env:USERPROFILE\.claude\skills"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Get-ChildItem -Directory skills | ForEach-Object {
  $target = Join-Path $dest ("adi-" + $_.Name)
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Copy-Item -Recurse $_.FullName $target
}
```

Connect the ADI MCP server as well (`claude mcp add`, see [../docs/mcp.md](../docs/mcp.md)).

### 3. OpenAI Codex CLI and other agents that read AGENTS.md

These agents have no skill loader but read `AGENTS.md` from the project (and from the home configuration directory). Two options:

Reference the files, when the agent can read files in the workspace:

```markdown
## Design work with ADI

When asked for graphics, interfaces, branding or design review, use the ADI MCP tools.
Before starting, read the matching guide and follow it:

- Graphics, ads, posters: skills/graphic-design/SKILL.md
- Social campaign sets: skills/social-media/SKILL.md
- Landing pages, dashboards, mobile apps: skills/ui-design/SKILL.md
- Logo, palette, brand system: skills/branding/SKILL.md
- Reviewing or fixing a design: skills/design-review/SKILL.md
- Tokens and themes: skills/design-systems/SKILL.md
- Exporting React code, custom components: skills/frontend-engineering/SKILL.md

Lookup tables are in each skill's references/ folder.
```

Or paste the body of the one or two `SKILL.md` files you need (everything after the frontmatter) into `AGENTS.md`. Keep it to the skills in use: all seven together are long.

### 4. Any other agent

Skills are plain Markdown, so they work wherever you can supply instructions:

- **System prompt**: append the body of the relevant `SKILL.md`. Add reference files only when the task needs their tables.
- **Retrieval store**: index every `SKILL.md` and `references/*.md` file as documents. The frontmatter `description` and the "When to use" section are good retrieval keys.
- **Function-calling agents without MCP** (for example Qwen-based agents): load tool definitions from `GET /v1/tools` as described in [../docs/mcp.md](../docs/mcp.md), and put the skill text in the system prompt. The tool names in the skills match the REST tool names exactly.

## Keeping skills accurate

The reference tables (sizes, layouts, themes, fonts, blocks, icons) and every tool call in the examples were produced from, and executed against, the code in this repository at the time of writing. When you add a tool, layout recipe, theme, block or font, update the matching reference file. `get_design_capabilities` always reports what a running server really supports, and the skills tell agents to call it when unsure.
