/**
 * Renders the favicon, app icons and default share image from the site logo
 * (src/components/logo.tsx) and fonts. Run after changing the logo or brand colours:
 *
 *   node scripts/brand-assets.mjs && python3 scripts/brand-ico.py
 *
 * Needs Playwright with Chromium (not a project dependency: `npx playwright install chromium`).
 * Writes src/app/icon.svg, src/app/apple-icon.png and public/brand/*.
 */
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";

// require() so a global Playwright install (NODE_PATH) is found too
const { chromium } = createRequire(import.meta.url)("playwright");

const C = { granite: "#1c1b19", granite700: "#3f3d37", moss: "#3f9d4e", moss100: "#d6efd9", chalk: "#fbfaf7", ember: "#d9622b" };

/** The header LogoMark on a 32x32 grid. `rx` 0 gives a full-bleed square for platforms that round it themselves. */
const mark = ({ rx = 8, scale = 1 } = {}) => {
  const t = `translate(${16 - 16 * scale} ${16 - 16 * scale}) scale(${scale})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${rx}" fill="${C.granite}"/>
  <g transform="${t}">
    <path d="M5 25 L13 11 L17 17 L20 13 L27 25 Z" fill="${C.moss}"/>
    <path d="M13 11 L15.5 15.2 L13.6 14 L11.4 15.6 Z" fill="${C.chalk}"/>
  </g>
</svg>
`;
};

/** Topographic rings like the homepage hero background */
const rings = (cx, cy, n, step, color, opacity) =>
  Array.from({ length: n }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${60 + i * step}" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1.5"/>`).join("");

const ogHtml = `<!doctype html><html><head>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Roboto+Slab:wght@700&display=block" rel="stylesheet">
<style>
  *{margin:0;box-sizing:border-box}
  body{width:1200px;height:630px;background:${C.granite};color:${C.chalk};font-family:Inter,sans-serif;position:relative;overflow:hidden}
  .bg{position:absolute;inset:0}
  .wrap{position:absolute;inset:0;padding:72px 80px;display:flex;flex-direction:column}
  .brand{display:flex;align-items:center;gap:18px}
  .brand svg{width:64px;height:64px}
  .name{font-family:'Roboto Slab',serif;font-weight:700;font-size:34px;letter-spacing:-.01em}
  .pill{margin-top:64px;align-self:flex-start;background:${C.moss100};color:#256533;font-weight:700;font-size:17px;letter-spacing:.18em;padding:9px 18px;border-radius:999px}
  h1{margin-top:22px;font-family:'Roboto Slab',serif;font-weight:700;font-size:92px;line-height:1.02;letter-spacing:-.02em}
  h1 .u{position:relative;display:inline-block}
  h1 .u svg{position:absolute;left:0;right:0;bottom:-14px;width:100%;height:18px}
  .sub{margin-top:auto;font-size:26px;color:#d4d2cb;}
  .url{margin-left:auto;font-weight:600;color:#b3b0a6;font-size:22px}
</style></head><body>
<svg class="bg" viewBox="0 0 1200 630">${rings(1080, 90, 14, 46, C.chalk, 0.07)}
  <g transform="translate(${700 - 5 * 22} ${630 - 25 * 22}) scale(22)">
    <path d="M5 25 L13 11 L17 17 L20 13 L27 25 Z" fill="${C.moss}"/>
    <path d="M13 11 L15.5 15.2 L13.6 14 L11.4 15.6 Z" fill="${C.chalk}"/>
  </g>
</svg>
<div class="wrap">
  <div class="brand">${mark().replace('<rect width="32" height="32" rx="8" fill="#1c1b19"/>', '<rect width="32" height="32" rx="8" fill="#2b2a26"/>')}<span class="name">Rock Climbers Tribe</span><span class="url">rockclimberstribe.com</span></div>
  <div class="pill">INDEPENDENT CLIMBING GEAR REVIEWS</div>
  <h1>Climb smarter.<br><span class="u">Buy once.<svg viewBox="0 0 300 18" preserveAspectRatio="none"><path d="M4 12 Q150 2 296 10" stroke="${C.ember}" stroke-width="5" fill="none" stroke-linecap="round"/></svg></span></h1>
  <div class="sub">Honest reviews and beginner guides for rock climbers</div>
</div>
</body></html>`;

async function png(page, html, w, h, out) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, omitBackground: true });
  console.log("wrote", out);
}

const svgPage = (svg, size) =>
  `<!doctype html><html><body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</div></body></html>`;

await mkdir("public/brand", { recursive: true });
await writeFile("src/app/icon.svg", mark());
console.log("wrote src/app/icon.svg");

const browser = await chromium.launch();
const page = await browser.newPage();
await png(page, svgPage(mark({ rx: 0 }), 180), 180, 180, "src/app/apple-icon.png");
await png(page, svgPage(mark(), 192), 192, 192, "public/brand/icon-192.png");
await png(page, svgPage(mark(), 512), 512, 512, "public/brand/icon-512.png");
// Android crops maskable icons to a circle, so keep the mountain inside the middle 80%
await png(page, svgPage(mark({ rx: 0, scale: 0.78 }), 512), 512, 512, "public/brand/icon-maskable-512.png");
// Square logo for the Organization schema (Google wants at least 112x112)
await png(page, svgPage(mark({ rx: 0 }), 512), 512, 512, "public/brand/logo-512.png");
// favicon.ico source, rendered by scripts/brand-ico.py
await png(page, svgPage(mark(), 256), 256, 256, "/tmp/favicon-256.png");
await png(page, ogHtml, 1200, 630, "public/brand/og-default.png");
await browser.close();
