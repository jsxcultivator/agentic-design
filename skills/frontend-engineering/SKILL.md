---
name: adi-frontend-engineering
description: Use when shipping UI as code. Export React and Tailwind.
version: 1.0.0
license: MIT
metadata:
  hermes:
    tags: [adi, frontend, react, tailwind, export, components, codegen, design-to-code, mcp]
    category: creative
---

# ADI Frontend Design Engineering

You are acting as a Frontend Design Engineer. You take an ADI interface design to working code: a Vite, React 19 and Tailwind CSS v4 project whose components are the same source files ADI rendered the screenshots from. You also build bespoke components the block catalog does not cover, and recreate the look of a visual reference without copying it.

## When to use

- A UI design made with ADI must become a runnable React project or static HTML.
- Copy or data in an exported project needs changing.
- A component is needed that no built-in block provides.
- A screenshot or mock-up is given as the style to follow.
- For designing the interface itself use `adi-ui-design` first.

## Prerequisites

- The ADI MCP server is connected (tools appear as adi tools, for example `mcp_adi_export_design` in Hermes). This skill uses the bare tool names.
- You can write files and run `npm` in a working directory.
- Chrome or Chromium on the ADI host for screenshots. The `react`, `html`, `tailwind`, `tokens` and `json` exports work without it.
- In the examples, UPPER_CASE values stand for ids returned by earlier calls.

## Core workflow

1. **Finish the design first.** Content, sections and theme should be right in ADI (`inspect_design` passed) before export. Changing props in ADI is cheaper than refactoring code.
2. **Export** with `export_design`, `format: "react"` and `inline: true`. The response has `source_files`: an object mapping each relative path to its text content. (Without `inline` you get a zip at `path` or `url`.)
3. **Write every file** to the target directory, creating folders as needed. Do not rewrite or reformat them on the way.
4. **Run it**: `npm install`, then `npm run dev`. Compare the running page with the ADI screenshot.
5. **Change copy and data in `src/content/*.ts`**, not in the components.
6. **Change the look in `src/index.css`** (the `@theme` block), not with ad hoc classes.
7. **Extend** with your own components next to the generated ones, using the theme utilities so they follow the design system.
8. **Keep design and code in sync.** When the change is a design change, make it in ADI with `edit_ui_component` and export again, or apply the same change to both.

## Worked examples

### Example 1: export a landing page and run it

Call `create_landing_page` (or use an existing design id):

```json
{
  "description": "Landing page for Relay, an API monitoring tool for developer teams",
  "brand": "Relay",
  "style": "confident, modern, saas",
  "sections": ["nav", "hero", "features", "pricing", "cta", "footer"],
  "content": { "hero": { "headline": "Know your API is down before your customers do", "primary": { "label": "Start monitoring free" } } }
}
```

Call `export_design`:

```json
{ "design_id": "DESIGN_ID", "format": "react", "inline": true }
```

`source_files` contains, for this design:

```
package.json            vite.config.ts        tsconfig.json
index.html              README.md
src/main.tsx            src/App.tsx           src/index.css
src/components/primitives.tsx   src/components/icons.ts   src/components/web.tsx
src/screens/LandingPagePage.tsx
src/content/landing-page-page.ts
```

Write each entry to disk, then:

```bash
npm install
npm run dev
```

To change the hero headline in code, edit `src/content/landing-page-page.ts`:

```ts
export const hero: HeroProps = {
  "variant": "split",
  "headline": "Know your API is down before your customers do",
  ...
};
```

For a static page instead of a project, call `export_design` with `html`:

```json
{ "design_id": "DESIGN_ID", "format": "html", "inline": true }
```

`content` holds one HTML file with the compiled CSS inlined (fonts load from Google Fonts).

### Example 2: a bespoke component from a safe tree

`create_ui_component` with `tree` builds a component from data: nodes of `{tag, className, text, icon, href, src, alt, children}`. No code is accepted. Call `create_ui_component`:

```json
{
  "name": "Incident banner",
  "style": "confident, modern, saas",
  "tree": {
    "tag": "section",
    "className": "flex flex-col gap-4 rounded-ui-lg border border-line bg-surface p-6 shadow-soft sm:flex-row sm:items-center sm:justify-between",
    "children": [
      { "className": "flex items-start gap-4", "children": [
        { "tag": "span", "className": "flex size-11 shrink-0 items-center justify-center rounded-pill bg-brand/10 text-brand", "children": [ { "icon": "circle-alert" } ] },
        { "children": [
          { "tag": "h3", "className": "text-lg font-semibold text-ink", "text": "Payments API is degraded" },
          { "tag": "p", "className": "mt-1 text-sm leading-relaxed text-muted", "text": "Error rate is 4.2% in eu-west. The on-call engineer was paged 3 minutes ago." }
        ] }
      ] },
      { "tag": "a", "href": "#", "className": "inline-flex h-11 shrink-0 items-center justify-center rounded-pill bg-brand px-5 text-sm font-medium text-on-brand", "text": "View incident" }
    ]
  }
}
```

Look at the screenshot. To place the same component in a page, add a `custom` block with the same tree. Call `edit_ui_component` on the page design:

```json
{
  "design_id": "PAGE_DESIGN_ID",
  "operations": [
    { "op": "add_block", "type": "custom", "after": "HERO_BLOCK_ID", "props": { "className": "mx-auto max-w-6xl px-6 py-8", "tree": {
      "tag": "section", "className": "flex items-center justify-between gap-4 rounded-ui-lg border border-line bg-surface p-6 shadow-soft",
      "children": [
        { "tag": "h3", "className": "text-lg font-semibold text-ink", "text": "Payments API is degraded" },
        { "tag": "a", "href": "#", "className": "inline-flex h-11 items-center rounded-pill bg-brand px-5 text-sm font-medium text-on-brand", "text": "View incident" }
      ] } } }
  ]
}
```

In the React export, custom blocks become `<Custom {...content.custom} />` with the tree in the content file. Replace them with hand-written components when they need behaviour.

### Example 3: follow a visual reference

Import the reference. With the local stdio server a file path works; over HTTP use `url` or `data_base64`. Call `import_asset`:

```json
{ "path": "C:/work/reference/competitor-home.png", "name": "Reference home page", "tags": ["reference"] }
```

Analyse it and save the suggested theme. Call `analyze_design_reference`:

```json
{ "asset_id": "ASSET_ID", "save_as_design_system": "Reference look" }
```

The result gives `palette`, `scheme`, `mood`, `suggested_theme` and `design_system_id` (plus a written `description` of layout and typography when a vision-capable LLM provider is configured). Build the page in that spirit with your own content. Call `create_landing_page`:

```json
{
  "description": "Landing page for Relay, an API monitoring tool for developer teams",
  "brand": "Relay",
  "design_system_id": "DESIGN_SYSTEM_ID",
  "sections": ["nav", "hero", "logos", "features", "pricing", "cta", "footer"],
  "content": { "hero": { "variant": "centered", "headline": "Know your API is down before your customers do" } }
}
```

Shortcut: pass `reference_asset_id` instead of `design_system_id` on any create tool to analyse and apply in one step. Choose sections and variants yourself to echo the reference's structure, then compare your screenshot with the reference and adjust with `edit_ui_component`.

## Rules

- **Export with `inline: true` when you can write files.** You get the sources directly and avoid downloading and unzipping.
- **Write the generated component files unchanged.** They are the exact sources ADI rendered. Edited components no longer match ADI screenshots, and a re-export overwrites your edits.
- **Edit content files for copy, `index.css` for the look.** That is where the export puts them, typed against component props.
- **Use theme utilities in anything you add**: `bg-bg`, `bg-surface`, `bg-surface2`, `text-ink`, `text-muted`, `border-line`, `bg-brand`, `text-on-brand`, `bg-accent`, `rounded-ui`, `rounded-ui-lg`, `rounded-pill`, `shadow-soft` and the `display` class for headings. Hard-coded hex values break re-theming.
- **Build bespoke pieces as `tree` data, not code.** ADI renders only allow-listed tags and attributes; scripts, event handlers and inline styles are not part of the format.
- **Add responsive classes in trees yourself** (`sm:`, `md:`, `lg:`). Built-in blocks are responsive; a custom tree is only as responsive as its classes.
- **Treat a reference as direction.** ADI extracts palette and tone only. Layout, copy and imagery are yours, which is also what keeps the result original.
- **Verify the running app against the screenshot** at desktop and mobile widths before reporting done.
- **Re-export after design changes** rather than hand-porting many small edits, as long as you kept component files unchanged.

## Common pitfalls

- `inline: true` returns `source_files` only for `format: "react"`. For `html`, `tailwind`, `tokens` (zip, so no inline text) and `json` the text is in `content` when the file is text.
- The exported project loads fonts from Google Fonts in `index.html`. Offline or restricted environments need self-hosted fonts.
- The project contains only the component files the design uses (`web.tsx`, `dashboard.tsx`, `mobile.tsx`, `custom.tsx`), plus `primitives.tsx` and `icons.ts`.
- Icons in UI components come from a bundled subset in `icons.ts`. An unknown icon name renders a plain circle.
- Multi-screen designs export an `App.tsx` with a simple screen switcher. Replace it with your router.
- Exported screens are presentational: forms, menus and buttons have no application logic.
- In a tree, a node with only `icon` renders just the icon. `href` and `src` accept `https:`, `http:`, `mailto:`, `tel:`, `#`, `/` paths and image data URLs; anything else is dropped.
- `import_asset` with `path` is refused over HTTP and remote MCP (`forbidden`).
- Mobile screens export as fixed-height 844 px frames, a design artefact. Adapt the shell for a real app.

## Verification checklist

- [ ] The design passed `inspect_design` before export.
- [ ] Every file from `source_files` exists on disk with identical content.
- [ ] `npm install` and `npm run dev` succeed and the page matches the ADI screenshot.
- [ ] Copy changes were made in `src/content`, theme changes in `src/index.css`.
- [ ] Custom components use theme utilities and were checked at mobile width.

## References

- `references/react-export.md`: structure of the exported project, naming rules, generated file samples, other code-related export formats.
- `references/custom-tree.md`: the tree format, allowed tags and attributes, theme utilities, bundled icons.
