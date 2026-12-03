// Dev utility: render UI briefs to screenshots for visual review.
import fs from 'node:fs';
import path from 'node:path';
import { composeUi, renderScreenHtml, renderBoardHtml } from '@adi/ui-engine';
import { screenshotHtml, closeBrowser, inspectUi } from '@adi/renderer';
import { VIEWPORTS } from '@adi/shared';

const out = path.resolve('examples/output/tmp');
fs.mkdirSync(out, { recursive: true });
const which = process.argv[2] ?? 'landing';
const t0 = Date.now();
if (which === 'landing' || which === 'dash') {
  const { doc, notes } = composeUi(which === 'landing'
    ? { type: 'landing_page', description: process.argv[3] ?? 'A premium SaaS landing page for an AI analytics product', style: process.argv[4] ?? 'minimal, editorial, sophisticated', sections: ['hero', 'features', 'testimonials', 'pricing', 'faq', 'footer'], variant: Number(process.argv[5] ?? 0) }
    : { type: 'dashboard', description: process.argv[3] ?? 'Analytics dashboard for a SaaS product', style: process.argv[4] ?? 'modern clean' });
  console.log(doc.theme.name, notes);
  const html = await renderScreenHtml(doc);
  fs.writeFileSync(path.join(out, `${which}.html`), html);
  for (const vp of ['desktop', 'mobile'] as const) {
    const s = await screenshotHtml(html, { viewport: VIEWPORTS[vp], fullPage: true });
    fs.writeFileSync(path.join(out, `${which}-${vp}.png`), s.data);
    console.log(vp, s.width, s.height);
  }
  const rep = await inspectUi(doc);
  console.log(rep.score, rep.summary); for (const i of rep.issues.slice(0, 12)) console.log(' -', i.severity, i.code, i.viewport, i.message);
} else {
  const { doc, notes } = composeUi({ type: 'mobile_app', description: process.argv[3] ?? 'A banking application', style: process.argv[4] ?? 'fintech trust' });
  console.log(doc.theme.name, notes, doc.screens.map((s) => s.name).join(', '));
  const b = await renderBoardHtml(doc);
  const s = await screenshotHtml(b.html, { viewport: { width: b.width, height: b.height } });
  fs.writeFileSync(path.join(out, 'mobile-board.png'), s.data);
  const rep = await inspectUi(doc);
  console.log(rep.score, rep.summary); for (const i of rep.issues.slice(0, 12)) console.log(' -', i.severity, i.code, i.screenId, i.message);
}
console.log(Date.now() - t0, 'ms');
await closeBrowser();
