/**
 * The showcase designs. Each one is what an agent does after studying references: it decides a palette,
 * a type direction and a composition, opens a blank artboard and places every element itself.
 * Used by scripts/build-site.ts, which runs these calls for real and records the results.
 */
type El = Record<string, unknown>;
export interface Demo {
  id: string; title: string; kind: string;
  /** What the agent looked at first, and what it took from it. */
  study: { server: 'Made Good Designs' | 'Inspo'; call: string; found: string; took: string; credit?: string; link?: string };
  create: Record<string, unknown>;
  /** Local artwork to import first; `$name` in an element src is replaced by the asset id. */
  assets?: Record<string, string>;
  /** Elements in paint order, grouped into the edit_graphic calls that add them. */
  steps: { says: string; elements: El[] }[];
}

const text = (name: string, t: string, x: number, y: number, w: number, h: number, font: string, size: number, weight: number, fill: string, more: El = {}): El =>
  ({ type: 'text', name, text: t, x, y, width: w, height: h, fontFamily: font, fontSize: size, fontWeight: weight, fill, lineHeight: 1.1, ...more });
const rect = (name: string, x: number, y: number, w: number, h: number, fill: string, more: El = {}): El => ({ type: 'rect', name, x, y, width: w, height: h, fill, ...more });
const rule = (name: string, x: number, y: number, w: number, stroke: string, weight = 3): El => ({ type: 'line', name, x, y, width: w, height: 0, stroke, strokeWidth: weight });

const INK = '#17324F', PAPER = '#E8DDC6';
const wave: Demo = {
  id: 'exhibition-poster', title: 'Exhibition poster', kind: 'Poster, 1200 x 1600',
  study: { server: 'Made Good Designs', call: 'search_museum_art({ query: "great wave Hokusai" })', found: 'Under the Wave off Kanagawa, Katsushika Hokusai, about 1830. Public domain. Palette #475666, #C7BAA0, #EDDFC3.', took: 'The print itself, its Prussian blue for the type and its paper tone for the ground.', credit: 'Art Institute of Chicago, Clarence Buckingham Collection (public domain)', link: 'https://www.artic.edu/artworks/24645' },
  create: { type: 'poster', layout: 'blank', dimensions: { width: 1200, height: 1600 }, description: 'Exhibition poster for a Hokusai print show', palette: [INK, PAPER], dark: false, fonts: { display: 'Anton', body: 'Archivo' } },
  assets: { wave: 'examples/art/hokusai-great-wave.jpg' },
  steps: [
    { says: 'Place the print and set the name across the full width', elements: [
      rect('Paper', 0, 0, 1200, 1600, PAPER, { role: 'background' }),
      { type: 'image', name: 'The Great Wave', role: 'image', src: '$wave', x: 0, y: 778, width: 1200, height: 822, fit: 'cover', focus: { x: 0.5, y: 0.5 } },
      text('Name', 'Hokusai', 60, 138, 1080, 350, 'Anton', 344, 400, INK, { role: 'headline', textTransform: 'uppercase', lineHeight: 1 }),
    ] },
    { says: 'Add the line that sells the show, and the facts', elements: [
      text('Venue', 'Museum of Print, Rotterdam', 60, 62, 600, 34, 'Archivo', 28, 600, INK, { role: 'brand' }),
      text('Dates', '14 March to 6 July 2027', 640, 62, 500, 34, 'Archivo', 28, 600, INK, { align: 'right', role: 'label' }),
      rule('Top rule', 60, 116, 1080, INK),
      text('Line', 'Thirty-six views of one mountain, and the wave nobody forgets.', 60, 536, 700, 200, 'Instrument Serif', 64, 400, INK, { role: 'subheadline', lineHeight: 1.04 }),
      text('Facts', '92 woodblock prints\nOpen daily, 10 to 18\nTickets from €14', 830, 544, 310, 130, 'Archivo', 27, 500, INK, { role: 'body', lineHeight: 1.45, align: 'right' }),
    ] },
  ],
};

const LEAF = '#26402F', CREAM = '#EFE2CB', PETAL = '#F0A070';
const lily: Demo = {
  id: 'seed-packet', title: 'Seed packet', kind: 'Packaging front, 1080 x 1350',
  study: { server: 'Made Good Designs', call: 'search_museum_art({ query: "botanical flowers print" })', found: 'Orange lily plate from The Botanical Magazine, 1807. CC0. Palette #7A3A31, #9D7058, #D1C2AD.', took: 'The plate, framed like a specimen, with the leaf green as the ground and the petal orange for one line of type.', credit: 'The Cleveland Museum of Art (CC0)', link: 'https://clevelandart.org/art/1955.144' },
  create: { type: 'instagram_post', layout: 'blank', description: 'Front of a seed packet for heirloom orange lily bulbs', palette: [LEAF, PETAL], dark: true, fonts: { display: 'Fraunces', body: 'DM Sans' } },
  assets: { lily: 'examples/art/curtis-orange-lily.jpg' },
  steps: [
    { says: 'Leaf-green ground and the plate, framed like a specimen', elements: [
      rect('Ground', 0, 0, 1080, 1350, LEAF, { role: 'background' }),
      { type: 'image', name: 'Botanical plate', role: 'image', src: '$lily', x: 64, y: 428, width: 952, height: 736, fit: 'cover', focus: { x: 0.5, y: 0.4 } },
    ] },
    { says: 'Name, Latin name and the sowing facts', elements: [
      text('Maker', 'Field Notes Seed Co.', 64, 62, 600, 40, 'DM Sans', 28, 600, CREAM, { role: 'brand' }),
      text('Number', 'No. 12', 816, 62, 200, 40, 'DM Sans', 28, 600, CREAM, { align: 'right', role: 'label' }),
      text('Name', 'Orange lily', 64, 134, 952, 190, 'Fraunces', 178, 600, CREAM, { role: 'headline', lineHeight: 1, letterSpacing: -0.025 }),
      text('Latin name', 'Lilium bulbiferum', 64, 326, 700, 70, 'Fraunces', 54, 400, PETAL, { italic: true, role: 'subheadline' }),
      text('Count', '12 bulbs', 64, 1226, 240, 44, 'DM Sans', 32, 600, CREAM, { role: 'label' }),
      text('Sowing', 'Plant in autumn, 15 cm deep', 300, 1226, 480, 44, 'DM Sans', 32, 500, CREAM, { align: 'center', role: 'body' }),
      text('Season', 'Flowers in June', 776, 1226, 240, 44, 'DM Sans', 32, 600, CREAM, { align: 'right', role: 'label' }),
    ] },
  ],
};

const SUN = '#F2B632', BLACK = '#17181E', RED = '#D8412F';
const fact = (label: string, value: string, x: number, w: number): El[] => [
  text(`${label} label`, label, x, 1010, w, 30, 'Archivo', 24, 500, BLACK, { opacity: 0.72, role: 'label' }),
  text(label, value, x, 1048, w, 100, 'Archivo', 38, 700, BLACK, { role: 'body', lineHeight: 1.12 }),
];
const coffee: Demo = {
  id: 'coffee-bag', title: 'Coffee bag label', kind: 'Packaging label, 1080 x 1350',
  study: { server: 'Made Good Designs', call: 'search_design_inspiration({ query: "coffee brand packaging identity" })', found: 'Five roaster identities. All of them: one flat saturated colour, near-black type, off-white. None relies on a photo.', took: 'The discipline: three flat colours and type doing all the work. The colours themselves are our own.' },
  create: { type: 'instagram_post', layout: 'blank', description: 'Front label for a bag of single-origin coffee', palette: [SUN, RED], dark: false, fonts: { display: 'Unbounded', body: 'Archivo' } },
  steps: [
    { says: 'Flat ground, one sun, the wordmark', elements: [
      rect('Ground', 0, 0, 1080, 1350, SUN, { role: 'background' }),
      { type: 'ellipse', name: 'Sun', role: 'decoration', x: 400, y: -250, width: 940, height: 940, fill: RED },
      text('Wordmark', 'Kiln', 64, 600, 960, 340, 'Unbounded', 330, 800, BLACK, { role: 'headline', lineHeight: 1, letterSpacing: -0.04 }),
    ] },
    { says: 'What is in the bag', elements: [
      text('Maker', 'Coffee roasters, Porto', 64, 66, 500, 40, 'Archivo', 30, 600, BLACK, { role: 'brand' }),
      rule('Rule', 64, 972, 952, BLACK, 4),
      ...fact('Origin', 'Guji, Ethiopia', 64, 300), ...fact('Process', 'Washed', 400, 200), ...fact('Tastes like', 'Peach, jasmine, black tea', 640, 380),
      rule('Rule low', 64, 1200, 952, BLACK, 4),
      text('Weight', '250 g whole bean', 64, 1232, 460, 44, 'Archivo', 32, 600, BLACK, { role: 'label' }),
      text('Roast date', 'Roasted 2 December', 556, 1232, 460, 44, 'Archivo', 32, 600, BLACK, { align: 'right', role: 'label' }),
    ] },
  ],
};

const acts: [string, string, string, string][] = [['Salt Choir', 'Friday, 22:30', '#FF8AD8', '#141414'], ['Nine Lakes', 'Friday, 00:15', '#4FD35A', '#141414'], ['Ostra', 'Saturday, 21:00', '#2CC6FF', '#141414'], ['Vela Vela', 'Saturday, 23:30', '#6B3226', '#FFA9E3'], ['Dune FM', 'Sunday, 20:00', '#141414', '#FFFFFF']];
const festival: Demo = {
  id: 'festival-lineup', title: 'Festival line-up', kind: 'Poster, 1200 x 1600',
  study: { server: 'Inspo', call: 'search_screens({ query: "studio portfolio with oversized type", macrostructure: "portfolio-grid" })', found: 'A festival site whose navigation is a stack of flat colour bands, one colour per item, with heavy grotesk type.', took: 'The idea that colour bands can be the whole layout. Here each band is one act.' },
  create: { type: 'poster', layout: 'blank', dimensions: { width: 1200, height: 1600 }, description: 'Line-up poster for a three-day beach music festival', palette: ['#FF4B2B', '#2CC6FF'], dark: false, fonts: { display: 'Archivo', body: 'Archivo' } },
  steps: [
    { says: 'Header band and one band per act', elements: [
      rect('Header', 0, 0, 1200, 140, '#FF4B2B', { role: 'background' }),
      text('Festival', 'Low Tide', 40, 36, 500, 70, 'Archivo', 62, 800, '#141414', { role: 'brand', letterSpacing: -0.02 }),
      text('Where', 'Praia de Moledo, 21 to 23 August', 560, 52, 596, 40, 'Archivo', 30, 600, '#141414', { align: 'right', role: 'label' }),
      ...acts.flatMap(([name, when, bg, fg], i) => [
        rect(`${name} band`, 0, 140 + i * 264, 1200, 264, bg, { role: 'decoration' }),
        text(name, name, 40, 140 + i * 264 + 34, 1120, 190, 'Archivo', 186, 800, fg, { role: i ? 'body' : 'headline', lineHeight: 1, letterSpacing: -0.035 }),
        text(`${name} time`, when, 760, 140 + i * 264 + 214, 396, 36, 'Archivo', 28, 600, fg, { align: 'right', role: 'label' }),
      ]),
    ] },
    { says: 'Footer with the offer', elements: [
      rect('Footer', 0, 1460, 1200, 140, '#FF9A3D', { role: 'decoration' }),
      text('Offer', 'Three days, two stages, one beach.', 40, 1506, 700, 50, 'Archivo', 38, 700, '#141414', { role: 'subheadline' }),
      text('Price', 'Weekend pass €69', 760, 1510, 396, 44, 'Archivo', 34, 700, '#141414', { align: 'right', role: 'cta' }),
    ] },
  ],
};

const NIGHT = '#15233F', CORAL = '#FF6A4D', SKY = '#9CC9FF', BONE = '#F3EEE4';
const sleeve: Demo = {
  id: 'record-sleeve', title: 'Record sleeve', kind: 'Album cover, 1080 x 1080',
  study: { server: 'Made Good Designs', call: 'browse_inspiration_by_theme({ theme: "geometric" })', found: 'Mid-century sleeves and posters built from two or three overlapping flat shapes, with small, quiet type in one corner.', took: 'Overlap as the image: three circles, blended so the intersections make the extra colours.' },
  create: { type: 'instagram_square', layout: 'blank', description: 'Album cover for an ambient record', palette: [CORAL, SKY], dark: true, fonts: { display: 'Syne', body: 'DM Sans' } },
  steps: [
    { says: 'Three circles, blended where they meet', elements: [
      rect('Ground', 0, 0, 1080, 1080, NIGHT, { role: 'background' }),
      { type: 'ellipse', name: 'Sun', role: 'decoration', x: 170, y: 240, width: 520, height: 520, fill: CORAL },
      { type: 'ellipse', name: 'Moon', role: 'decoration', x: 390, y: 240, width: 520, height: 520, fill: SKY, blend: 'screen', opacity: 0.85 },
      { type: 'ellipse', name: 'Lake', role: 'decoration', x: 280, y: 420, width: 520, height: 520, fill: BONE, blend: 'soft-light' },
      { type: 'pattern', name: 'Grain', role: 'decoration', pattern: 'grain', x: 0, y: 0, width: 1080, height: 1080, color: '#FFFFFF', opacity: 0.1 },
    ] },
    { says: 'Artist and title, small, in the corners', elements: [
      text('Artist', 'Nine Lakes', 64, 60, 600, 80, 'Syne', 68, 700, BONE, { role: 'headline', lineHeight: 1, letterSpacing: -0.02 }),
      text('Title', 'Slow Weather', 64, 136, 600, 80, 'Syne', 68, 400, SKY, { role: 'subheadline', lineHeight: 1, letterSpacing: -0.02 }),
      text('Label', 'Low Tide Records', 64, 984, 400, 36, 'DM Sans', 26, 500, BONE, { role: 'brand' }),
      text('Catalogue', 'LTR 031, 45 rpm', 616, 984, 400, 36, 'DM Sans', 26, 500, BONE, { align: 'right', role: 'label' }),
    ] },
  ],
};

const LIME = '#D7FF3E', COAL = '#101312', FOG = '#A9B3AE';
const talk: Demo = {
  id: 'talk-card', title: 'Conference talk card', kind: 'Social card, 1600 x 900',
  study: { server: 'Inspo', call: 'find_by_color({ hex: "#D7FF3E" })', found: 'Sites that pair one loud highlighter colour with black use it as a surface, a full panel, rather than as an accent on buttons.', took: 'The colour as a panel: half the card is lime, the type crosses the seam.' },
  create: { type: 'twitter_post', layout: 'blank', description: 'Announcement card for a conference talk', palette: [LIME, COAL], dark: true, fonts: { display: 'Bricolage Grotesque', body: 'IBM Plex Mono' } },
  steps: [
    { says: 'Two panels and a speaker disc on the seam', elements: [
      rect('Ground', 0, 0, 1600, 900, COAL, { role: 'background' }),
      rect('Panel', 1040, 0, 560, 900, LIME, { role: 'decoration' }),
      { type: 'pattern', name: 'Grid', role: 'decoration', pattern: 'grid', x: 1040, y: 0, width: 560, height: 900, color: COAL, scale: 56, weight: 1.5, opacity: 0.22 },
      { type: 'ellipse', name: 'Disc', role: 'decoration', x: 1130, y: 260, width: 380, height: 380, fill: COAL },
      text('Initials', 'AO', 1130, 368, 380, 170, 'Bricolage Grotesque', 150, 700, LIME, { align: 'center', role: 'label', lineHeight: 1, letterSpacing: -0.03 }),
    ] },
    { says: 'Title, speaker, time and room', elements: [
      text('Event', 'Agents Day Lagos', 80, 72, 600, 36, 'IBM Plex Mono', 28, 500, LIME, { role: 'brand' }),
      text('Title', 'Your agent has taste now. Use it.', 80, 240, 900, 380, 'Bricolage Grotesque', 136, 700, '#FFFFFF', { role: 'headline', lineHeight: 0.98, letterSpacing: -0.03 }),
      text('Speaker', 'Ada Okonkwo, design engineer', 80, 716, 800, 44, 'Bricolage Grotesque', 38, 500, '#FFFFFF', { role: 'subheadline' }),
      text('When', '14 May, 11:30, Hall B', 80, 776, 800, 36, 'IBM Plex Mono', 28, 400, FOG, { role: 'label' }),
    ] },
  ],
};

export const DEMOS: Demo[] = [wave, lily, coffee, festival, sleeve, talk];

/** Two more bags from the same label: same layout, new colours and facts. Each is one edit_graphic call. */
export const KILN_VARIANTS: { id: string; name: string; ground: string; sun: string; ink: string; facts: Record<string, string> }[] = [
  { id: 'huila', name: 'Huila, Colombia', ground: '#2B59C3', sun: '#F2B632', ink: '#FFFFFF', facts: { Origin: 'Huila, Colombia', Process: 'Honey', 'Tastes like': 'Red apple, caramel, cocoa' } },
  { id: 'nyeri', name: 'Nyeri, Kenya', ground: '#F1E9DC', sun: '#17181E', ink: '#17181E', facts: { Origin: 'Nyeri, Kenya', Process: 'Washed', 'Tastes like': 'Blackcurrant, lime, brown sugar' } },
];

/** Interfaces for the same brands, so the agent's graphics show up inside its own pages. `img` holds data URLs of renders made earlier in the build. */
export const UI_DEMOS = (img: Record<string, string>) => [
  {
    id: 'store', title: 'Coffee store', kind: 'Web page, responsive', tool: 'create_ui_design', shot: 'screenshot' as const,
    study: { server: 'Inspo' as const, call: 'recommend({ brief: "Online shop for a small coffee roaster. The bags are the heroes." })', found: 'Small-brand shops that work put the product at near life size in the first screen and keep the page to three or four sections.', took: 'A split hero with the bag itself, then the three coffees, then one short story. No feature grid, no pricing table.' },
    args: {
      type: 'ecommerce_website', brand: 'Kiln', description: 'Online shop for Kiln, a small coffee roaster in Porto', dark: false, palette: ['#C9371F', SUN], fonts: { display: 'Unbounded', body: 'Archivo' },
      sections: ['nav', 'hero', 'products', 'content', 'testimonials', 'cta', 'footer'],
      content: {
        nav: { links: [{ label: 'Coffee' }, { label: 'Subscriptions' }, { label: 'Our roastery' }], cta: { label: 'Shop coffee' }, secondaryCta: { label: 'Sign in' } },
        hero: { variant: 'split', note: 'This week: Guji, Huila and Nyeri', headline: 'Roasted Monday, at your door by Thursday', text: 'Three single-origin coffees, roasted in small batches in Porto and sent out the same week.', primary: { label: 'Shop this week\'s roast' }, secondary: { label: 'How subscriptions work' }, proof: ['Free delivery in Portugal and Spain', 'Pause or cancel any time'], image: img.shelf },
        products: { title: 'On the roaster this week', text: 'Every bag is 250 g of whole beans. We grind on request.', items: [{ name: 'Guji, Ethiopia', price: '€14', tag: 'Washed', meta: 'Peach, jasmine, black tea', image: img.guji }, { name: 'Huila, Colombia', price: '€13', tag: 'Honey', meta: 'Red apple, caramel, cocoa', image: img.huila }, { name: 'Nyeri, Kenya', price: '€15', tag: 'Washed', meta: 'Blackcurrant, lime, brown sugar', image: img.nyeri }] },
        content: { title: 'A kiln, a drum roaster and four people', paragraphs: ['We started in a former tile workshop in Bonfim. The kiln is still in the corner, which is where the name comes from.', 'We buy from the same six farms every year and pay them before the harvest, so they can plan and we get first pick.'], visual: 'arcs', action: { label: 'Visit the roastery' } },
        testimonials: { title: 'From people who drink it', items: [{ quote: 'The Guji tastes like someone squeezed a peach into my cup. I have stopped buying anything else.', name: 'Inês Carvalho', role: 'Subscriber since 2024' }, { quote: 'It arrives three days after roasting, every time. That is the whole reason I subscribed.', name: 'Tomás Reyes', role: 'Home brewer, Madrid' }, { quote: 'We switched the café to Kiln and regulars noticed in the first week.', name: 'Marta Lopes', role: 'Owner, Café Aurora' }] },
        cta: { title: 'Fresh coffee every two weeks', text: 'Pick a coffee or let us choose. From €12 a bag, delivery included.', primary: { label: 'Start a subscription' }, secondary: { label: 'Buy one bag first' } },
        footer: { tagline: 'Coffee roasters, Porto.', columns: [{ title: 'Shop', links: ['This week\'s coffee', 'Subscriptions', 'Taster box', 'Gift cards'] }, { title: 'Help', links: ['Delivery', 'Brewing guides', 'Wholesale', 'Contact'] }, { title: 'Kiln', links: ['Our roastery', 'The farms', 'Journal'] }], legal: '© 2026 Kiln Coffee Roasters' },
      },
    },
  },
  {
    id: 'box-office', title: 'Festival box office', kind: 'Dashboard', tool: 'create_dashboard_design', shot: 'screenshot' as const,
    study: { server: 'Inspo' as const, call: 'search_screens({ query: "ticketing or events dashboard, dense, operational" })', found: 'Operational dashboards keep colour for status only and lead with the numbers someone checks every morning.', took: 'Four numbers first, sales over time second, the table of ticket types third. The festival orange appears only where something needs attention.' },
    args: {
      brand: 'Low Tide', description: 'Ticket sales dashboard for the Low Tide music festival', variant: 'analytics', dark: false, palette: ['#CF3A17', '#141414'], fonts: { display: 'Archivo', body: 'Archivo' },
      content: {
        shell: { title: 'Box office', subtitle: '38 days until gates open', nav: [{ label: 'Box office', icon: 'layout-dashboard', active: true }, { label: 'Orders', icon: 'receipt', badge: '12' }, { label: 'Line-up', icon: 'music' }, { label: 'Guests', icon: 'users' }, { label: 'Payouts', icon: 'wallet' }], user: { name: 'Rita Sousa', role: 'Festival director' }, actions: [{ label: 'Export', icon: 'download' }, { label: 'Release tickets', icon: 'plus', primary: true }], searchPlaceholder: 'Search orders or guests' },
        'd.kpis': { items: [{ label: 'Tickets sold', value: '8,412', delta: '+312 this week', trend: 'up', spark: [3, 4, 4, 5, 7, 8, 9, 12] }, { label: 'Revenue', value: '€541,880', delta: '+6.1%', trend: 'up', spark: [20, 24, 26, 30, 41, 45, 50, 58] }, { label: 'Capacity left', value: '1,588', delta: '84% sold', trend: 'flat', spark: [60, 52, 47, 40, 33, 27, 21, 16] }, { label: 'Refund requests', value: '23', delta: '+9 since Monday', trend: 'down', spark: [1, 1, 2, 2, 2, 4, 6, 9] }] },
        'd.chart': { title: 'Tickets sold per week', subtitle: 'The jump in week 6 is the line-up announcement', kind: 'bar', labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8', 'W9', 'W10'], series: [{ name: 'Weekend pass', data: [310, 280, 240, 260, 300, 1240, 980, 720, 610, 540] }, { name: 'Day ticket', data: [90, 110, 100, 120, 150, 520, 460, 400, 380, 392] }] },
        'd.donut': { title: 'Who is coming', subtitle: 'By ticket type', total: '8,412', totalLabel: 'tickets', segments: [{ label: 'Weekend pass', value: 5480 }, { label: 'Saturday', value: 1620 }, { label: 'Friday', value: 790 }, { label: 'Sunday', value: 522 }] },
        'd.table': { title: 'Ticket types', action: 'Edit prices', columns: [{ key: 'type', label: 'Ticket', kind: 'strong' }, { key: 'price', label: 'Price', align: 'right' }, { key: 'sold', label: 'Sold', align: 'right' }, { key: 'left', label: 'Left', align: 'right' }, { key: 'status', label: 'Status', kind: 'status' }], rows: [{ type: 'Weekend pass', price: '€69', sold: '5,480', left: '520', status: 'Selling' }, { type: 'Saturday', price: '€35', sold: '1,620', left: '180', status: 'Almost gone' }, { type: 'Friday', price: '€29', sold: '790', left: '410', status: 'Selling' }, { type: 'Sunday', price: '€29', sold: '522', left: '478', status: 'Slow' }, { type: 'Camping add-on', price: '€18', sold: '1,204', left: '0', status: 'Sold out' }] },
        'd.activity': { title: 'Today', items: [{ title: '42 weekend passes sold', text: 'After the Salt Choir post', time: '10 min ago', icon: 'ticket' }, { title: 'Refund approved', text: 'Order 20418, 2 day tickets', time: '1 h ago', icon: 'rotate-ccw' }, { title: 'Saturday is 90% sold', text: 'Consider releasing the held 150', time: '3 h ago', icon: 'alert-triangle' }, { title: 'Payout sent', text: '€48,200 to the festival account', time: 'Yesterday', icon: 'wallet' }] },
      },
    },
  },
  {
    id: 'coffee-app', title: 'Coffee app, six screens', kind: 'Mobile app', tool: 'create_mobile_app_design', shot: 'board' as const,
    study: { server: 'Inspo' as const, call: 'find_components({ component: "product-grid", platform: "mobile" })', found: 'Shopping apps for a handful of products skip categories and search results and open straight on the products.', took: 'The shop tab is the three bags. The label art carries over from the packaging, so the app needs no other imagery.' },
    args: {
      brand: 'Kiln', description: 'A shop app for Kiln coffee roasters: browse the three coffees, order a bag, manage a subscription', style: 'bold, warm, playful', dark: false, palette: ['#C9371F', SUN], fonts: { display: 'Unbounded', body: 'Archivo' },
      screens: ['Onboarding', 'Login', 'Home', 'Cart', 'Profile', 'Settings'],
      content: {
        cart: { 'm.header': { title: 'Your bag' }, 'm.list': { items: [{ title: 'Guji, Ethiopia', subtitle: '250 g, whole bean', value: '€14.00' }, { title: 'Nyeri, Kenya', subtitle: '250 g, ground for filter', value: '€15.00' }, { title: 'Taster box', subtitle: '3 x 250 g', value: '€36.00' }] }, 'm.banner': { title: 'Delivery is on us', text: 'Orders over €30 ship free in Portugal and Spain.', icon: 'truck' }, 'm.detail': { rows: [{ label: 'Subtotal', value: '€65.00' }, { label: 'Delivery', value: 'Free' }, { label: 'Total', value: '€65.00' }] }, 'm.button': { label: 'Pay €65.00' } },
        profile: { 'm.profile': { name: 'Inês Carvalho', detail: 'Subscriber since 2024', stats: [{ label: 'Bags', value: '41' }, { label: 'Next roast', value: 'Mon' }, { label: 'Saved', value: '€58' }] } },
        onboarding: { 'm.onboarding': { title: 'Coffee, three days from the roaster', text: 'Order a bag or set up a delivery every two weeks.', image: img.guji, primary: 'Get started', secondary: 'I have an account' } },
        home: { 'm.header': { title: 'This week', subtitle: 'Roasted on Monday 30 November', large: true }, 'm.search': { placeholder: 'Search coffees' }, 'm.chips': { options: ['All', 'Filter', 'Espresso', 'Decaf'] }, 'm.products': { items: [{ name: 'Guji, Ethiopia', price: '€14', meta: 'Peach, jasmine', image: img.guji }, { name: 'Huila, Colombia', price: '€13', meta: 'Apple, caramel', image: img.huila }, { name: 'Nyeri, Kenya', price: '€15', meta: 'Blackcurrant, lime', image: img.nyeri }, { name: 'Taster box', price: '€36', meta: 'All three, 3 x 250 g', image: img.guji }] } },
      },
    },
  },
];
