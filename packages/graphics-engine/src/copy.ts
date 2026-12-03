import { type GraphicContent, hashString, rng } from '@adi/shared';

interface CopySet { match: string[]; headlines: string[]; subs: string[]; ctas: string[]; eyebrows: string[] }

/** Fallback copy used only when the agent supplies no `content` and no LLM provider is configured. */
const BANK: CopySet[] = [
  { match: ['tech', 'technology', 'software', 'ai', 'saas', 'app', 'data', 'cloud', 'startup', 'digital', 'analytics', 'platform'],
    headlines: ['Built for what comes next', 'Less busywork. More breakthroughs.', 'The smarter way to ship'],
    subs: ['Tools that turn complex work into clear decisions, without slowing your team down.', 'One platform for the work that moves your product forward.'],
    ctas: ['Get early access', 'See it in action'], eyebrows: ['New release', 'Now available'] },
  { match: ['finance', 'bank', 'banking', 'fintech', 'invest', 'money', 'payment', 'insurance', 'wealth'],
    headlines: ['Your money, finally in focus', 'Banking that keeps up with you', 'Grow what you have earned'],
    subs: ['Clear fees, instant transfers, and savings tools that work in the background.', 'Everything you need to spend, save and plan in one place.'],
    ctas: ['Open an account', 'Start saving'], eyebrows: ['No hidden fees', 'Members first'] },
  { match: ['food', 'restaurant', 'coffee', 'cafe', 'bakery', 'menu', 'pizza', 'burger', 'drink', 'kitchen', 'chef'],
    headlines: ['Made fresh, every morning', 'Come hungry', 'A table worth gathering around'],
    subs: ['Seasonal ingredients, cooked simply and served with care.', 'Small-batch, slow-made, and ready when you are.'],
    ctas: ['Reserve a table', 'Order now'], eyebrows: ['Seasonal menu', 'Open daily'] },
  { match: ['fashion', 'clothing', 'apparel', 'style', 'collection', 'boutique', 'streetwear', 'jewelry', 'luxury'],
    headlines: ['The new season has arrived', 'Dress like you mean it', 'Quiet pieces, loud presence'],
    subs: ['Considered cuts and lasting materials, made in limited runs.', 'A collection designed to be worn for years, not weeks.'],
    ctas: ['Shop the collection', 'Explore the edit'], eyebrows: ['New collection', 'Limited edition'] },
  { match: ['fitness', 'gym', 'sport', 'workout', 'training', 'run', 'athlete', 'yoga'],
    headlines: ['Stronger starts today', 'Show up. Level up.', 'Train with purpose'],
    subs: ['Coached sessions, real progress tracking, and a crew that keeps you coming back.', 'Programs built around your goals and your schedule.'],
    ctas: ['Start free trial', 'Join the club'], eyebrows: ['New members', 'This week'] },
  { match: ['sale', 'discount', 'offer', 'deal', 'promo', 'promotion', 'black friday', 'clearance'],
    headlines: ['The big sale is on', 'Save more this week', 'Good things, better prices'],
    subs: ['Limited-time prices across the entire range. When it is gone, it is gone.', 'Our lowest prices of the season, for a few days only.'],
    ctas: ['Shop the sale', 'Claim your offer'], eyebrows: ['Limited time', 'This week only'] },
  { match: ['event', 'conference', 'summit', 'festival', 'concert', 'meetup', 'webinar', 'launch', 'party', 'workshop', 'music'],
    headlines: ['Save the date', 'Join us live', 'One night. Do not miss it.'],
    subs: ['Talks, people and ideas worth clearing your calendar for.', 'Limited seats. Doors open early.'],
    ctas: ['Get tickets', 'Reserve your seat'], eyebrows: ['Live event', 'Registration open'] },
  { match: ['travel', 'hotel', 'flight', 'trip', 'vacation', 'tour', 'resort', 'jet', 'aviation'],
    headlines: ['Go further, arrive rested', 'Your next escape starts here', 'Somewhere worth the journey'],
    subs: ['Handpicked stays and seamless journeys, planned around you.', 'Travel made effortless from door to destination.'],
    ctas: ['Plan your trip', 'Book now'], eyebrows: ['Now booking', 'Featured escape'] },
  { match: ['health', 'wellness', 'medical', 'clinic', 'care', 'skincare', 'beauty', 'spa', 'mental'],
    headlines: ['Care that fits your life', 'Feel good in your skin', 'Small rituals, real results'],
    subs: ['Thoughtful care backed by people who listen.', 'Clean formulas and simple routines that actually work.'],
    ctas: ['Book a visit', 'Discover more'], eyebrows: ['New', 'Trusted care'] },
  { match: ['course', 'learn', 'education', 'school', 'class', 'academy', 'training', 'bootcamp', 'hiring', 'job', 'career'],
    headlines: ['Learn it. Use it tomorrow.', 'Your next chapter starts here', 'We are hiring'],
    subs: ['Practical lessons from people who do the work every day.', 'Join a team that takes craft seriously.'],
    ctas: ['Enroll today', 'Apply now'], eyebrows: ['Enrollment open', 'Join the team'] },
];
const GENERIC: CopySet = { match: [],
  headlines: ['Something good is coming', 'Made with intention', 'See what is new'],
  subs: ['Crafted with care and built to last. Discover the difference detail makes.', 'A fresh take, designed for the way you actually live and work.'],
  ctas: ['Learn more', 'Get started'], eyebrows: ['Introducing', 'Just launched'] };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Pull a brand name out of phrasing like `for Acme Labs` / `brand called "Nimbus"`. */
export function extractBrand(description?: string): string | undefined {
  if (!description) return undefined;
  const q = description.match(/(?:called|named|brand|company|for)\s+["“']([^"”']{2,40})["”']/i);
  if (q) return q[1].trim();
  const m = description.match(/\b(?:for|by|from|called|named|at)\s+((?:[A-Z][A-Za-z0-9&'.]+)(?:\s+[A-Z][A-Za-z0-9&'.]+){0,2})/);
  if (m && !/^(A|An|The|My|Our|Your|AI|Instagram|Facebook|Twitter|LinkedIn|YouTube|SaaS|B2B)$/.test(m[1])) return m[1].trim();
  return undefined;
}

/** Fill in any missing copy from the brief so every design has real words, never lorem ipsum. */
export function deriveContent(input: { description?: string; type?: string; content?: GraphicContent; seed?: number }): { content: GraphicContent; derived: string[] } {
  const given = Object.fromEntries(Object.entries(input.content ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '')) as GraphicContent;
  const desc = input.description ?? '';
  const derived: string[] = [];
  const r = rng((input.seed ?? 0) + hashString(desc));
  const lower = ` ${desc.toLowerCase()} `;
  const set = BANK.map((s) => ({ s, n: s.match.filter((k) => lower.includes(` ${k}`) || lower.includes(`${k} `)).length })).sort((a, b) => b.n - a.n)[0];
  const copy = set.n > 0 ? set.s : GENERIC;
  const content: GraphicContent = { ...given };
  // Quoted text in a description is treated as the literal headline.
  const quoted = desc.match(/(?:headline|title|text|saying|says|reads?)\s*:?\s*["“]([^"”]{3,90})["”]/i);
  if (!content.headline) {
    content.headline = quoted ? quoted[1] : r.pick(copy.headlines);
    derived.push('headline');
  }
  const minimal = !!given.headline && !given.subheadline && !given.body;
  if (!content.subheadline && !content.body && !minimal) { content.subheadline = r.pick(copy.subs); derived.push('subheadline'); }
  if (!content.cta && !given.headline && !['logo', 'illustration', 'presentation_slide', 'poster'].includes(input.type ?? '')) { content.cta = r.pick(copy.ctas); derived.push('cta'); }
  if (!content.eyebrow && !given.headline) { content.eyebrow = r.pick(copy.eyebrows); derived.push('eyebrow'); }
  if (!content.brand) { const b = extractBrand(desc); if (b) { content.brand = cap(b); derived.push('brand'); } }
  return { content, derived };
}
