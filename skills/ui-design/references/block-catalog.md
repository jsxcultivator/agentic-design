# UI types, block catalog and screen templates

Values come from `UI_TYPES` (`packages/ui-engine/src/compose.ts`), `BLOCKS` (`packages/ui-engine/src/registry.ts`), the prop interfaces in `packages/ui-engine/src/components/*.tsx` and the screen packs in `packages/ui-engine/src/mobile-content.ts`. At runtime, `search_assets` with `{"kind":"template"}` or `get_design_capabilities` with `{"section":"ui"}` returns the catalog.

## UI types (`type` on create_ui_design)

| type | Label | Layout | Default sections |
|---|---|---|---|
| `landing_page` | Landing page | page | nav, hero, logos, features, steps, testimonials, pricing, faq, cta, footer |
| `saas_website` | SaaS website | page | nav, hero, logos, features, steps, stats, testimonials, pricing, faq, cta, footer |
| `marketing_website` | Marketing website | page | nav, hero, logos, features, stats, testimonials, cta, footer |
| `ecommerce_website` | E-commerce website | page | nav, hero, products, features, content, testimonials, cta, footer |
| `portfolio_website` | Portfolio website | page | nav, hero, gallery, features, steps, testimonials, cta, footer |
| `dashboard` | Dashboard | dashboard | shell plus dashboard blocks for the detected domain |
| `admin_dashboard` | Admin dashboard | dashboard | shell plus dashboard blocks for the detected domain |
| `analytics_dashboard` | Analytics dashboard | dashboard | shell plus dashboard blocks for the detected domain |
| `web_app` | Web application | dashboard | shell plus dashboard blocks for the detected domain |
| `mobile_app` | Mobile application | mobile | screen set for the detected domain |

Accepted aliases for `type`: landing, website, saas, ecommerce, e-commerce, store, portfolio, marketing, admin, analytics, app, mobile, ios_app, android_app, webapp. Any other value is rejected.

Domain detection (drives default copy, the brand stand-in and screen sets) looks for keywords in `description` and `style`, checked in this order: finance (bank, fintech, finance, payment, wallet, invest, money, budget, crypto, trading), commerce (shop, store, e-commerce, ecommerce, commerce, fashion, product catalog, retail, marketplace, furniture, sneaker), portfolio (portfolio, studio, agency, designer, photographer, architect, freelance, creative), health (health, fitness, wellness, workout, meditation, clinic, medical, habit, nutrition), saas (saas, software, analytics, ai, platform, api, developer, tool, crm, dashboard, data, automation, productivity, startup), otherwise generic.

If no `brand` is given and none can be extracted from the description, a stand-in is used and reported in `notes`: Lumina (saas), Kite (finance), Field & Co (commerce), Studio North (portfolio), Tempo (health), Acme (generic).

## Shared prop types

- `Action`: `{ "label": string, "href"?: string }`
- `Visual`: one of `orbits`, `bars`, `blobs`, `grid`, `arcs`, `stack` (built-in vector visuals). `image` props take an image URL or data URL.
- `icon` props take an icon name from the bundled UI subset listed at the end of this file.

## Web sections (layout `page`)

Use these names in `sections` and as keys of `content`. A `nav` is added automatically when missing. Unknown section names are skipped with a note.

| Block type | Component | Purpose | Variants | Props |
|---|---|---|---|---|
| `nav` | Nav | Sticky top navigation with mobile menu. | - | brand: string; links?: Action[]; cta?: Action; secondaryCta?: Action |
| `hero` | Hero | Page hero with headline, actions and a product visual. | split, centered, editorial | headline: string; text?; note?; primary?: Action; secondary?: Action; proof?: string[]; stats?: {value, label}[]; visual?: "app" or Visual; image?: string; previewTitle?: string |
| `logos` | LogoCloud | Row of customer / partner wordmarks. | - | title?: string; names: string[] |
| `features` | Features | Feature list. | grid, bento, rows | title?; text?; items: {title, text, icon?}[]; visual?: Visual |
| `steps` | Steps | Numbered how-it-works sequence. | - | title?; text?; steps: {title, text}[] |
| `stats` | Stats | Headline metrics. | - | title?; items: {value, label}[] |
| `testimonials` | Testimonials | Customer quotes. | cards, spotlight | title?; items: {quote, name, role?}[] |
| `pricing` | Pricing | Pricing tiers. | - | title?; text?; tiers: {name, price, period?, description?, features: string[], cta: Action, featured?: boolean}[]; footnote? |
| `faq` | Faq | Accordion of questions (native details/summary). | - | title?; text?; items: {question, answer}[] |
| `cta` | Cta | Closing call-to-action band. | - | title: string; text?; primary?: Action; secondary?: Action |
| `products` | ProductGrid | E-commerce product grid. | - | title?; text?; items: {name, price?, tag?, image?, visual?: Visual, meta?}[] |
| `gallery` | Gallery | Portfolio / case-study gallery. | - | title?; text?; items: {title, category?, year?, image?, visual?: Visual}[] |
| `content` | Content | Text beside a visual. | - | title: string; paragraphs: string[]; visual?: Visual; image?; reverse?: boolean; action?: Action |
| `footer` | Footer | Site footer. | - | brand: string; tagline?; columns?: {title, links: string[]}[]; legal? |

Section aliases accepted in `sections`: navbar -> nav, navigation -> nav, header -> nav, logo_cloud -> logos, social_proof -> logos, customers -> logos, feature -> features, benefits -> features, how_it_works -> steps, process -> steps, metrics -> stats, numbers -> stats, testimonial -> testimonials, reviews -> testimonials, plans -> pricing, questions -> faq, faqs -> faq, call_to_action -> cta, signup -> cta, product_grid -> products, shop -> products, collection -> products, portfolio -> gallery, work -> gallery, projects -> gallery, case_studies -> gallery, about -> content, story -> content.

Default variant choice: hero starts with editorial on minimal or spacious themes, centered on grid themes, split otherwise; features start with bento (grid on compact themes); testimonials start with cards (spotlight on dark themes). Force one with `content.<section>.variant` at creation or `update_block` `variant` later.

## Dashboard blocks (layout `dashboard`)

Dashboard blocks sit in a 12 column grid. Every dashboard block also accepts `span` (1 to 12, default 12): it is layout data, not a component prop.

| Block type | Component | Purpose | Variants | Props |
|---|---|---|---|---|
| `d.kpis` | KpiCards | Row of KPI cards with deltas and sparklines. | - | items: {label, value, delta?, trend?: "up" or "down" or "flat", spark?: number[], icon?}[] |
| `d.chart` | ChartCard | Line or bar chart card. | - | title: string; subtitle?; kind?: "line" or "bar"; labels: string[]; series: {name, data: number[]}[]; unit? |
| `d.donut` | DonutCard | Donut breakdown card. | - | title: string; subtitle?; total?; totalLabel?; segments: {label, value: number}[] |
| `d.table` | DataTable | Data table with status pills. | - | title: string; subtitle?; action?; columns: {key, label, align?: "left" or "right", kind?: "text" or "status" or "user" or "strong"}[]; rows: Record<string, string>[] |
| `d.activity` | ActivityList | Recent activity feed. | - | title: string; action?; items: {title, text?, time?, icon?}[] |
| `d.progress` | ProgressList | Labelled progress bars. | - | title: string; subtitle?; items: {label, value: number (0 to 100), display?}[] |

Default dashboard composition: `d.kpis` (span 12), `d.chart` (8), `d.donut` (4), `d.table` (8), `d.activity` (4). For the commerce domain: `d.kpis` (12), `d.chart` (8), `d.progress` (4), `d.table` (12).

Dashboard shell (the screen's `shell`, set through `content.shell` at creation or the `update_screen` operation later): `brand`, `title`, `subtitle?`, `nav: {label, icon?, active?, badge?}[]`, `secondaryNav?`, `user?: {name, role?}`, `actions?: {label, icon?, primary?}[]`, `searchPlaceholder?`.

At creation, `content` for dashboards is keyed by block type (`"d.kpis"`, `"d.chart"`, ...) plus `shell`. An override applies to every block of that type.

## Mobile blocks (layout `mobile`)

Mobile screens are fixed 390 x 844 frames with hidden overflow. Content that does not fit is clipped, so keep each screen to what fits one frame.

| Block type | Component | Purpose | Variants | Props |
|---|---|---|---|---|
| `m.header` | MHeader | Screen header (compact or large title). | - | title: string; subtitle?; back?: boolean; action?: icon name; large?: boolean; avatar?: person name |
| `m.onboarding` | MOnboarding | Onboarding slide with art, progress and actions. | - | title: string; text: string; visual?: Visual; image?; step?: number; steps?: number; primary: string; secondary?: string |
| `m.form` | MForm | Form with fields and actions (login, sign-up). | - | title?; text?; fields: {label, placeholder?, value?, type?: "text" or "email" or "password" or "tel", icon?}[]; primary: string; link?; alternatives?: string[]; footnote?; footnoteAction? |
| `m.balance` | MBalance | Balance hero card with actions. | - | label: string; amount: string; delta?; note?; actions?: {label, icon}[] |
| `m.actions` | MQuickActions | Icon quick-action row. | - | items: {label, icon}[] |
| `m.list` | MList | List rows with icon/avatar and trailing value. | - | title?; action?; items: {title, subtitle?, value?, tone?: "positive" or "negative" or "neutral", icon?, avatar?: boolean, meta?}[]; card?: boolean |
| `m.card` | MCard | Payment card visual. | - | issuer; number; holder; expires; network? (default VISA); tone?: "brand" or "ink" |
| `m.chart` | MChart | Compact trend chart card. | - | title; value; note?; data: number[]; labels?: string[] |
| `m.detail` | MDetail | Detail summary with key/value rows. | - | icon?; amount?; title?; status?; rows: {label, value}[] |
| `m.keypad` | MKeypad | Amount entry with number pad. | - | recipient?: {name, detail}; label; amount; note?; primary: string |
| `m.profile` | MProfile | Profile header with stats. | - | name; detail?; stats?: {label, value}[]; action? |
| `m.settings` | MSettings | Grouped settings rows with toggles. | - | groups: {title?, items: {label, icon?, value?, toggle?: boolean, danger?: boolean}[]}[] |
| `m.search` | MSearch | Search field with optional filter button. | - | placeholder: string; filter?: boolean |
| `m.chips` | MChips | Horizontal filter chips. | - | options: string[]; active?: number (index) |
| `m.products` | MProducts | Two-column product grid. | - | title?; action?; items: {name, price, meta?, tag?, visual?: Visual, image?}[] |
| `m.feed` | MFeed | Social feed posts. | - | items: {name, time, text, likes, comments, visual?: Visual, image?}[] |
| `m.stats` | MStats | Two-column stat tiles. | - | items: {label, value, unit?, icon?, progress?: number}[] |
| `m.banner` | MBanner | Inline promo / info banner. | - | title; text?; action?; icon?; tone?: "accent" or "surface" |
| `m.button` | MButton | Bottom-anchored full-width button. | - | label: string; kind?: "primary" or "secondary" or "text" |

At creation, `content` for mobile apps is keyed by screen key, then block type: `{"home":{"m.balance":{"amount":"$12,480.20"}}}`.

Mobile screen shell: `tabs: {label, icon, active?}[]` and `padded?: boolean`.

## Custom block

| Block type | Component | Purpose | Props |
|---|---|---|---|
| `custom` | Custom | Bespoke component from a safe element tree ({tag, className, text, icon, children}). | tree: UINode; className? |

The tree format is documented in the adi-frontend-engineering skill (`references/custom-tree.md`).

## Mobile screen templates by domain

Screen names are normalised (lowercase, underscores) and aliases apply: signin, sign_in, auth -> login; signup, sign_up, registration -> register; dashboard, main, overview -> home; welcome, intro, splash -> onboarding; history, activity -> transactions; transaction -> transaction_detail; send, send_money, payment, pay -> transfer; card, wallet -> cards; account, me -> profile; preferences -> settings; product, item -> product_detail; basket, bag, checkout -> cart; browse, shop, catalog, timeline, feed -> home; inbox, chat -> messages; explore, search -> discover; workouts -> plan; progress, stats -> transactions.

A screen name with no template in the domain gets a starter layout (header, banner, list) and a note.

### Banking / finance

Default screens: onboarding, login, register, home, transactions, transaction_detail, cards, transfer, profile, settings. Tab bar: Home (home), Activity (transactions), Cards (cards), Profile (profile).

| Screen key | Blocks |
|---|---|
| `onboarding` | m.onboarding |
| `login` | m.header, m.form |
| `register` | m.header, m.form |
| `profile` | m.header, m.profile, m.settings |
| `settings` | m.header, m.settings |
| `home` | m.header, m.balance, m.actions, m.list |
| `transactions` | m.header, m.chart, m.chips, m.list |
| `transaction_detail` | m.header, m.detail, m.list |
| `cards` | m.header, m.card, m.actions, m.settings |
| `transfer` | m.header, m.keypad |

### E-commerce

Default screens: onboarding, login, home, product_detail, cart, profile, settings. Tab bar: Shop (home), Search (discover), Bag (cart), Profile (profile).

| Screen key | Blocks |
|---|---|
| `onboarding` | m.onboarding |
| `login` | m.header, m.form |
| `register` | m.header, m.form |
| `profile` | m.header, m.profile, m.settings |
| `settings` | m.header, m.settings |
| `home` | m.header, m.search, m.chips, m.products |
| `discover` | m.header, m.search, m.list |
| `product_detail` | m.header, custom, m.chips, m.button |
| `cart` | m.header, m.list, m.banner, m.detail, m.button |

### Health / fitness

Default screens: onboarding, login, home, plan, transactions, profile, settings. Tab bar: Today (home), Plan (plan), Progress (transactions), Profile (profile).

| Screen key | Blocks |
|---|---|
| `onboarding` | m.onboarding |
| `login` | m.header, m.form |
| `register` | m.header, m.form |
| `profile` | m.header, m.profile, m.settings |
| `settings` | m.header, m.settings |
| `home` | m.header, m.banner, m.stats, m.list |
| `plan` | m.header, m.chips, m.list, m.banner |
| `transactions` | m.header, m.chips, m.chart, m.stats |

### Social (description mentions social, community, chat, messaging, dating, network or feed)

Default screens: onboarding, login, home, discover, messages, profile, settings. Tab bar: Home (home), Discover (discover), Messages (messages), Profile (profile).

| Screen key | Blocks |
|---|---|
| `onboarding` | m.onboarding |
| `login` | m.header, m.form |
| `register` | m.header, m.form |
| `profile` | m.header, m.profile, m.settings |
| `settings` | m.header, m.settings |
| `home` | m.header, m.chips, m.feed |
| `discover` | m.header, m.search, m.list |
| `messages` | m.header, m.search, m.list |

### General

Default screens: onboarding, login, home, discover, profile, settings. Tab bar: Home (home), Browse (discover), Activity (transactions), Profile (profile).

| Screen key | Blocks |
|---|---|
| `onboarding` | m.onboarding |
| `login` | m.header, m.form |
| `register` | m.header, m.form |
| `profile` | m.header, m.profile, m.settings |
| `settings` | m.header, m.settings |
| `home` | m.header, m.banner, m.actions, m.list |
| `discover` | m.header, m.search, m.chips, m.list |
| `transactions` | m.header, m.list |

## Icons available in UI blocks

UI components render icons from a bundled subset (131 icons) so exported code has no icon dependency. (Graphics can use the full Lucide set of 1544 icons through icon elements.)

`arrow-right`, `arrow-left`, `arrow-up-right`, `arrow-down-left`, `arrow-up`, `arrow-down`, `check`, `chevron-right`, `chevron-down`, `chevron-left`, `x`, `menu`, `search`, `bell`, `user`, `users`, `settings`, `house`, `credit-card`, `wallet`, `send`, `plus`, `minus`, `star`, `heart`, `zap`, `shield`, `shield-check`, `lock`, `globe`, `chart-column`, `chart-line`, `chart-pie`, `trending-up`, `trending-down`, `layers`, `layout-dashboard`, `file-text`, `folder`, `calendar`, `clock`, `mail`, `message-circle`, `phone`, `map-pin`, `shopping-bag`, `shopping-cart`, `tag`, `package`, `truck`, `sparkles`, `cpu`, `database`, `cloud`, `code`, `terminal`, `git-branch`, `rocket`, `target`, `award`, `eye`, `eye-off`, `download`, `upload`, `share-2`, `ellipsis`, `log-out`, `circle-help`, `info`, `camera`, `image`, `play`, `repeat`, `refresh-cw`, `smartphone`, `fingerprint`, `qr-code`, `banknote`, `piggy-bank`, `receipt`, `landmark`, `coffee`, `utensils`, `car`, `plane`, `dumbbell`, `activity`, `flame`, `moon`, `sun`, `bookmark`, `compass`, `gift`, `percent`, `building-2`, `briefcase`, `graduation-cap`, `music`, `headphones`, `wifi`, `battery-full`, `signal`, `palette`, `pen-tool`, `wand-sparkles`, `bot`, `workflow`, `plug`, `key`, `link`, `circle`, `square`, `toggle-right`, `inbox`, `list`, `grid-2x2`, `sliders-horizontal`, `circle-check`, `circle-alert`, `trash-2`, `pencil`, `copy`, `external-link`, `thumbs-up`, `message-square`, `at-sign`, `hash`, `life-buoy`, `leaf`, `droplet`, `shirt`

## Viewports

| Name | Size | Device scale factor |
|---|---|---|
| `desktop` | 1440 x 900 | 1 |
| `laptop` | 1280 x 800 | 1 |
| `tablet` | 834 x 1112 | 1 |
| `mobile` | 390 x 844 | 2 |
