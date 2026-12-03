# The custom component tree

Source: `packages/ui-engine/src/components/custom.tsx` and the `create_ui_component` tool in `packages/design-engine/src/tools-ui.ts`.

A tree is plain data describing markup. ADI renders it through an allow-list: only known tags and attributes are emitted. There is no way to pass JavaScript, event handlers, inline styles or arbitrary attributes, which is what makes it safe to accept from an agent.

## Where trees are used

| Use | How |
|---|---|
| A standalone component design | `create_ui_component` with `tree` |
| A bespoke section inside a page, dashboard or mobile screen | `edit_ui_component` `add_block` with `type: "custom"` and `props: { "tree": {...}, "className"?: "..." }` |
| A whole custom mobile screen | `create_mobile_app_design` `screens` entry `{ "name": "...", "blocks": [ { "type": "custom", "props": { "tree": {...} } } ] }` |

The style guide returned by `create_design_system` is itself built from a tree.

## Node format

```json
{
  "tag": "section",
  "className": "rounded-ui-lg border border-line bg-surface p-6",
  "text": "Optional text content",
  "icon": "sparkles",
  "href": "#pricing",
  "src": "https://example.com/photo.jpg",
  "alt": "Description of the image",
  "children": [ { "tag": "p", "text": "Child node" } ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `tag` | string | Element name. Must be on the allow-list below; anything else (or no tag) renders a `div`. |
| `className` | string | Tailwind CSS v4 classes. Compiled in-process from the classes present in the tree. |
| `text` | string | Text content, rendered before the children. Always escaped. |
| `icon` | string | Icon name from the bundled subset. With no `tag`, `text` or `children`, the node renders only the icon (use `className` to size and colour it). Otherwise the icon is rendered at the start of the element. |
| `href` | string | Only on `a`. Missing or disallowed values become `#`. |
| `src`, `alt` | string | Only on `img`. `alt` defaults to an empty string. |
| `children` | node[] | Nested nodes. |

Allowed tags:

`div`, `section`, `article`, `header`, `footer`, `nav`, `main`, `aside`, `h1`, `h2`, `h3`, `h4`, `p`, `span`, `a`, `ul`, `ol`, `li`, `button`, `img`, `figure`, `figcaption`, `blockquote`, `strong`, `em`, `small`, `label`, `hr`, `dl`, `dt`, `dd`, `time`, `code`

Allowed URL forms for `href` and `src`: `https:`, `http:`, `mailto:`, `tel:`, `#fragment`, `/path`, and `data:image/png`, `jpeg`, `webp` or `gif`. Other schemes are dropped.

Notes:

- `button` always renders with `type="button"`.
- `img` and `hr` take no children.
- There are no form inputs, tables, SVG, video or iframes in the format. For data tables and charts use the dashboard blocks.
- Remote images referenced by `src` do not load in ADI screenshots, because the renderer blocks all network requests. They do load in exported code. Use a data URL when the image must appear in the screenshot.

## Theme utilities

Use these so the component follows the design's theme and re-skins with it:

| Purpose | Classes |
|---|---|
| Backgrounds | `bg-bg`, `bg-surface`, `bg-surface2`, `bg-brand`, `bg-accent`, `bg-ink`, `bg-brand-50` to `bg-brand-950` |
| Text | `text-ink`, `text-muted`, `text-brand`, `text-on-brand`, `text-on-accent`, `text-bg`, `text-success`, `text-warning`, `text-danger` |
| Borders | `border-line`, `border-brand` |
| Radius | `rounded-ui`, `rounded-ui-sm`, `rounded-ui-lg`, `rounded-pill` |
| Shadows | `shadow-soft`, `shadow-lift` |
| Headings | `display` (the theme's display font, weight, tracking and case in one class) |
| Fonts | `font-sans` (body), `font-mono` |

Everything else in Tailwind v4 works too: layout (`flex`, `grid`, `gap-4`), spacing, sizing (`size-11`, `h-11`), typography (`text-lg`, `font-semibold`, `leading-relaxed`), responsive prefixes (`sm:`, `md:`, `lg:`), opacity modifiers (`bg-brand/10`) and arbitrary values (`text-[15px]`).

## Patterns

Card with icon, title and text:

```json
{
  "tag": "article", "className": "rounded-ui-lg border border-line bg-surface p-6 shadow-soft",
  "children": [
    { "tag": "span", "className": "flex size-11 items-center justify-center rounded-ui bg-brand/10 text-brand", "children": [ { "icon": "shield-check" } ] },
    { "tag": "h3", "className": "mt-4 text-lg font-semibold", "text": "SOC 2 Type II" },
    { "tag": "p", "className": "mt-2 leading-relaxed text-muted", "text": "Audited every year. Reports available under NDA." }
  ]
}
```

Responsive three column grid:

```json
{
  "tag": "section", "className": "grid gap-4 sm:grid-cols-2 lg:grid-cols-3",
  "children": [
    { "className": "rounded-ui border border-line bg-surface p-5", "children": [ { "tag": "p", "className": "display text-4xl", "text": "12" }, { "tag": "p", "className": "mt-1 text-sm text-muted", "text": "Regions" } ] },
    { "className": "rounded-ui border border-line bg-surface p-5", "children": [ { "tag": "p", "className": "display text-4xl", "text": "60 s" }, { "tag": "p", "className": "mt-1 text-sm text-muted", "text": "Check interval" } ] },
    { "className": "rounded-ui border border-line bg-surface p-5", "children": [ { "tag": "p", "className": "display text-4xl", "text": "99.99%" }, { "tag": "p", "className": "mt-1 text-sm text-muted", "text": "Uptime" } ] }
  ]
}
```

Button row:

```json
{
  "className": "flex flex-wrap items-center gap-3",
  "children": [
    { "tag": "a", "href": "#", "className": "inline-flex h-11 items-center rounded-pill bg-brand px-5 text-[15px] font-medium text-on-brand", "text": "Primary action" },
    { "tag": "a", "href": "#", "className": "inline-flex h-11 items-center rounded-pill border border-line bg-surface px-5 text-[15px] font-medium", "text": "Secondary" }
  ]
}
```

Brand panel with a quote:

```json
{
  "tag": "figure", "className": "rounded-ui-lg bg-brand p-8 text-on-brand sm:p-12",
  "children": [
    { "tag": "blockquote", "className": "display text-2xl leading-snug sm:text-3xl", "text": "We found the outage in two minutes instead of two hours." },
    { "tag": "figcaption", "className": "mt-6 text-sm opacity-80", "text": "Dana Okafor, Head of Platform" }
  ]
}
```

## Accessibility in trees

- Give every `img` an `alt` (empty string for decoration). Inspection reports `missing_alt` only when the attribute is absent, and the renderer always writes one, so this is on you to make meaningful.
- Keep heading order: one `h1` per page (usually the hero supplies it), so custom sections should start at `h2` or `h3`.
- Make link and button targets at least 44 px high on mobile (`h-11` is 44 px).
- Use `text-muted` only on `bg-bg` or `bg-surface` where the theme guarantees contrast. On `bg-brand` use `text-on-brand`.

## In exported code

A custom block becomes:

```tsx
<Custom {...content.custom} />
```

with `export const custom: CustomProps = { "tree": { ... } }` in the content file and `src/components/custom.tsx` included in the project. When the component needs behaviour, rewrite it as a normal React component using the same classes.

## Icons available in trees and UI blocks

Unknown names render a plain circle.

`arrow-right`, `arrow-left`, `arrow-up-right`, `arrow-down-left`, `arrow-up`, `arrow-down`, `check`, `chevron-right`, `chevron-down`, `chevron-left`, `x`, `menu`, `search`, `bell`, `user`, `users`, `settings`, `house`, `credit-card`, `wallet`, `send`, `plus`, `minus`, `star`, `heart`, `zap`, `shield`, `shield-check`, `lock`, `globe`, `chart-column`, `chart-line`, `chart-pie`, `trending-up`, `trending-down`, `layers`, `layout-dashboard`, `file-text`, `folder`, `calendar`, `clock`, `mail`, `message-circle`, `phone`, `map-pin`, `shopping-bag`, `shopping-cart`, `tag`, `package`, `truck`, `sparkles`, `cpu`, `database`, `cloud`, `code`, `terminal`, `git-branch`, `rocket`, `target`, `award`, `eye`, `eye-off`, `download`, `upload`, `share-2`, `ellipsis`, `log-out`, `circle-help`, `info`, `camera`, `image`, `play`, `repeat`, `refresh-cw`, `smartphone`, `fingerprint`, `qr-code`, `banknote`, `piggy-bank`, `receipt`, `landmark`, `coffee`, `utensils`, `car`, `plane`, `dumbbell`, `activity`, `flame`, `moon`, `sun`, `bookmark`, `compass`, `gift`, `percent`, `building-2`, `briefcase`, `graduation-cap`, `music`, `headphones`, `wifi`, `battery-full`, `signal`, `palette`, `pen-tool`, `wand-sparkles`, `bot`, `workflow`, `plug`, `key`, `link`, `circle`, `square`, `toggle-right`, `inbox`, `list`, `grid-2x2`, `sliders-horizontal`, `circle-check`, `circle-alert`, `trash-2`, `pencil`, `copy`, `external-link`, `thumbs-up`, `message-square`, `at-sign`, `hash`, `life-buoy`, `leaf`, `droplet`, `shirt`
