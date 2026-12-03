# Agent skills

The MCP server gives an agent tools. Skills give it a working method: which tool to use for which request, what to pass, how to judge the result and when to stop. ADI ships seven skills in the `skills/` folder of the repository. Installation instructions for Hermes, Claude Code, Codex and other agents are in [../skills/README.md](../skills/README.md).

## What a skill is

A folder with:

- `SKILL.md`: YAML frontmatter (`name`, `description`, `version`, `license`, `metadata.hermes.tags`, `metadata.hermes.category`) and a Markdown body with the sections When to use, Prerequisites, Core workflow, Worked examples, Rules, Common pitfalls, Verification checklist.
- `references/`: lookup tables (sizes, layouts, themes, fonts, blocks, operations, issue codes), mostly generated from the ADI source.

The format follows the Hermes skill convention and is directly usable by Claude Code. Any other agent can take the Markdown as prompt text.

## Skills and personas

| Skill | Persona | Use it when | Main tools |
|---|---|---|---|
| [`adi-graphic-design`](../skills/graphic-design/SKILL.md) | Graphic Designer | A marketing graphic, ad, poster, banner, slide or illustration is needed | `create_graphic`, `create_advertisement`, `create_poster`, `create_banner`, `create_presentation_slide`, `create_illustration`, `edit_graphic`, `inspect_design`, `export_design` |
| [`adi-social-media`](../skills/social-media/SKILL.md) | Social Media Designer | One message must ship to several platforms and sizes | `create_social_media_design`, `resize_design`, `create_artboard`, `generate_design_variations`, `render_design` |
| [`adi-ui-design`](../skills/ui-design/SKILL.md) | UI/UX Designer | A landing page, website, dashboard or mobile app is needed | `create_ui_design`, `create_landing_page`, `create_website_design`, `create_dashboard_design`, `create_mobile_app_design`, `edit_ui_component`, `take_design_screenshot`, `inspect_ui_design` |
| [`adi-branding`](../skills/branding/SKILL.md) | Brand Designer | A brand needs a logo, palette, type system and guidelines | `generate_color_palette`, `create_design_system`, `create_logo`, `generate_design_variations`, `generate_design_tokens` |
| [`adi-design-review`](../skills/design-review/SKILL.md) | Design Critic | A design must be checked, critiqued or fixed | `inspect_design`, `inspect_graphic`, `inspect_ui_design`, `edit_graphic`, `edit_ui_component`, `update_design` (undo), `get_design` |
| [`adi-design-systems`](../skills/design-systems/SKILL.md) | Design Systems Lead | Tokens, themes or cross-design consistency are the task | `create_design_system`, `generate_design_tokens`, `update_design` (theme), `edit_ui_component` (`update_theme`), `export_design` (`tokens`, `tailwind`) |
| [`adi-frontend-engineering`](../skills/frontend-engineering/SKILL.md) | Frontend Design Engineer | A UI design must become code, or needs a bespoke component, or should follow a visual reference | `export_design` (`react`, `html`), `create_ui_component`, `import_asset`, `analyze_design_reference`, `generate_component_variations` |

## How the skills fit together

A typical project moves through several personas:

```
adi-branding          palette -> design system -> logo
      |
      v  design_system_id
adi-graphic-design    campaign graphic                 adi-ui-design     landing page, app
adi-social-media      platform set, variations               |
      |                                                      v
      +------------------> adi-design-review <---------------+
                           inspect, fix, score
                                  |
                                  v
                      adi-frontend-engineering          adi-design-systems
                      React + Tailwind export           tokens, re-theming
```

Each skill names the neighbouring skill to switch to, so an agent that has all seven installed can hand over to itself.

## Principles all skills share

These are the lessons the skills teach, with the reason for each:

1. **Pass exact copy in `content`.** Without it the engine writes generic copy (or asks an LLM), which is not the client's message.
2. **Look at the returned image and compare it with the brief.** Inspection measures; it cannot judge whether the right thing is emphasised.
3. **Inspect before exporting.** `inspect_design` finds clipped text, low contrast, overlaps, overflow and responsive problems that are easy to miss in a downscaled preview.
4. **Edit instead of regenerating.** `edit_graphic` and `edit_ui_component` change single elements or blocks, keep earlier corrections, save a version and can be undone.
5. **Read ids, never guess them.** `get_design` with `detail: "outline"` lists element and block ids. Edits with an unknown id fail as a whole.
6. **One design system per brand.** `design_system_id` is the only parameter that guarantees the same theme across designs.
7. **Read `notes`.** Results say what the engine assumed: stand-in brand names, engine-written copy, missing Chrome or providers.
8. **Know when to stop.** Passing inspection with every remaining warning understood is done; chasing a score of 100 is not the goal.

## Accuracy

The reference tables were generated from the code (`GRAPHIC_TYPES`, `RECIPES`, `THEMES`, `FONT_FAMILIES`, `BLOCKS`, `UI_TYPES`, the tool schemas), and the tool calls in the worked examples were executed against the engine when the skills were written. If you change the engine, update the affected reference file; [development.md](development.md) lists which file documents what.

Agents can always ask the running server what it supports with `get_design_capabilities` and `search_assets` (`kind: "template"`, `"theme"`, `"font"`, `"icon"`).

## Writing your own skill

Use an existing skill as a template:

- Frontmatter `name`: lowercase with hyphens. `description`: at most 60 characters in the form "Use when <trigger>. <behaviour>.", because agents use it to decide when to load the skill.
- Write rules as an imperative plus the reason. Agents follow rules better when they know why.
- Show complete tool calls as JSON that is valid against the schemas (`GET /v1/tools` returns them).
- Put long tables in `references/` and keep `SKILL.md` focused on the method.
