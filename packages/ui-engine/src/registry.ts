import type { ComponentType } from 'react';
import * as web from './components/web';
import * as dash from './components/dashboard';
import * as mob from './components/mobile';
import { Custom } from './components/custom';

export type BlockFile = 'web' | 'dashboard' | 'mobile' | 'custom';
export interface BlockDef {
  /** Exported React component name. */
  name: string;
  file: BlockFile;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: ComponentType<any>;
  layout: 'page' | 'dashboard' | 'mobile' | 'any';
  variants?: string[];
  about: string;
  /** Prop names an agent will most often edit. */
  props: string[];
}
const def = (name: string, file: BlockFile, component: BlockDef['component'], layout: BlockDef['layout'], about: string, props: string[], variants?: string[]): BlockDef => ({ name, file, component, layout, about, props, variants });

/** Every block type the UI engine can render. The key is `UIBlock.type`. */
export const BLOCKS: Record<string, BlockDef> = {
  nav: def('Nav', 'web', web.Nav, 'page', 'Sticky top navigation with mobile menu.', ['brand', 'links', 'cta', 'secondaryCta']),
  hero: def('Hero', 'web', web.Hero, 'page', 'Page hero with headline, actions and a product visual.', ['headline', 'text', 'note', 'primary', 'secondary', 'proof', 'stats', 'visual', 'image'], ['split', 'centered', 'editorial']),
  logos: def('LogoCloud', 'web', web.LogoCloud, 'page', 'Row of customer / partner wordmarks.', ['title', 'names']),
  features: def('Features', 'web', web.Features, 'page', 'Feature list.', ['title', 'text', 'items'], ['grid', 'bento', 'rows']),
  steps: def('Steps', 'web', web.Steps, 'page', 'Numbered how-it-works sequence.', ['title', 'text', 'steps']),
  stats: def('Stats', 'web', web.Stats, 'page', 'Headline metrics.', ['title', 'items']),
  testimonials: def('Testimonials', 'web', web.Testimonials, 'page', 'Customer quotes.', ['title', 'items'], ['cards', 'spotlight']),
  pricing: def('Pricing', 'web', web.Pricing, 'page', 'Pricing tiers.', ['title', 'text', 'tiers', 'footnote']),
  faq: def('Faq', 'web', web.Faq, 'page', 'Accordion of questions (native details/summary).', ['title', 'text', 'items']),
  cta: def('Cta', 'web', web.Cta, 'page', 'Closing call-to-action band.', ['title', 'text', 'primary', 'secondary']),
  products: def('ProductGrid', 'web', web.ProductGrid, 'page', 'E-commerce product grid.', ['title', 'text', 'items']),
  gallery: def('Gallery', 'web', web.Gallery, 'page', 'Portfolio / case-study gallery.', ['title', 'text', 'items']),
  content: def('Content', 'web', web.Content, 'page', 'Text beside a visual.', ['title', 'paragraphs', 'visual', 'image', 'reverse', 'action']),
  footer: def('Footer', 'web', web.Footer, 'page', 'Site footer.', ['brand', 'tagline', 'columns', 'legal']),

  'd.kpis': def('KpiCards', 'dashboard', dash.KpiCards, 'dashboard', 'Row of KPI cards with deltas and sparklines.', ['items']),
  'd.chart': def('ChartCard', 'dashboard', dash.ChartCard, 'dashboard', 'Line or bar chart card.', ['title', 'subtitle', 'kind', 'labels', 'series', 'unit']),
  'd.donut': def('DonutCard', 'dashboard', dash.DonutCard, 'dashboard', 'Donut breakdown card.', ['title', 'segments', 'total', 'totalLabel']),
  'd.table': def('DataTable', 'dashboard', dash.DataTable, 'dashboard', 'Data table with status pills.', ['title', 'columns', 'rows', 'action']),
  'd.activity': def('ActivityList', 'dashboard', dash.ActivityList, 'dashboard', 'Recent activity feed.', ['title', 'items']),
  'd.progress': def('ProgressList', 'dashboard', dash.ProgressList, 'dashboard', 'Labelled progress bars.', ['title', 'items']),

  'm.header': def('MHeader', 'mobile', mob.MHeader, 'mobile', 'Screen header (compact or large title).', ['title', 'subtitle', 'back', 'action', 'large', 'avatar']),
  'm.onboarding': def('MOnboarding', 'mobile', mob.MOnboarding, 'mobile', 'Onboarding slide with art, progress and actions.', ['title', 'text', 'visual', 'step', 'steps', 'primary', 'secondary']),
  'm.form': def('MForm', 'mobile', mob.MForm, 'mobile', 'Form with fields and actions (login, sign-up).', ['title', 'text', 'fields', 'primary', 'link', 'alternatives', 'footnote', 'footnoteAction']),
  'm.balance': def('MBalance', 'mobile', mob.MBalance, 'mobile', 'Balance hero card with actions.', ['label', 'amount', 'delta', 'note', 'actions']),
  'm.actions': def('MQuickActions', 'mobile', mob.MQuickActions, 'mobile', 'Icon quick-action row.', ['items']),
  'm.list': def('MList', 'mobile', mob.MList, 'mobile', 'List rows with icon/avatar and trailing value.', ['title', 'action', 'items', 'card']),
  'm.card': def('MCard', 'mobile', mob.MCard, 'mobile', 'Payment card visual.', ['issuer', 'number', 'holder', 'expires', 'network', 'tone']),
  'm.chart': def('MChart', 'mobile', mob.MChart, 'mobile', 'Compact trend chart card.', ['title', 'value', 'note', 'data', 'labels']),
  'm.detail': def('MDetail', 'mobile', mob.MDetail, 'mobile', 'Detail summary with key/value rows.', ['amount', 'title', 'status', 'rows', 'icon']),
  'm.keypad': def('MKeypad', 'mobile', mob.MKeypad, 'mobile', 'Amount entry with number pad.', ['recipient', 'label', 'amount', 'note', 'primary']),
  'm.profile': def('MProfile', 'mobile', mob.MProfile, 'mobile', 'Profile header with stats.', ['name', 'detail', 'stats', 'action']),
  'm.settings': def('MSettings', 'mobile', mob.MSettings, 'mobile', 'Grouped settings rows with toggles.', ['groups']),
  'm.search': def('MSearch', 'mobile', mob.MSearch, 'mobile', 'Search field with optional filter button.', ['placeholder', 'filter']),
  'm.chips': def('MChips', 'mobile', mob.MChips, 'mobile', 'Horizontal filter chips.', ['options', 'active']),
  'm.products': def('MProducts', 'mobile', mob.MProducts, 'mobile', 'Two-column product grid.', ['title', 'action', 'items']),
  'm.feed': def('MFeed', 'mobile', mob.MFeed, 'mobile', 'Social feed posts.', ['items']),
  'm.stats': def('MStats', 'mobile', mob.MStats, 'mobile', 'Two-column stat tiles.', ['items']),
  'm.banner': def('MBanner', 'mobile', mob.MBanner, 'mobile', 'Inline promo / info banner.', ['title', 'text', 'action', 'icon', 'tone']),
  'm.button': def('MButton', 'mobile', mob.MButton, 'mobile', 'Bottom-anchored full-width button.', ['label', 'kind']),

  custom: def('Custom', 'custom', Custom, 'any', 'Bespoke component from a safe element tree ({tag, className, text, icon, children}).', ['tree', 'className']),
};

export const blockCatalog = () => Object.entries(BLOCKS).map(([type, d]) => ({ type, component: d.name, layout: d.layout, about: d.about, props: d.props, ...(d.variants ? { variants: d.variants } : {}) }));
export const SECTION_ALIASES: Record<string, string> = {
  navbar: 'nav', navigation: 'nav', header: 'nav', logo_cloud: 'logos', logos: 'logos', social_proof: 'logos', customers: 'logos',
  feature: 'features', benefits: 'features', how_it_works: 'steps', process: 'steps', metrics: 'stats', numbers: 'stats',
  testimonial: 'testimonials', reviews: 'testimonials', plans: 'pricing', questions: 'faq', faqs: 'faq', call_to_action: 'cta', signup: 'cta',
  product_grid: 'products', shop: 'products', collection: 'products', portfolio: 'gallery', work: 'gallery', projects: 'gallery', case_studies: 'gallery',
  about: 'content', story: 'content',
};
