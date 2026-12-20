// Re-takes the Visualizations thumbnails from the live project pages.
// Tripoli is not re-taken: its card shows a fixed still from the demo (img/libya-demo.jpg, the closing frame).
// Run by .github/workflows/refresh-thumbnails.yml; locally: npx playwright install chromium && node tools/thumbs.mjs
import { chromium } from 'playwright';

const SITE = process.env.SITE_URL || 'https://gelnagar.github.io';
const shots = [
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
