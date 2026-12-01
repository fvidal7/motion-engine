// Capture a store's site for a video brief: screenshots, text, contacts, prices, colors, fonts, images.
//   node capture.mjs https://loja.com.br [--out refs/site] [--max-images 40]
// Writes <out>/capture.json (everything), <out>/capture.md (summary to read first),
// <out>/shots/*.png (desktop + mobile), <out>/images/* and <out>/fonts/* (downloaded).
// Reads public pages only: no logins, no clicking consent banners.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const URL_ = args.find((a) => /^https?:\/\//.test(a));
if (!URL_) throw new Error('usage: node capture.mjs https://site [--out refs/site]');
const OUT = opt('out', 'refs/site'), MAX_IMAGES = Number(opt('max-images', 40));
for (const d of ['shots', 'images', 'fonts']) mkdirSync(join(OUT, d), { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1440, height: 900 },
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' });
const page = await ctx.newPage();
const fontUrls = new Set();
page.on('response', (r) => { const u = r.url();
  if (/\.(woff2?|ttf|otf)(\?|$)/i.test(u) && !/icomoon|awesome|icons?[-_.]|material-?symbols|glyph/i.test(u)) fontUrls.add(u); });

async function open(p, url) {
  try { await p.goto(url, { waitUntil: 'networkidle', timeout: 45000 }); }
  catch { await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }); await p.waitForTimeout(3000); }
  // Scroll through once so lazy images load, then back to the top
  await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight && y < 30000; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
    window.scrollTo(0, 0);
  });
  await p.waitForTimeout(800);
}

await open(page, URL_);
const finalUrl = page.url();
await page.screenshot({ path: join(OUT, 'shots/desktop_top.png') });
await page.screenshot({ path: join(OUT, 'shots/desktop_full.png'), fullPage: true, clip: undefined }).catch(() => {});

const data = await page.evaluate(() => {
  const meta = (sel) => document.querySelector(sel)?.content || null;
  const abs = (u) => { try { return new URL(u, location.href).href; } catch { return null; } };
  const hex = (c) => { const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/); if (!m || (m[4] !== undefined && +m[4] < 0.5)) return null;
    return '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('').toUpperCase(); };

  // Colors and fonts weighted by visible area / text length
  const colors = {}, fonts = {};
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.1) continue;
    const area = Math.min(r.width * r.height, 1440 * 900);
    const bg = hex(cs.backgroundColor); if (bg) colors[bg] = (colors[bg] || 0) + area;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (own) {
      const fg = hex(cs.color); if (fg) colors[fg] = (colors[fg] || 0) + own.length * 400;
      const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      fonts[fam] = (fonts[fam] || 0) + own.length * (parseFloat(cs.fontSize) || 16);
    }
  }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
  const total = Object.values(colors).reduce((a, b) => a + b, 0) || 1;

  const jsonld = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .map((s) => { try { return JSON.parse(s.textContent); } catch { return null; } }).filter(Boolean);

  const links = [...document.querySelectorAll('a[href]')].map((a) => a.href);
  const pick = (re) => [...new Set(links.filter((h) => re.test(h)))].slice(0, 10);
  const text = document.body.innerText.replace(/\n{3,}/g, '\n\n').trim();

  // Prices with the nearest heading-ish context
  const prices = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode() && prices.length < 60) {
    const t = walker.currentNode.textContent;
    if (!/R\$\s?\d/.test(t)) continue;
    let box = walker.currentNode.parentElement;
    for (let i = 0; i < 4 && box && box.innerText.length < 40; i++) box = box.parentElement;
    // Product name: climb to the card that holds a title-like element without a price in it
    let name = null;
    for (let up = box, i = 0; up && i < 8 && !name; up = up.parentElement, i++) {
      const el = [...up.querySelectorAll('h1,h2,h3,h4,h5,h6,[class*="name" i],[class*="title" i],a[title]')]
        .find((e) => /[a-zà-ú]{3}/i.test(e.innerText || e.title || '') && !/R\$/.test(e.innerText || ''));
      if (el) name = (el.innerText || el.title).replace(/\s+/g, ' ').trim().slice(0, 90);
    }
    const block = (box?.innerText || t).replace(/\s+/g, ' ').trim().slice(0, 140);
    const ctx = name && !block.includes(name) ? `${name} | ${block}` : block;
    if (!prices.some((p) => p.context === ctx)) prices.push({ price: t.match(/R\$\s?[\d.,]+/)[0], context: ctx });
  }

  const imgs = [...document.querySelectorAll('img')].map((im) => ({
    src: abs(im.currentSrc || im.src), alt: im.alt || '', w: im.naturalWidth, h: im.naturalHeight,
    logo: /logo|brand|marca/i.test([im.src, im.alt, im.className, im.id, im.closest('header') ? 'header' : ''].join(' ')),
  })).filter((i) => i.src && !i.src.startsWith('data:') && (i.logo || (i.w >= 200 && i.h >= 150)));
  const inlineLogo = [...document.querySelectorAll('header svg, [class*="logo" i] svg, a[href="/"] svg')][0]?.outerHTML || null;

  return {
    title: document.title, description: meta('meta[name="description"]'),
    siteName: meta('meta[property="og:site_name"]'), ogImage: abs(meta('meta[property="og:image"]') || ''),
    themeColor: meta('meta[name="theme-color"]'),
    icons: [...document.querySelectorAll('link[rel*="icon"]')].map((l) => abs(l.href)),
    colors: top(colors, 12).map(([c, w]) => ({ hex: c, share: +(w / total).toFixed(3) })),
    fonts: top(fonts, 6).map(([f]) => f),
    jsonld,
    contacts: { phone: pick(/^tel:/), email: pick(/^mailto:/), whatsapp: pick(/wa\.me|api\.whatsapp|whatsapp\.com/),
      instagram: pick(/instagram\.com/), facebook: pick(/facebook\.com/), tiktok: pick(/tiktok\.com/),
      delivery: pick(/ifood|rappi|aiqfome|mercadolivre|shopee/), maps: pick(/google\.[^/]+\/maps|goo\.gl\/maps|maps\.app/) },
    prices, images: imgs, inlineLogo, text: text.slice(0, 20000),
  };
});

// Mobile view: how the store presents itself on a phone (and the likely hero for a 9:16 film)
const mobile = await browser.newContext({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36' });
const mp = await mobile.newPage();
await open(mp, finalUrl).catch(() => {});
await mp.screenshot({ path: join(OUT, 'shots/mobile_top.png') }).catch(() => {});
await mp.screenshot({ path: join(OUT, 'shots/mobile_full.png'), fullPage: true }).catch(() => {});
await mobile.close();

// Downloads: logo candidates first, then the largest images; fonts as seen on the wire
const saved = [];
const ordered = [...data.images].sort((a, b) => (b.logo - a.logo) || (b.w * b.h - a.w * a.h));
const seen = new Set();
for (const im of [...(data.ogImage ? [{ src: data.ogImage, alt: 'og:image', w: 0, h: 0, logo: false }] : []), ...ordered]) {
  if (saved.length >= MAX_IMAGES || seen.has(im.src)) continue; seen.add(im.src);
  try {
    const r = await ctx.request.get(im.src, { timeout: 20000 }); if (!r.ok()) continue;
    const type = r.headers()['content-type'] || '';
    if (!/^image\//.test(type)) continue;                    // error pages and redirects served as HTML
    const ext = /svg/.test(type) ? '.svg' : /png/.test(type) ? '.png' : /webp/.test(type) ? '.webp' : /avif/.test(type) ? '.avif' : /jpe?g/.test(type) ? '.jpg' : /gif/.test(type) ? '.gif' : extname(new URL(im.src).pathname).slice(0, 5) || '.img';
    const file = `${String(saved.length).padStart(2, '0')}${im.logo ? '_logo' : ''}${ext}`;
    writeFileSync(join(OUT, 'images', file), await r.body());
    saved.push({ file: `images/${file}`, ...im });
  } catch {}
}
if (data.inlineLogo) { writeFileSync(join(OUT, 'images/inline_logo.svg'), data.inlineLogo); saved.unshift({ file: 'images/inline_logo.svg', alt: 'inline svg in header', logo: true }); }
const fontsSaved = [];
for (const u of fontUrls) {
  try { const r = await ctx.request.get(u, { timeout: 20000 }); if (!r.ok()) continue;
    const name = decodeURIComponent(new URL(u).pathname.split('/').pop()).replace(/[^\w.-]/g, '_').slice(0, 80);
    writeFileSync(join(OUT, 'fonts', name), await r.body()); fontsSaved.push(`fonts/${name}`); } catch {}
}
await browser.close();

const result = { url: URL_, finalUrl, capturedAt: new Date().toISOString(), ...data, images: saved, fontFiles: fontsSaved };
delete result.inlineLogo;
writeFileSync(join(OUT, 'capture.json'), JSON.stringify(result, null, 1));

// Human/agent summary
const biz = data.jsonld.flatMap((j) => (Array.isArray(j) ? j : j['@graph'] || [j]))
  .find((j) => /Organization|LocalBusiness|Store|Restaurant|Bakery|Shop|Cafe|Food/i.test([].concat(j['@type']).join(' ')));
const md = [
  `# Capture: ${data.siteName || data.title}`, '', `- URL: ${finalUrl}`, `- Title: ${data.title}`, `- Description: ${data.description ?? '—'}`,
  biz ? `- schema.org ${[].concat(biz['@type']).join('/')}: ${JSON.stringify({ name: biz.name, telephone: biz.telephone, address: biz.address, openingHours: biz.openingHours || biz.openingHoursSpecification, priceRange: biz.priceRange }).slice(0, 800)}` : '- schema.org business data: none',
  '', '## Contacts', ...Object.entries(data.contacts).filter(([, v]) => v.length).map(([k, v]) => `- ${k}: ${v.join(' · ')}`),
  '', '## Colors (by visible share)', ...data.colors.map((c) => `- ${c.hex} ${(c.share * 100).toFixed(1)}%`), data.themeColor ? `- theme-color: ${data.themeColor}` : '',
  '', '## Fonts', `- in use: ${data.fonts.join(', ')}`, `- files: ${fontsSaved.join(', ') || 'none downloaded'}`,
  '', `## Prices (${data.prices.length})`, ...data.prices.slice(0, 25).map((p) => `- ${p.price} — ${p.context}`),
  '', `## Images (${saved.length})`, ...saved.map((s) => `- ${s.file}${s.logo ? ' **logo?**' : ''} ${s.w ? `${s.w}×${s.h}` : ''} ${s.alt}`),
  '', '## Screenshots', '- shots/desktop_top.png, shots/desktop_full.png, shots/mobile_top.png, shots/mobile_full.png',
  '', '## Page text (first 3000 chars; full text in capture.json)', '', data.text.slice(0, 3000),
].join('\n');
writeFileSync(join(OUT, 'capture.md'), md);
console.log(`captured ${finalUrl}: ${saved.length} images, ${fontsSaved.length} fonts, ${data.prices.length} prices, ${data.colors.length} colors → ${OUT}/capture.md`);
