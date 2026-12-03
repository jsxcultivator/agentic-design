import { titleCase } from '@adi/shared';
import type { Domain } from './content.ts';

type P = Record<string, unknown>;
export interface ScreenSpec { name: string; blocks: { type: string; variant?: string; props: P }[]; tab?: string; padded?: boolean }
interface Pack { tabs: { label: string; icon: string; key: string }[]; order: string[]; screens: Record<string, ScreenSpec> }

const ALIASES: Record<string, string> = {
  signin: 'login', sign_in: 'login', log_in: 'login', authentication: 'login', auth: 'login', signup: 'register', sign_up: 'register', registration: 'register', create_account: 'register',
  dashboard: 'home', home_dashboard: 'home', main: 'home', overview: 'home', welcome: 'onboarding', intro: 'onboarding', splash: 'onboarding',
  transaction_history: 'transactions', history: 'transactions', activity: 'transactions', transaction_details: 'transaction_detail', transaction: 'transaction_detail',
  transfers: 'transfer', send: 'transfer', send_money: 'transfer', payment: 'transfer', pay: 'transfer', card: 'cards', wallet: 'cards', account: 'profile', me: 'profile', preferences: 'settings',
  product: 'product_detail', product_details: 'product_detail', item: 'product_detail', basket: 'cart', bag: 'cart', checkout: 'cart', browse: 'home', shop: 'home', catalog: 'home',
  timeline: 'home', feed: 'home', inbox: 'messages', chat: 'messages', chats: 'messages', explore: 'discover', search: 'discover', workouts: 'plan', progress: 'transactions', stats: 'transactions',
};
export const normalizeScreenName = (n: string) => { const k = n.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); return ALIASES[k] ?? k; };

const person = { name: 'Amara Diallo', email: 'amara@example.com' };

function common(brand: string, pitch: { title: string; text: string; visual: string }, profileStats: { label: string; value: string }[]): Record<string, ScreenSpec> {
  return {
    onboarding: { name: 'Onboarding', blocks: [{ type: 'm.onboarding', props: { ...pitch, step: 1, steps: 3, primary: 'Get started', secondary: 'I already have an account' } }] },
    login: { name: 'Login', blocks: [
      { type: 'm.header', props: { title: brand, back: true } },
      { type: 'm.form', props: { title: 'Welcome back', text: 'Sign in to pick up where you left off.', fields: [{ label: 'Email', placeholder: 'you@example.com', type: 'email', icon: 'mail', value: person.email }, { label: 'Password', placeholder: 'Your password', type: 'password', icon: 'lock', value: 'correct-horse' }], link: 'Forgot password?', primary: 'Sign in', alternatives: ['Continue with Face ID'], footnote: 'New here?', footnoteAction: 'Create an account' } },
    ] },
    register: { name: 'Register', blocks: [
      { type: 'm.header', props: { title: 'Create account', back: true } },
      { type: 'm.form', props: { title: `Join ${brand}`, text: 'It takes less than two minutes.', fields: [{ label: 'Full name', placeholder: 'Your name', icon: 'user' }, { label: 'Email', placeholder: 'you@example.com', type: 'email', icon: 'mail' }, { label: 'Phone', placeholder: '+1 555 000 0000', type: 'tel', icon: 'phone' }, { label: 'Password', placeholder: 'At least 8 characters', type: 'password', icon: 'lock' }], primary: 'Create account', footnote: 'By continuing you agree to our', footnoteAction: 'Terms' } },
    ] },
    profile: { name: 'Profile', tab: 'profile', blocks: [
      { type: 'm.header', props: { title: 'Profile', action: 'settings' } },
      { type: 'm.profile', props: { name: person.name, detail: person.email, action: 'Edit profile', stats: profileStats } },
      { type: 'm.settings', props: { groups: [{ items: [{ label: 'Personal details', icon: 'user' }, { label: 'Notifications', icon: 'bell', value: 'On' }, { label: 'Privacy and security', icon: 'shield-check' }, { label: 'Help centre', icon: 'life-buoy' }] }] } },
    ] },
    settings: { name: 'Settings', blocks: [
      { type: 'm.header', props: { title: 'Settings', back: true } },
      { type: 'm.settings', props: { groups: [
        { title: 'Security', items: [{ label: 'Face ID', icon: 'fingerprint', toggle: true }, { label: 'Change passcode', icon: 'key' }, { label: 'Two-step verification', icon: 'shield-check', value: 'On' }] },
        { title: 'Preferences', items: [{ label: 'Push notifications', icon: 'bell', toggle: true }, { label: 'Dark mode', icon: 'moon', toggle: false }, { label: 'Language', icon: 'globe', value: 'English' }] },
        { items: [{ label: 'Help and support', icon: 'life-buoy' }, { label: 'Sign out', icon: 'log-out', danger: true }] },
      ] } },
    ] },
  };
}

function banking(brand: string): Pack {
  const tx = [
    { title: 'Blue Bottle Coffee', subtitle: 'Food and drink', value: '-$6.50', meta: '09:12', icon: 'coffee' },
    { title: 'Salary, Northwind Ltd', subtitle: 'Income', value: '+$4,250.00', tone: 'positive', meta: 'Yesterday', icon: 'banknote' },
    { title: 'City Transit', subtitle: 'Transport', value: '-$2.90', meta: 'Yesterday', icon: 'car' },
    { title: 'Greenleaf Market', subtitle: 'Groceries', value: '-$84.31', meta: 'Dec 1', icon: 'shopping-cart' },
    { title: 'Maya Okafor', subtitle: 'Transfer received', value: '+$120.00', tone: 'positive', meta: 'Nov 30', icon: 'arrow-down-left' },
    { title: 'Streamline', subtitle: 'Subscriptions', value: '-$15.99', meta: 'Nov 29', icon: 'play' },
    { title: 'Corner Pharmacy', subtitle: 'Health', value: '-$23.40', meta: 'Nov 28', icon: 'heart' },
  ];
  return {
    tabs: [{ label: 'Home', icon: 'house', key: 'home' }, { label: 'Activity', icon: 'receipt', key: 'transactions' }, { label: 'Cards', icon: 'credit-card', key: 'cards' }, { label: 'Profile', icon: 'user', key: 'profile' }],
    order: ['onboarding', 'login', 'register', 'home', 'transactions', 'transaction_detail', 'cards', 'transfer', 'profile', 'settings'],
    screens: {
      ...common(brand, { title: 'Banking that keeps up with you', text: 'Open an account in minutes. Send, save and spend with no hidden fees.', visual: 'arcs' }, [{ label: 'Accounts', value: '3' }, { label: 'Cards', value: '2' }, { label: 'Member since', value: '2023' }]),
      home: { name: 'Home', tab: 'home', blocks: [
        { type: 'm.header', props: { large: true, subtitle: 'Good morning', title: 'Amara', avatar: person.name } },
        { type: 'm.balance', props: { label: 'Total balance', amount: '$12,480.55', delta: '+$342.10', note: 'this month', actions: [{ label: 'Send', icon: 'send' }, { label: 'Request', icon: 'arrow-down-left' }, { label: 'Top up', icon: 'plus' }] } },
        { type: 'm.actions', props: { items: [{ label: 'Pay bills', icon: 'receipt' }, { label: 'Savings', icon: 'piggy-bank' }, { label: 'Scan', icon: 'qr-code' }, { label: 'More', icon: 'grid-2x2' }] } },
        { type: 'm.list', props: { title: 'Recent activity', action: 'See all', items: tx.slice(0, 4) } },
      ] },
      transactions: { name: 'Transactions', tab: 'transactions', blocks: [
        { type: 'm.header', props: { title: 'Activity', action: 'sliders-horizontal' } },
        { type: 'm.chart', props: { title: 'Spent in December', value: '$1,284.20', note: '12% less than November', data: [20, 34, 28, 45, 38, 52, 41, 60, 48, 66], labels: ['1', '8', '15', '22', '31'] } },
        { type: 'm.chips', props: { options: ['All', 'Income', 'Spending', 'Transfers'], active: 0 } },
        { type: 'm.list', props: { title: 'This week', items: tx } },
      ] },
      transaction_detail: { name: 'Transaction details', blocks: [
        { type: 'm.header', props: { title: 'Transaction', back: true, action: 'share-2' } },
        { type: 'm.detail', props: { icon: 'shopping-cart', amount: '-$84.31', title: 'Greenleaf Market', status: 'Completed', rows: [{ label: 'Date', value: 'Dec 1, 2026, 18:42' }, { label: 'Category', value: 'Groceries' }, { label: 'Paid with', value: 'Debit card ending 4821' }, { label: 'Reference', value: 'GLM-20261201-7734' }, { label: 'Location', value: '214 Market St' }] } },
        { type: 'm.list', props: { card: true, items: [{ title: 'Split this bill', subtitle: 'Request money from friends', icon: 'users' }, { title: 'Report a problem', subtitle: 'Dispute or get help', icon: 'circle-alert' }] } },
      ] },
      cards: { name: 'Cards', tab: 'cards', blocks: [
        { type: 'm.header', props: { title: 'Cards', action: 'plus' } },
        { type: 'm.card', props: { issuer: brand, number: '5412  7534  9921  4821', holder: 'AMARA DIALLO', expires: '08/29', network: 'VISA', tone: 'ink' } },
        { type: 'm.actions', props: { items: [{ label: 'Freeze', icon: 'lock' }, { label: 'Details', icon: 'eye' }, { label: 'Limits', icon: 'sliders-horizontal' }, { label: 'PIN', icon: 'key' }] } },
        { type: 'm.settings', props: { groups: [{ title: 'Card controls', items: [{ label: 'Online payments', icon: 'globe', toggle: true }, { label: 'Contactless', icon: 'wifi', toggle: true }, { label: 'ATM withdrawals', icon: 'banknote', toggle: false }, { label: 'Monthly limit', icon: 'target', value: '$3,000' }] }] } },
      ] },
      transfer: { name: 'Transfer', blocks: [
        { type: 'm.header', props: { title: 'Send money', back: true } },
        { type: 'm.keypad', props: { recipient: { name: 'Maya Okafor', detail: `${brand} account ending 2209` }, label: 'Amount', amount: '$250.00', note: 'Available balance $12,480.55. No fee.', primary: 'Review transfer' } },
      ] },
    },
  };
}

function commerce(brand: string): Pack {
  const products = [{ name: 'Linen overshirt', price: '$148', meta: 'Oat', tag: 'New' }, { name: 'Canvas weekender', price: '$265', meta: 'Sand' }, { name: 'Merino crew', price: '$128', meta: 'Charcoal' }, { name: 'Waxed cap', price: '$48', meta: 'Olive', tag: 'Low stock' }];
  return {
    tabs: [{ label: 'Shop', icon: 'house', key: 'home' }, { label: 'Search', icon: 'search', key: 'discover' }, { label: 'Bag', icon: 'shopping-bag', key: 'cart' }, { label: 'Profile', icon: 'user', key: 'profile' }],
    order: ['onboarding', 'login', 'home', 'product_detail', 'cart', 'profile', 'settings'],
    screens: {
      ...common(brand, { title: 'Objects made to be kept', text: 'Small-batch pieces from workshops we know by name. Free returns for 30 days.', visual: 'blobs' }, [{ label: 'Orders', value: '14' }, { label: 'Saved', value: '32' }, { label: 'Points', value: '860' }]),
      home: { name: 'Home', tab: 'home', blocks: [
        { type: 'm.header', props: { large: true, subtitle: 'Welcome back', title: brand, action: 'bell' } },
        { type: 'm.search', props: { placeholder: 'Search products', filter: true } },
        { type: 'm.chips', props: { options: ['All', 'Clothing', 'Home', 'Bags', 'Gifts'], active: 0 } },
        { type: 'm.products', props: { title: 'New this season', action: 'See all', items: products } },
      ] },
      discover: { name: 'Search', tab: 'discover', blocks: [
        { type: 'm.header', props: { title: 'Search' } }, { type: 'm.search', props: { placeholder: 'What are you looking for?', filter: true } },
        { type: 'm.list', props: { title: 'Popular right now', items: [{ title: 'Wool blankets', subtitle: '24 items', icon: 'tag' }, { title: 'Gifts under $50', subtitle: '41 items', icon: 'gift' }, { title: 'Back in stock', subtitle: '9 items', icon: 'refresh-cw' }, { title: 'Workshop stories', subtitle: 'Journal', icon: 'bookmark' }] } },
      ] },
      product_detail: { name: 'Product', padded: true, blocks: [
        { type: 'm.header', props: { title: 'Details', back: true, action: 'heart' } },
        { type: 'custom', props: { tree: { children: [
          { className: 'aspect-[4/3.4] overflow-hidden rounded-ui-lg bg-surface2 flex items-center justify-center', children: [{ className: 'size-40 rounded-full bg-brand' }, { className: '-ml-14 size-28 rounded-full bg-accent' }] },
          { className: 'mt-5 flex items-start justify-between gap-4', children: [{ children: [{ tag: 'h1', className: 'display text-[26px] leading-tight', text: 'Linen overshirt' }, { tag: 'p', className: 'mt-1 text-[15px] text-muted', text: 'Oat, relaxed fit' }] }, { tag: 'p', className: 'text-2xl font-semibold', text: '$148' }] },
          { tag: 'p', className: 'mt-4 text-[15px] leading-relaxed text-muted', text: 'Cut from heavyweight European linen and garment washed for softness. Made in a family workshop in Porto.' },
        ] } } },
        { type: 'm.chips', props: { options: ['XS', 'S', 'M', 'L', 'XL'], active: 2 } },
        { type: 'm.button', props: { label: 'Add to bag' } },
      ] },
      cart: { name: 'Bag', tab: 'cart', blocks: [
        { type: 'm.header', props: { title: 'Your bag' } },
        { type: 'm.list', props: { items: [{ title: 'Linen overshirt', subtitle: 'Oat, size M', value: '$148.00', icon: 'shirt' }, { title: 'Waxed cap', subtitle: 'Olive', value: '$48.00', icon: 'tag' }, { title: 'Stoneware mug set', subtitle: 'Set of two', value: '$64.00', icon: 'coffee' }] } },
        { type: 'm.banner', props: { title: 'You have free shipping', text: 'Orders over $120 ship free.', icon: 'truck' } },
        { type: 'm.detail', props: { icon: 'shopping-bag', rows: [{ label: 'Subtotal', value: '$260.00' }, { label: 'Shipping', value: 'Free' }, { label: 'Total', value: '$260.00' }] } },
        { type: 'm.button', props: { label: 'Checkout' } },
      ] },
    },
  };
}

function social(brand: string): Pack {
  return {
    tabs: [{ label: 'Home', icon: 'house', key: 'home' }, { label: 'Discover', icon: 'compass', key: 'discover' }, { label: 'Messages', icon: 'message-circle', key: 'messages' }, { label: 'Profile', icon: 'user', key: 'profile' }],
    order: ['onboarding', 'login', 'home', 'discover', 'messages', 'profile', 'settings'],
    screens: {
      ...common(brand, { title: 'Your people, without the noise', text: 'Share what matters with the circles you choose. No ads, no algorithm.', visual: 'orbits' }, [{ label: 'Posts', value: '128' }, { label: 'Followers', value: '2.4k' }, { label: 'Following', value: '312' }]),
      home: { name: 'Home', tab: 'home', blocks: [
        { type: 'm.header', props: { large: true, title: brand, action: 'plus' } },
        { type: 'm.chips', props: { options: ['For you', 'Close friends', 'Design', 'Travel'], active: 0 } },
        { type: 'm.feed', props: { items: [
          { name: 'Maya Okafor', time: '12 min ago', text: 'Finally finished the studio move. New light, same chaos.', likes: '248', comments: '31', visual: 'arcs' },
          { name: 'Daniel Reyes', time: '1 h ago', text: 'Three years of notes, one very small book. Out in spring.', likes: '1.2k', comments: '94' },
        ] } },
      ] },
      discover: { name: 'Discover', tab: 'discover', blocks: [
        { type: 'm.header', props: { title: 'Discover' } }, { type: 'm.search', props: { placeholder: 'Search people and topics' } },
        { type: 'm.list', props: { title: 'People you may know', items: [{ title: 'Priya Natarajan', subtitle: '12 mutual friends', avatar: true, meta: 'Follow' }, { title: 'Jonas Lindqvist', subtitle: 'Works at Lumen', avatar: true, meta: 'Follow' }, { title: 'Elena Marsh', subtitle: '4 mutual friends', avatar: true, meta: 'Follow' }, { title: 'Tobi Adeyemi', subtitle: 'Designer in Lagos', avatar: true, meta: 'Follow' }] } },
      ] },
      messages: { name: 'Messages', tab: 'messages', blocks: [
        { type: 'm.header', props: { title: 'Messages', action: 'pencil' } }, { type: 'm.search', props: { placeholder: 'Search conversations' } },
        { type: 'm.list', props: { items: [{ title: 'Maya Okafor', subtitle: 'See you at seven then', avatar: true, meta: '2m' }, { title: 'Studio group', subtitle: 'Daniel: uploaded the final files', avatar: true, meta: '18m' }, { title: 'Priya Natarajan', subtitle: 'That sounds perfect', avatar: true, meta: '1h' }, { title: 'Jonas Lindqvist', subtitle: 'Sent a photo', avatar: true, meta: 'Tue' }, { title: 'Elena Marsh', subtitle: 'Thank you so much', avatar: true, meta: 'Mon' }] } },
      ] },
    },
  };
}

function health(brand: string): Pack {
  return {
    tabs: [{ label: 'Today', icon: 'house', key: 'home' }, { label: 'Plan', icon: 'calendar', key: 'plan' }, { label: 'Progress', icon: 'chart-line', key: 'transactions' }, { label: 'Profile', icon: 'user', key: 'profile' }],
    order: ['onboarding', 'login', 'home', 'plan', 'transactions', 'profile', 'settings'],
    screens: {
      ...common(brand, { title: 'Small habits that actually stick', text: 'A plan built around your week, with coaching that adapts when life gets busy.', visual: 'orbits' }, [{ label: 'Day streak', value: '21' }, { label: 'Workouts', value: '86' }, { label: 'Hours', value: '54' }]),
      home: { name: 'Today', tab: 'home', blocks: [
        { type: 'm.header', props: { large: true, subtitle: 'Wednesday, Dec 3', title: 'Hello, Amara', avatar: person.name } },
        { type: 'm.banner', props: { title: '21-day streak', text: 'One session today keeps it going.', icon: 'flame', tone: 'accent' } },
        { type: 'm.stats', props: { items: [{ label: 'Steps', value: '7,842', icon: 'activity', progress: 78 }, { label: 'Active', value: '46', unit: 'min', icon: 'flame', progress: 92 }, { label: 'Sleep', value: '7.4', unit: 'h', icon: 'moon', progress: 88 }, { label: 'Water', value: '1.6', unit: 'L', icon: 'droplet', progress: 64 }] } },
        { type: 'm.list', props: { title: 'Up next', action: 'Full plan', items: [{ title: 'Morning mobility', subtitle: '12 min, low intensity', icon: 'sun', meta: 'Now' }, { title: 'Strength: lower body', subtitle: '35 min, moderate', icon: 'dumbbell', meta: '18:00' }] } },
      ] },
      plan: { name: 'Plan', tab: 'plan', blocks: [
        { type: 'm.header', props: { title: 'This week', action: 'sliders-horizontal' } }, { type: 'm.chips', props: { options: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], active: 2 } },
        { type: 'm.list', props: { card: true, items: [{ title: 'Morning mobility', subtitle: '12 min', icon: 'sun', meta: 'Done' }, { title: 'Strength: lower body', subtitle: '35 min', icon: 'dumbbell', meta: '18:00' }, { title: 'Evening wind-down', subtitle: '8 min', icon: 'moon', meta: '21:30' }] } },
        { type: 'm.banner', props: { title: 'Message from your coach', text: 'Great consistency. Let us add load on Friday.', icon: 'message-circle', action: 'Reply' } },
      ] },
      transactions: { name: 'Progress', tab: 'transactions', blocks: [
        { type: 'm.header', props: { title: 'Progress' } }, { type: 'm.chips', props: { options: ['Week', 'Month', 'Year'], active: 1 } },
        { type: 'm.chart', props: { title: 'Active minutes', value: '1,240 min', note: '18% more than last month', data: [30, 42, 38, 51, 47, 58, 62, 55, 68, 74], labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'] } },
        { type: 'm.stats', props: { items: [{ label: 'Resting heart rate', value: '58', unit: 'bpm', icon: 'heart' }, { label: 'Avg sleep', value: '7.2', unit: 'h', icon: 'moon' }] } },
      ] },
    },
  };
}

function generic(brand: string): Pack {
  return {
    tabs: [{ label: 'Home', icon: 'house', key: 'home' }, { label: 'Browse', icon: 'search', key: 'discover' }, { label: 'Activity', icon: 'bell', key: 'transactions' }, { label: 'Profile', icon: 'user', key: 'profile' }],
    order: ['onboarding', 'login', 'home', 'discover', 'profile', 'settings'],
    screens: {
      ...common(brand, { title: `Welcome to ${brand}`, text: 'Everything you need, organised and ready when you are.', visual: 'stack' }, [{ label: 'Projects', value: '12' }, { label: 'Tasks', value: '48' }, { label: 'Streak', value: '9' }]),
      home: { name: 'Home', tab: 'home', blocks: [
        { type: 'm.header', props: { large: true, subtitle: 'Good morning', title: 'Amara', avatar: person.name } },
        { type: 'm.banner', props: { title: 'You are all caught up', text: 'Three things planned for today.', icon: 'sparkles' } },
        { type: 'm.actions', props: { items: [{ label: 'New', icon: 'plus' }, { label: 'Scan', icon: 'qr-code' }, { label: 'Share', icon: 'share-2' }, { label: 'More', icon: 'grid-2x2' }] } },
        { type: 'm.list', props: { title: 'Today', action: 'See all', items: [{ title: 'Review weekly plan', subtitle: '09:30, 20 min', icon: 'calendar' }, { title: 'Send project update', subtitle: 'Due at noon', icon: 'send' }, { title: 'Call with Maya', subtitle: '15:00, 30 min', icon: 'phone' }, { title: 'Read saved articles', subtitle: 'Whenever', icon: 'bookmark' }] } },
      ] },
      discover: { name: 'Browse', tab: 'discover', blocks: [
        { type: 'm.header', props: { title: 'Browse' } }, { type: 'm.search', props: { placeholder: 'Search', filter: true } }, { type: 'm.chips', props: { options: ['All', 'Recent', 'Shared', 'Starred'], active: 0 } },
        { type: 'm.list', props: { card: true, items: [{ title: 'Q1 planning', subtitle: 'Updated 2h ago', icon: 'folder' }, { title: 'Brand refresh', subtitle: 'Updated yesterday', icon: 'folder' }, { title: 'Customer interviews', subtitle: 'Updated Monday', icon: 'file-text' }, { title: 'Launch checklist', subtitle: 'Updated last week', icon: 'file-text' }] } },
      ] },
      transactions: { name: 'Activity', tab: 'transactions', blocks: [
        { type: 'm.header', props: { title: 'Activity' } },
        { type: 'm.list', props: { title: 'Today', items: [{ title: 'Maya commented on Q1 planning', subtitle: '"Looks good to me"', avatar: true, meta: '12m' }, { title: 'Daniel shared a file', subtitle: 'Launch checklist', avatar: true, meta: '1h' }, { title: 'Priya completed a task', subtitle: 'Customer interviews', avatar: true, meta: '3h' }] } },
      ] },
    },
  };
}

export function mobilePack(domain: Domain, text: string, brand: string): Pack {
  const s = text.toLowerCase();
  if (domain === 'finance') return banking(brand);
  if (domain === 'commerce') return commerce(brand);
  if (domain === 'health') return health(brand);
  if (/social|community|chat|messag|dating|network|feed/.test(s)) return social(brand);
  return generic(brand);
}

/** A sensible placeholder screen for names the pack does not know. */
export function fallbackScreen(name: string): ScreenSpec {
  return { name: titleCase(name), blocks: [
    { type: 'm.header', props: { title: titleCase(name), back: true } },
    { type: 'm.banner', props: { title: `${titleCase(name)} screen`, text: 'Starter layout. Replace these blocks with edit_ui_component.', icon: 'pen-tool' } },
    { type: 'm.list', props: { card: true, items: [{ title: 'First item', subtitle: 'Supporting detail', icon: 'circle' }, { title: 'Second item', subtitle: 'Supporting detail', icon: 'circle' }, { title: 'Third item', subtitle: 'Supporting detail', icon: 'circle' }] } },
  ] };
}
