/**
 * Default copy and data for generated interfaces, grouped by domain.
 * Agents normally override this through `content`; these defaults exist so a bare
 * brief still produces a coherent, specific design instead of lorem ipsum.
 */
type P = Record<string, unknown>;
export type Domain = 'saas' | 'finance' | 'commerce' | 'portfolio' | 'health' | 'generic';

export function detectDomain(text: string): Domain {
  const s = ` ${text.toLowerCase()} `;
  const has = (...w: string[]) => w.some((k) => s.includes(k));
  if (has('bank', 'fintech', 'finance', 'payment', 'wallet', 'invest', 'money', 'budget', 'crypto', 'trading')) return 'finance';
  if (has('shop', 'store', 'e-commerce', 'ecommerce', 'commerce', 'fashion', 'product catalog', 'retail', 'marketplace', 'furniture', 'sneaker')) return 'commerce';
  if (has('portfolio', 'studio', 'agency', 'designer', 'photographer', 'architect', 'freelance', 'creative')) return 'portfolio';
  if (has('health', 'fitness', 'wellness', 'workout', 'meditation', 'clinic', 'medical', 'habit', 'nutrition')) return 'health';
  if (has('saas', 'software', 'analytics', 'ai ', ' ai', 'platform', 'api', 'developer', 'tool', 'crm', 'dashboard', 'data', 'automation', 'productivity', 'startup')) return 'saas';
  return 'generic';
}

const year = '2026';

export function landingContent(domain: Domain, brand: string): Record<string, P> {
  const B = brand;
  const base: Record<string, P> = {
    nav: { brand: B, links: [{ label: 'Product' }, { label: 'Customers' }, { label: 'Pricing' }, { label: 'Docs' }], cta: { label: 'Start free' }, secondaryCta: { label: 'Sign in' } },
    hero: {
      headline: 'See what your data is trying to tell you', note: 'New: anomaly alerts in Slack',
      text: `${B} turns scattered product and revenue data into answers your whole team can act on, in minutes instead of quarters.`,
      primary: { label: 'Start free' }, secondary: { label: 'Book a demo' }, proof: ['14-day trial', 'No credit card', 'SOC 2 Type II'],
      stats: [{ value: '4.2x', label: 'Faster time to insight' }, { value: '38%', label: 'Fewer ad-hoc data requests' }, { value: '2,400+', label: 'Teams on the platform' }, { value: '99.99%', label: 'Uptime, measured monthly' }],
      visual: 'app', previewTitle: 'Overview',
    },
    logos: { title: 'Trusted by product teams at', names: ['Northwind', 'Lumen', 'Atlas & Co', 'Parallel', 'Quanta', 'Hexa'] },
    features: {
      title: 'Everything between a question and a decision', text: 'Connect your stack once. Ask in plain language. Share answers that stay current.',
      items: [
        { icon: 'sparkles', title: 'Ask in plain language', text: 'Type a question and get a chart with the query behind it, so analysts can verify and everyone else can move.' },
        { icon: 'plug', title: 'Connect in minutes', text: 'Native connectors for your warehouse, billing and product events. No pipelines to babysit.' },
        { icon: 'bell', title: 'Alerts that explain themselves', text: 'When a metric moves, you get the segment that caused it, not just a red number.' },
        { icon: 'users', title: 'Built for whole teams', text: 'Shared definitions keep revenue, growth and product reading the same numbers.' },
        { icon: 'shield-check', title: 'Governed by default', text: 'Row-level permissions, audit logs and SSO are included on every plan.' },
        { icon: 'workflow', title: 'Fits your workflow', text: 'Send insights to Slack, Notion and email on a schedule or the moment something changes.' },
      ],
    },
    steps: { title: 'Live in an afternoon', steps: [
      { title: 'Connect your sources', text: 'Authorise your warehouse and tools. We map the schema automatically.' },
      { title: 'Define what matters', text: 'Pick from proven metric templates or bring your own SQL definitions.' },
      { title: 'Share and act', text: 'Publish live dashboards and set alerts for the numbers you cannot miss.' },
    ] },
    stats: { items: [{ value: '4.2x', label: 'Faster time to insight' }, { value: '38%', label: 'Fewer ad-hoc requests' }, { value: '2,400+', label: 'Teams on the platform' }, { value: '99.99%', label: 'Uptime' }] },
    testimonials: { title: 'Teams that stopped guessing', items: [
      { quote: `We replaced three dashboards and a weekly meeting with ${B}. The team now finds churn signals before finance does.`, name: 'Maya Okafor', role: 'VP Product, Lumen' },
      { quote: 'Setup took one afternoon. By Friday our support leads were answering their own data questions.', name: 'Daniel Reyes', role: 'Head of Data, Parallel' },
      { quote: 'The alerts tell us why a number moved. That alone saved our growth team a day every week.', name: 'Priya Natarajan', role: 'Growth Lead, Quanta' },
    ] },
    pricing: { title: 'Pricing that scales with your team', text: 'Start free. Upgrade when the answers start paying for themselves.', footnote: 'All plans include unlimited viewers. Prices in USD, billed annually.', tiers: [
      { name: 'Starter', price: '$0', period: 'forever', description: 'For individuals exploring their first data source.', features: ['1 data source', '3 dashboards', 'Daily refresh', 'Community support'], cta: { label: 'Start free' } },
      { name: 'Team', price: '$49', period: 'per editor / month', description: 'For teams that make decisions together.', features: ['Unlimited sources', 'Unlimited dashboards', 'Hourly refresh and alerts', 'Slack and Notion delivery', 'Priority support'], cta: { label: 'Start 14-day trial' }, featured: true },
      { name: 'Enterprise', price: 'Custom', description: 'For organisations with advanced security needs.', features: ['SSO and SCIM', 'Row-level security', 'Dedicated environment', 'Uptime SLA', 'Named success manager'], cta: { label: 'Talk to sales' } },
    ] },
    faq: { title: 'Questions, answered', text: 'Anything else? Our team replies within one business day.', items: [
      { question: 'How long does setup take?', answer: 'Most teams connect their first source and publish a dashboard in under an hour. No engineering work is required for supported connectors.' },
      { question: 'Where is my data stored?', answer: 'Queries run in your warehouse. We store only metadata and cached results, encrypted at rest and in transit.' },
      { question: 'Can I invite people who only view dashboards?', answer: 'Yes. Viewers are free and unlimited on every plan, including Starter.' },
      { question: 'What happens when my trial ends?', answer: 'You move to the Starter plan automatically. Nothing is deleted and you are never charged without choosing a paid plan.' },
      { question: 'Do you offer discounts for startups or nonprofits?', answer: 'We do. Eligible organisations get 50% off the Team plan for the first year.' },
    ] },
    cta: { title: 'Your next decision deserves better data', text: 'Connect a source and see your first insight in minutes.', primary: { label: 'Start free' }, secondary: { label: 'Book a demo' } },
    products: { title: 'New this season', text: 'Considered pieces in limited runs.', items: [] },
    gallery: { title: 'Selected work', items: [] },
    content: { title: 'Built by people who have felt the problem', paragraphs: [`${B} started as an internal tool at a company drowning in dashboards nobody trusted.`, 'We rebuilt analytics around one idea: the fastest path from a question to an answer everyone believes.'], visual: 'grid', action: { label: 'Read our story' } },
    footer: { brand: B, tagline: 'Answers your whole team can act on.', legal: `© ${year} ${B}, Inc. All rights reserved.`, columns: [
      { title: 'Product', links: ['Overview', 'Integrations', 'Pricing', 'Changelog'] },
      { title: 'Company', links: ['About', 'Customers', 'Careers', 'Contact'] },
      { title: 'Resources', links: ['Documentation', 'Guides', 'Security', 'Status'] },
    ] },
  };
  const merge = (o: Record<string, P>) => { for (const [k, v] of Object.entries(o)) base[k] = { ...base[k], ...v }; return base; };
  if (domain === 'finance') return merge({
    nav: { links: [{ label: 'Accounts' }, { label: 'Cards' }, { label: 'Business' }, { label: 'Security' }], cta: { label: 'Open an account' } },
    hero: { headline: 'Banking that works as hard as you do', note: 'Earn 4.1% on savings from day one', text: `${B} gives you fee-free accounts, instant transfers and savings that grow quietly in the background.`, primary: { label: 'Open an account' }, secondary: { label: 'See how it works' }, proof: ['FDIC insured', 'No monthly fees', 'Set up in 5 minutes'], visual: 'bars', stats: [{ value: '$0', label: 'Monthly fees' }, { value: '4.1%', label: 'Savings APY' }, { value: '1.2M', label: 'Customers' }, { value: '24/7', label: 'Human support' }] },
    logos: { title: 'As featured in', names: ['The Ledger', 'Fintech Weekly', 'Market Post', 'Capital', 'Moneywise'] },
    features: { title: 'Your money, finally in focus', text: 'One app for spending, saving and planning.', items: [
      { icon: 'zap', title: 'Instant transfers', text: 'Send and receive money in seconds, any day of the week, with no transfer fees.' },
      { icon: 'piggy-bank', title: 'Savings on autopilot', text: 'Round-ups and scheduled rules move money into goals without you thinking about it.' },
      { icon: 'credit-card', title: 'Cards you control', text: 'Freeze, set limits and create virtual cards for subscriptions in two taps.' },
      { icon: 'chart-pie', title: 'Spending insights', text: 'See where your money goes each month with categories that sort themselves.' },
      { icon: 'shield-check', title: 'Bank-grade security', text: 'Biometric login, real-time fraud monitoring and deposits insured up to $250,000.' },
      { icon: 'globe', title: 'Spend abroad for less', text: 'Use the real exchange rate in 180 countries with no foreign transaction fees.' },
    ] },
    testimonials: { title: 'Trusted with the important stuff', items: [
      { quote: 'I moved my salary over after a month. The savings rules did more for me than five years of good intentions.', name: 'Ama Boateng', role: 'Customer since 2023' },
      { quote: 'Virtual cards for every subscription means I finally know what I am paying for.', name: 'Jonas Lindqvist', role: 'Freelance designer' },
      { quote: 'Support answered in two minutes on a Sunday. I did not know banks could do that.', name: 'Rachel Kim', role: 'Small business owner' },
    ] },
    pricing: { title: 'Simple plans, no surprises', text: 'Pick what fits. Change any time.', footnote: 'Deposits insured up to $250,000 through our partner bank.', tiers: [
      { name: 'Everyday', price: '$0', period: 'per month', description: 'A full account with no monthly fee.', features: ['Free debit card', 'Instant transfers', '4.1% savings APY', 'Spending insights'], cta: { label: 'Open an account' } },
      { name: 'Plus', price: '$9', period: 'per month', description: 'More earning, more protection.', features: ['Everything in Everyday', '5.0% savings APY', 'Metal card', 'Travel insurance', 'Priority support'], cta: { label: 'Choose Plus' }, featured: true },
      { name: 'Business', price: '$19', period: 'per month', description: 'For freelancers and small teams.', features: ['Team cards and limits', 'Invoicing', 'Accounting sync', 'Multi-user access'], cta: { label: 'Open business account' } },
    ] },
    faq: { items: [
      { question: 'Is my money safe?', answer: 'Deposits are held with our regulated partner bank and insured up to $250,000. We never lend out your everyday balance.' },
      { question: 'Are there really no fees?', answer: 'The Everyday account has no monthly, transfer or foreign transaction fees. Optional paid plans add extra benefits.' },
      { question: 'How do I move my salary?', answer: 'Share your new account details with your employer, or use our switch service to move everything in seven working days.' },
      { question: 'Can I use the card abroad?', answer: 'Yes. Pay in 180 countries at the real exchange rate with no markup.' },
    ] },
    cta: { title: 'Open your account in five minutes', text: 'All you need is your phone and a photo ID.', primary: { label: 'Get started' }, secondary: { label: 'Compare plans' } },
    footer: { tagline: 'Money, made clear.', columns: [{ title: 'Accounts', links: ['Everyday', 'Plus', 'Business', 'Savings'] }, { title: 'Company', links: ['About', 'Careers', 'Press', 'Contact'] }, { title: 'Legal', links: ['Privacy', 'Terms', 'Security', 'Complaints'] }] },
  });
  if (domain === 'commerce') return merge({
    nav: { links: [{ label: 'New' }, { label: 'Shop' }, { label: 'Collections' }, { label: 'Journal' }], cta: { label: 'Cart (0)' }, secondaryCta: { label: 'Account' } },
    hero: { headline: 'Objects made to be kept', note: 'Free shipping on orders over $120', text: `${B} makes everyday pieces from honest materials, in small batches, with the people who craft them paid fairly.`, primary: { label: 'Shop new arrivals' }, secondary: { label: 'Our story' }, proof: ['Free returns', 'Lifetime repairs', 'Carbon-neutral delivery'], visual: 'blobs', stats: [{ value: '12', label: 'Partner workshops' }, { value: '30 days', label: 'Free returns' }, { value: '4.9', label: 'Average rating' }, { value: '100%', label: 'Traceable materials' }] },
    logos: { title: 'As seen in', names: ['Field Notes', 'Domus', 'Kinfolk', 'Monocle', 'Cereal'] },
    products: { title: 'New this season', text: 'Small-batch pieces, restocked rarely.', items: [
      { name: 'Linen overshirt', price: '$148', meta: 'Oat', tag: 'New', visual: 'blobs' }, { name: 'Stoneware mug set', price: '$64', meta: 'Set of two', visual: 'arcs' },
      { name: 'Wool field blanket', price: '$210', meta: 'Moss', tag: 'Low stock', visual: 'grid' }, { name: 'Canvas weekender', price: '$265', meta: 'Sand', visual: 'stack' },
      { name: 'Merino crew', price: '$128', meta: 'Charcoal', visual: 'orbits' }, { name: 'Oak serving board', price: '$72', meta: 'Hand finished', visual: 'bars' },
      { name: 'Waxed cap', price: '$48', meta: 'Olive', tag: 'New', visual: 'arcs' }, { name: 'Leather card sleeve', price: '$58', meta: 'Tan', visual: 'blobs' },
    ] },
    features: { title: 'Made properly, or not at all', items: [
      { icon: 'leaf', title: 'Honest materials', text: 'Natural fibres and solid woods, sourced from suppliers we visit in person.' },
      { icon: 'award', title: 'Repaired for life', text: 'Send any piece back for repair, free, for as long as you own it.' },
      { icon: 'truck', title: 'Delivered carbon neutral', text: 'Plastic-free packaging and offset shipping on every order.' },
    ] },
    testimonials: { title: 'Kept, not replaced', items: [
      { quote: 'Three winters in and the blanket looks better than the day it arrived.', name: 'Elena Marsh', role: 'Verified buyer' },
      { quote: 'They repaired a strap on my weekender for free, two years after I bought it.', name: 'Tobi Adeyemi', role: 'Verified buyer' },
      { quote: 'The only store where I read the product descriptions for pleasure.', name: 'Clara Voss', role: 'Verified buyer' },
    ] },
    faq: { items: [
      { question: 'How long does delivery take?', answer: 'Orders ship within two working days. Domestic delivery takes 2 to 4 days, international 5 to 10.' },
      { question: 'What is your returns policy?', answer: 'Return anything unused within 30 days for a full refund. Return shipping is free.' },
      { question: 'How do repairs work?', answer: 'Email us a photo. We send a prepaid label and return the repaired piece within three weeks.' },
    ] },
    cta: { title: 'Join the list, get 10% off', text: 'New releases, restocks and the occasional letter from the workshop.', primary: { label: 'Subscribe' } },
    content: { title: 'Twelve workshops, one standard', paragraphs: ['Every piece is made by a workshop we know by name, from materials we can trace to their source.', 'We make less, and make it better, so you can buy once.'], visual: 'arcs', action: { label: 'Meet the makers' } },
    footer: { tagline: 'Objects made to be kept.', columns: [{ title: 'Shop', links: ['New arrivals', 'Clothing', 'Home', 'Gift cards'] }, { title: 'Help', links: ['Shipping', 'Returns', 'Repairs', 'Contact'] }, { title: 'About', links: ['Our story', 'Workshops', 'Journal', 'Stockists'] }] },
  });
  if (domain === 'portfolio') return merge({
    nav: { links: [{ label: 'Work' }, { label: 'Services' }, { label: 'About' }, { label: 'Journal' }], cta: { label: 'Start a project' }, secondaryCta: undefined },
    hero: { headline: 'Brands and products for people who sweat the details', note: 'Booking projects for spring', text: `${B} is an independent design studio. We partner with founders to turn sharp ideas into identities, websites and products people remember.`, primary: { label: 'See our work' }, secondary: { label: 'Start a project' }, proof: [], visual: 'arcs', stats: [{ value: '64', label: 'Projects shipped' }, { value: '11', label: 'Years independent' }, { value: '9', label: 'Design awards' }, { value: '92%', label: 'Clients who return' }] },
    logos: { title: 'Selected clients', names: ['Northwind', 'Halo', 'Verde', 'Atlas', 'Lumen', 'Ember'] },
    gallery: { title: 'Selected work', text: 'A few recent projects we are proud of.', items: [
      { title: 'Halo Health', category: 'Brand identity and app', year: '2026', visual: 'arcs' }, { title: 'Verde Market', category: 'E-commerce', year: '2025', visual: 'blobs' },
      { title: 'Atlas Freight', category: 'Product design', year: '2025', visual: 'grid' }, { title: 'Ember Coffee', category: 'Packaging and web', year: '2024', visual: 'stack' },
    ] },
    features: { title: 'What we do', items: [
      { icon: 'palette', title: 'Brand identity', text: 'Naming, logos and visual systems with a point of view and the guidelines to keep it.' },
      { icon: 'layout-dashboard', title: 'Product design', text: 'Interfaces that feel obvious, tested with real users before a line of code ships.' },
      { icon: 'code', title: 'Web development', text: 'Fast, accessible sites built to be edited by your team, not locked to ours.' },
    ] },
    steps: { title: 'How a project runs', steps: [{ title: 'Discover', text: 'Two weeks of interviews, audits and a clear written brief.' }, { title: 'Design', text: 'Weekly reviews with working prototypes, never static decks.' }, { title: 'Deliver', text: 'Launch support, documentation and a handover your team can own.' }] },
    testimonials: { items: [
      { quote: 'They challenged our brief in the first meeting and were right. The rebrand paid for itself within a quarter.', name: 'Sofia Brandt', role: 'CEO, Halo Health' },
      { quote: 'The rare studio that ships on time and leaves your team better than it found it.', name: 'Marcus Hale', role: 'Founder, Atlas Freight' },
      { quote: 'Every detail considered. Our customers noticed immediately.', name: 'Ines Duarte', role: 'Marketing Director, Verde' },
    ] },
    faq: { items: [
      { question: 'What does a typical project cost?', answer: 'Identity projects start at $18k and product engagements at $30k. We share a fixed quote after a discovery call.' },
      { question: 'How long do projects take?', answer: 'Most run 6 to 12 weeks depending on scope. We take on three projects at a time.' },
      { question: 'Do you work with early-stage companies?', answer: 'Often. We reserve one slot each quarter for pre-seed teams at a reduced rate.' },
    ] },
    cta: { title: 'Have a project in mind?', text: 'Tell us about it. We reply to every enquiry within two working days.', primary: { label: 'Start a project' }, secondary: { label: 'hello@studio.com' } },
    footer: { tagline: 'Independent design studio.', columns: [{ title: 'Studio', links: ['Work', 'Services', 'About', 'Careers'] }, { title: 'Connect', links: ['Instagram', 'LinkedIn', 'Dribbble', 'Email'] }] },
  });
  if (domain === 'health') return merge({
    nav: { links: [{ label: 'How it works' }, { label: 'Programs' }, { label: 'Coaches' }, { label: 'Pricing' }], cta: { label: 'Start free' } },
    hero: { headline: 'Small habits that actually stick', note: 'Rated 4.8 by 60,000 members', text: `${B} builds a plan around your week, then keeps you on it with coaching that adapts when life gets in the way.`, primary: { label: 'Start your plan' }, secondary: { label: 'See programs' }, proof: ['7 days free', 'Cancel any time'], visual: 'orbits', stats: [{ value: '60k', label: 'Active members' }, { value: '4.8', label: 'App Store rating' }, { value: '82%', label: 'Still active at 90 days' }, { value: '12 min', label: 'Average daily session' }] },
    features: { title: 'Designed around real life', items: [
      { icon: 'target', title: 'A plan that fits', text: 'Tell us your goal and your schedule. Your plan adjusts every week based on what you actually did.' },
      { icon: 'activity', title: 'Progress you can see', text: 'Clear trends for sleep, movement and mood, without the spreadsheet.' },
      { icon: 'message-circle', title: 'Real coaches', text: 'Message a certified coach whenever you need a nudge or a rethink.' },
      { icon: 'flame', title: 'Streaks that forgive', text: 'Miss a day and your streak pauses instead of resetting, because consistency beats perfection.' },
      { icon: 'moon', title: 'Better rest', text: 'Wind-down routines and sleep insights tuned to your own patterns.' },
      { icon: 'lock', title: 'Private by design', text: 'Your health data is encrypted and never sold. Ever.' },
    ] },
    testimonials: { items: [
      { quote: 'The first app that adapted to my shift work instead of shaming me for it.', name: 'Grace Mensah', role: 'Member for 14 months' },
      { quote: 'Twelve minutes a day. Six months later my resting heart rate is down nine beats.', name: 'Leo Park', role: 'Member for 8 months' },
      { quote: 'My coach noticed I was overdoing it before I did.', name: 'Hannah Weiss', role: 'Member for 2 years' },
    ] },
    cta: { title: 'Start with seven days free', text: 'Build your plan in three minutes.', primary: { label: 'Start your plan' } },
    footer: { tagline: 'Small habits, lasting change.' },
  });
  if (domain === 'generic') return merge({
    hero: { headline: `Meet ${B}`, note: undefined, text: 'A better way to get it done: thoughtfully designed, simple to start, and built to grow with you.', proof: ['Free to start', 'Set up in minutes'], visual: 'orbits', stats: [{ value: '10k+', label: 'Happy customers' }, { value: '4.9', label: 'Average rating' }, { value: '24/7', label: 'Support' }, { value: '5 min', label: 'Average setup' }] },
    features: { title: 'Why people choose us', text: 'The details that make the difference.', items: [
      { icon: 'zap', title: 'Fast from day one', text: 'Get set up in minutes with sensible defaults and no training required.' },
      { icon: 'heart', title: 'Designed with care', text: 'Every screen is built to be clear, calm and a pleasure to use.' },
      { icon: 'shield-check', title: 'Reliable and secure', text: 'Your information is protected with modern security practices.' },
      { icon: 'life-buoy', title: 'Support that shows up', text: 'Talk to a real person whenever you need help.' },
      { icon: 'layers', title: 'Grows with you', text: 'Start small and add what you need, when you need it.' },
      { icon: 'globe', title: 'Works everywhere', text: 'Use it on any device, wherever you are.' },
    ] },
    testimonials: { title: 'Loved by the people who use it', items: [
      { quote: `Switching to ${B} was the easiest decision we made all year.`, name: 'Maya Okafor', role: 'Operations lead' },
      { quote: 'Simple where it should be, powerful where it counts.', name: 'Daniel Reyes', role: 'Founder' },
      { quote: 'The support team treats our problems like their own.', name: 'Priya Natarajan', role: 'Customer since 2024' },
    ] },
    cta: { title: 'Ready when you are', text: 'Get started in minutes. No commitment.', primary: { label: 'Get started' }, secondary: { label: 'Talk to us' } },
    footer: { tagline: 'Thoughtfully made.' },
  });
  return base;
}

// ---------------------------------------------------------------- Dashboards
export function dashboardContent(domain: Domain, brand: string): { shell: P; blocks: { type: string; props: P }[] } {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const user = { name: 'Amara Diallo', role: 'Admin' };
  if (domain === 'finance') return {
    shell: { brand, title: 'Treasury overview', subtitle: 'All accounts, updated 2 minutes ago', user, searchPlaceholder: 'Search transactions', actions: [{ label: 'Export', icon: 'download' }, { label: 'New transfer', icon: 'send', primary: true }],
      nav: [{ label: 'Overview', icon: 'layout-dashboard', active: true }, { label: 'Accounts', icon: 'landmark' }, { label: 'Payments', icon: 'send', badge: '4' }, { label: 'Cards', icon: 'credit-card' }, { label: 'Invoices', icon: 'file-text' }, { label: 'Reports', icon: 'chart-column' }],
      secondaryNav: [{ label: 'Settings', icon: 'settings' }, { label: 'Help', icon: 'circle-help' }] },
    blocks: [
      { type: 'd.kpis', props: { items: [
        { label: 'Total balance', value: '$1,284,930', delta: '+3.2% this month', trend: 'up', spark: [40, 42, 41, 45, 47, 46, 52] },
        { label: 'Money in', value: '$412,600', delta: '+11.8%', trend: 'up', spark: [20, 24, 22, 28, 27, 33, 36] },
        { label: 'Money out', value: '$298,140', delta: '+4.1%', trend: 'down', spark: [18, 19, 22, 21, 24, 23, 25] },
        { label: 'Runway', value: '19 months', delta: 'Stable', trend: 'flat', spark: [19, 19, 20, 19, 19, 19, 19] },
      ] } },
      { type: 'd.chart', props: { span: 8, title: 'Cash flow', subtitle: 'Money in vs money out, last 12 months', kind: 'bar', labels: months, unit: 'k', series: [{ name: 'In', data: [310, 298, 342, 356, 331, 372, 388, 361, 395, 402, 389, 413] }, { name: 'Out', data: [262, 271, 268, 290, 284, 301, 279, 296, 288, 310, 302, 298] }] } },
      { type: 'd.donut', props: { span: 4, title: 'Spend by category', total: '$298k', totalLabel: 'This month', segments: [{ label: 'Payroll', value: 152 }, { label: 'Infrastructure', value: 61 }, { label: 'Marketing', value: 44 }, { label: 'Office', value: 23 }, { label: 'Other', value: 18 }] } },
      { type: 'd.table', props: { span: 8, title: 'Recent transactions', action: 'View all', columns: [{ key: 'party', label: 'Counterparty', kind: 'user' }, { key: 'date', label: 'Date' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'amount', label: 'Amount', align: 'right', kind: 'strong' }],
        rows: [{ party: 'Northwind Ltd', date: 'Dec 2', status: 'Paid', amount: '+$24,800.00' }, { party: 'Cloud Hosting Co', date: 'Dec 1', status: 'Paid', amount: '-$8,412.30' }, { party: 'Atlas Freight', date: 'Nov 30', status: 'Pending', amount: '+$12,150.00' }, { party: 'Payroll run', date: 'Nov 28', status: 'Paid', amount: '-$76,000.00' }, { party: 'Lumen Studio', date: 'Nov 27', status: 'Overdue', amount: '+$6,300.00' }] } },
      { type: 'd.activity', props: { span: 4, title: 'Activity', items: [{ title: 'Transfer approved', text: '$12,000 to Atlas Freight', time: '4m', icon: 'circle-check' }, { title: 'New card issued', text: 'Virtual card for Marketing', time: '1h', icon: 'credit-card' }, { title: 'Invoice overdue', text: 'Lumen Studio, 7 days', time: '3h', icon: 'circle-alert' }, { title: 'Report ready', text: 'November close', time: '1d', icon: 'file-text' }] } },
    ],
  };
  if (domain === 'commerce') return {
    shell: { brand, title: 'Store performance', subtitle: 'Last 30 days compared with the previous period', user, searchPlaceholder: 'Search orders, products, customers', actions: [{ label: 'Last 30 days', icon: 'calendar' }, { label: 'Add product', icon: 'plus', primary: true }],
      nav: [{ label: 'Home', icon: 'house', active: true }, { label: 'Orders', icon: 'shopping-bag', badge: '12' }, { label: 'Products', icon: 'package' }, { label: 'Customers', icon: 'users' }, { label: 'Discounts', icon: 'percent' }, { label: 'Analytics', icon: 'chart-line' }],
      secondaryNav: [{ label: 'Settings', icon: 'settings' }] },
    blocks: [
      { type: 'd.kpis', props: { items: [
        { label: 'Revenue', value: '$86,420', delta: '+14.2%', trend: 'up', spark: [30, 34, 31, 40, 43, 41, 52] },
        { label: 'Orders', value: '1,284', delta: '+9.6%', trend: 'up', spark: [22, 25, 24, 28, 30, 29, 34] },
        { label: 'Conversion rate', value: '3.42%', delta: '+0.3 pts', trend: 'up', spark: [3.0, 3.1, 3.1, 3.3, 3.2, 3.4, 3.42] },
        { label: 'Average order', value: '$67.30', delta: '-1.8%', trend: 'down', spark: [70, 69, 69, 68, 68, 67, 67] },
      ] } },
      { type: 'd.chart', props: { span: 8, title: 'Revenue', subtitle: 'This period vs previous', kind: 'line', labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5'], unit: 'k', series: [{ name: 'This period', data: [14.2, 16.8, 15.9, 19.4, 20.1] }, { name: 'Previous', data: [12.6, 14.1, 15.0, 15.8, 18.2] }] } },
      { type: 'd.progress', props: { span: 4, title: 'Top products', subtitle: 'Share of revenue', items: [{ label: 'Linen overshirt', value: 34 }, { label: 'Canvas weekender', value: 22 }, { label: 'Wool field blanket', value: 17 }, { label: 'Stoneware mug set', value: 12 }, { label: 'Merino crew', value: 9 }] } },
      { type: 'd.table', props: { span: 12, title: 'Recent orders', action: 'View all orders', columns: [{ key: 'order', label: 'Order', kind: 'strong' }, { key: 'customer', label: 'Customer', kind: 'user' }, { key: 'date', label: 'Date' }, { key: 'status', label: 'Status', kind: 'status' }, { key: 'total', label: 'Total', align: 'right' }],
        rows: [{ order: '#4821', customer: 'Elena Marsh', date: 'Today, 10:42', status: 'Paid', total: '$212.00' }, { order: '#4820', customer: 'Tobi Adeyemi', date: 'Today, 09:15', status: 'Pending', total: '$64.00' }, { order: '#4819', customer: 'Clara Voss', date: 'Yesterday', status: 'Paid', total: '$358.50' }, { order: '#4818', customer: 'Leo Park', date: 'Yesterday', status: 'Failed', total: '$148.00' }, { order: '#4817', customer: 'Grace Mensah', date: 'Dec 1', status: 'Paid', total: '$96.00' }] } },
    ],
  };
  return {
    shell: { brand, title: 'Analytics overview', subtitle: 'Workspace performance for the last 30 days', user, searchPlaceholder: 'Search reports and metrics', actions: [{ label: 'Last 30 days', icon: 'calendar' }, { label: 'New report', icon: 'plus', primary: true }],
      nav: [{ label: 'Overview', icon: 'layout-dashboard', active: true }, { label: 'Reports', icon: 'chart-column' }, { label: 'Audiences', icon: 'users' }, { label: 'Funnels', icon: 'workflow' }, { label: 'Alerts', icon: 'bell', badge: '3' }, { label: 'Integrations', icon: 'plug' }],
      secondaryNav: [{ label: 'Settings', icon: 'settings' }, { label: 'Help', icon: 'circle-help' }] },
    blocks: [
      { type: 'd.kpis', props: { items: [
        { label: 'Monthly recurring revenue', value: '$84,210', delta: '+12.4%', trend: 'up', spark: [52, 55, 54, 60, 63, 68, 74] },
        { label: 'Active users', value: '18,930', delta: '+8.1%', trend: 'up', spark: [14, 15, 15, 16, 17, 18, 19] },
        { label: 'Net revenue retention', value: '124%', delta: '+3 pts', trend: 'up', spark: [116, 118, 119, 121, 120, 123, 124] },
        { label: 'Churn', value: '1.9%', delta: '+0.2 pts', trend: 'down', spark: [1.6, 1.7, 1.6, 1.8, 1.7, 1.8, 1.9] },
      ] } },
      { type: 'd.chart', props: { span: 8, title: 'Revenue growth', subtitle: 'MRR by month, compared with plan', kind: 'line', labels: months, unit: 'k', series: [{ name: 'Actual', data: [41, 44, 47, 49, 54, 58, 61, 66, 70, 75, 79, 84] }, { name: 'Plan', data: [40, 43, 46, 50, 53, 56, 60, 64, 68, 72, 76, 80] }] } },
      { type: 'd.donut', props: { span: 4, title: 'Traffic sources', total: '212k', totalLabel: 'Sessions', segments: [{ label: 'Organic search', value: 48 }, { label: 'Referrals', value: 27 }, { label: 'Direct', value: 16 }, { label: 'Email', value: 9 }] } },
      { type: 'd.table', props: { span: 8, title: 'Top accounts', action: 'View all', columns: [{ key: 'account', label: 'Account', kind: 'user' }, { key: 'plan', label: 'Plan' }, { key: 'health', label: 'Health', kind: 'status' }, { key: 'seats', label: 'Seats', align: 'right' }, { key: 'mrr', label: 'MRR', align: 'right', kind: 'strong' }],
        rows: [{ account: 'Northwind', plan: 'Enterprise', health: 'Healthy', seats: '240', mrr: '$9,600' }, { account: 'Lumen Labs', plan: 'Team', health: 'Healthy', seats: '86', mrr: '$4,214' }, { account: 'Atlas & Co', plan: 'Team', health: 'At risk', seats: '54', mrr: '$2,646' }, { account: 'Parallel', plan: 'Enterprise', health: 'Healthy', seats: '132', mrr: '$6,100' }, { account: 'Quanta', plan: 'Team', health: 'Trial', seats: '18', mrr: '$0' }] } },
      { type: 'd.activity', props: { span: 4, title: 'Recent activity', items: [{ title: 'Anomaly detected', text: 'Signups down 18% in EMEA', time: '12m', icon: 'circle-alert' }, { title: 'Report shared', text: 'Q4 board metrics', time: '1h', icon: 'share-2' }, { title: 'Source connected', text: 'Stripe billing', time: '3h', icon: 'plug' }, { title: 'Goal reached', text: '$80k MRR', time: '2d', icon: 'target' }] } },
    ],
  };
}
