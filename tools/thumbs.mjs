// Re-takes the Visualizations thumbnails from the live project pages.
// Run by .github/workflows/refresh-thumbnails.yml; locally: npx playwright install chromium && node tools/thumbs.mjs
import { chromium } from 'playwright';

const SITE = process.env.SITE_URL || 'https://gelnagar.github.io';
const shots = [
  { url: process.env.TRIPOLI_URL || 'https://tripoli.gordonelnagar.dev/', out: 'img/libya.png',
    // hide the AI-password popup and first-visit tip so the map shows
    prep: () => { for (const id of ['welcome', 'tip']) { const e = document.getElementById(id); if (e) e.hidden = true; } } },
  { url: `${SITE}/nmac/nmac-map.html`, out: 'img/nmac.png' },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
for (const s of shots) {
  try {
    const res = await page.goto(s.url, { waitUntil: 'networkidle', timeout: 60000 });
    if (!res || !res.ok()) { console.log(`skip ${s.url}: HTTP ${res && res.status()}`); continue; }
    await page.waitForTimeout(4000);
    if (s.prep) { await page.evaluate(s.prep); await page.waitForTimeout(800); }
    await page.screenshot({ path: s.out });
    console.log(`wrote ${s.out}`);
  } catch (e) { console.log(`skip ${s.url}: ${e.message}`); }  // keep the old thumbnail
}
await browser.close();
