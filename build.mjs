// Vice & Chisel static site builder. No dependencies.
//
//   node build.mjs           build into ./dist
//   node build.mjs --serve   build, serve on http://localhost:8080, rebuild on change
//
// Pages live in src/pages. Each page starts with a meta comment:
//   <!--meta {"title": "...", "description": "...", "image": "/assets/img/x.jpg"} -->
// and may pull in shared snippets with <!--#include name --> (src/partials/name.html).
// Any link whose href equals the page URL gets aria-current="page", and any element
// with data-section="/prefix/" gets data-current when the page sits under that prefix.

import { promises as fs, watch, existsSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const SITE_URL = (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const read = (p) => fs.readFile(p, 'utf8');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

async function include(html, depth = 0) {
  if (depth > 5) return html;
  const re = /<!--#include\s+([\w-]+)\s*-->/g;
  const names = [...html.matchAll(re)].map((m) => m[1]);
  for (const name of new Set(names)) {
    const part = await include(await read(path.join(SRC, 'partials', `${name}.html`)), depth + 1);
    html = html.split(`<!--#include ${name} -->`).join(part);
  }
  return html;
}

// ---------- site features (site.config.json, with env overrides) ----------
async function loadFeatures() {
  let cfg = {};
  try { cfg = JSON.parse(await read(path.join(ROOT, 'site.config.json'))); } catch (e) {
    if (e.code !== 'ENOENT') throw new Error(`site.config.json: ${e.message}`);
  }
  const wa = cfg.whatsapp || {};
  const bk = cfg.booking || {};
  const rv = cfg.googleReviews || {};
  const ct = cfg.contact || {};
  const so = cfg.social || {};
  const phone = String(ct.phone || '').trim();
  // UK numbers: 07xxx -> +447xxx for tel: links
  const phoneIntl = phone.replace(/[^\d+]/g, '').replace(/^0(?=\d{9,10}$)/, '+44');
  const email = String(ct.email || '').trim();
  const number = String(process.env.WHATSAPP_NUMBER || wa.number || '').replace(/[^\d]/g, '').replace(/^00/, '');
  const bookingUrl = String(process.env.BOOKING_URL || bk.url || '').trim();
  // Google reviews: "manual" = written into the pages from site.config.json; "live" = Netlify function.
  const manual = (rv.source || 'live') === 'manual';
  const items = manual ? (rv.reviews || []).filter((r) => r && r.author && r.text) : [];
  const ratingNum = typeof rv.rating === 'number' ? rv.rating : null;
  // Our own booking-request calendar (used when no provider link is set).
  const rq = bk.requests || {};
  const requestsOn = rq.enabled !== false && Array.isArray(rq.times) && rq.times.length > 0;
  const DAY = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const booker = {
    days: (rq.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).map((d) => DAY[String(d).slice(0, 3).toLowerCase()]).filter((d) => d !== undefined),
    times: (rq.times || []).filter((t) => /^\d{1,2}:\d{2}$/.test(t)),
    minNoticeDays: Number.isFinite(rq.minNoticeDays) ? rq.minNoticeDays : 2,
    weeksAhead: Number.isFinite(rq.weeksAhead) ? rq.weeksAhead : 8,
    closed: (rq.closedDates || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  };
  const reviewsOn = rv.enabled !== false && (!manual || items.length > 0);
  const flags = {
    whatsapp: number.length >= 8,
    // "booking" = a way to book exists: a provider link (Calendly, Cal.com, Google) or our own request calendar.
    bookingIframe: /^https:\/\//.test(bookingUrl),
    booking: /^https:\/\//.test(bookingUrl) || requestsOn,
    reviews: reviewsOn,
    reviewsLive: reviewsOn && !manual,
    reviewsScore: manual ? ratingNum !== null : true,
    reviewsProfile: manual && /^https:\/\//.test(rv.profileUrl || ''),
    reviewsWrite: manual && /^https:\/\//.test(rv.writeUrl || ''),
    phone: phoneIntl.length >= 10,
    email: /@/.test(email),
    instagram: /^https:\/\//.test(so.instagram || ''),
    // Home hero plays a video once assets/video/hero-kitchen.mp4 exists; until then the photo walk-in runs.
    heroVideo: existsSync(path.join(ROOT, 'assets/video/hero-kitchen.mp4')),
  };
  const vars = {
    whatsappUrl: flags.whatsapp ? `https://wa.me/${number}?text=${encodeURIComponent(wa.message || '')}` : '',
    bookingUrl,
    bookingEmbed: flags.bookingIframe ? bookingEmbed(bookingUrl) : '',
    bookerConfig: JSON.stringify(booker),
    bookerTimeOptions: booker.times.map((t) => `<option value="${t}">${t}</option>`).join(''),
    bookingNote: bk.durationNote || '',
    bookHref: flags.booking ? '/work-with-us/#book' : '/work-with-us/#enquire',
    reviewsHeading: rv.heading || 'What our clients say',
    reviewsMode: manual ? 'static' : 'live',
    reviewsRating: ratingNum !== null ? ratingNum.toFixed(1) : '',
    reviewsStarsPct: `${Math.max(0, Math.min(5, ratingNum ?? 0)) * 20}%`,
    reviewsCountLabel: typeof rv.count === 'number' ? `${rv.count} Google review${rv.count === 1 ? '' : 's'}` : 'Google reviews',
    reviewsProfileUrl: rv.profileUrl || '',
    reviewsWriteUrl: rv.writeUrl || '',
    reviewsItems: items.map(reviewItem).join(''),
    phone,
    phoneHref: `tel:${phoneIntl}`,
    email,
    emailHref: `mailto:${email}`,
    facebookUrl: so.facebook || 'https://www.facebook.com/viceandchisel',
    instagramUrl: so.instagram || '',
  };
  return { flags, vars };
}

// Turn a public booking link into an embeddable URL, styled to the site where the provider allows.
function bookingEmbed(raw) {
  const u = new URL(raw);
  if (/(^|\.)calendly\.com$/.test(u.hostname)) {
    u.searchParams.set('embed_type', 'Inline');
    u.searchParams.set('hide_gdpr_banner', '1');
    u.searchParams.set('background_color', 'f5f2ec');
    u.searchParams.set('text_color', '1c2024');
    u.searchParams.set('primary_color', '565d67');
  } else if (u.hostname === 'calendar.google.com' && u.pathname.includes('/appointments/')) {
    u.searchParams.set('gv', 'true');
  } else if (/(^|\.)cal\.com$/.test(u.hostname)) {
    u.searchParams.set('embed', 'true');
    u.searchParams.set('theme', 'light');
  }
  return u.toString();
}

function reviewItem(r) {
  const stars = typeof r.rating === 'number'
    ? `<span class="stars" role="img" aria-label="Rated ${r.rating} out of 5" style="--v: ${Math.max(0, Math.min(5, r.rating)) * 20}%"><span class="stars__fill"></span></span>`
    : '';
  const when = r.when ? `<small>${esc(r.when)}</small>` : '';
  return `
            <li class="rv">${stars}<blockquote class="rv__text">${esc(r.text)}</blockquote><button type="button" class="rv__more" hidden>Read more</button><footer class="rv__by"><span><span class="rv__name">${esc(r.author)}</span>${when}</span></footer></li>`;
}

const RAW_VARS = new Set(['reviewsItems', 'bookerTimeOptions']);

function applyFeatures(html, { flags, vars }) {
  // resolve innermost blocks first, so conditionals can nest
  const block = /<!--#if (!?)(\w+) -->((?:(?!<!--#if )[\s\S])*?)(?:<!--#else -->((?:(?!<!--#if )[\s\S])*?))?<!--#endif -->/g;
  for (let prev = ''; prev !== html;) {
    prev = html;
    html = html.replace(block, (_, not, key, yes, no = '') => {
      if (!(key in flags)) throw new Error(`Unknown feature flag "${key}"`);
      return (not ? !flags[key] : flags[key]) ? yes : no;
    });
  }
  if (html.includes('<!--#if ') || html.includes('<!--#endif')) throw new Error('Unbalanced <!--#if --> block');
  return html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? (RAW_VARS.has(k) ? vars[k] : esc(vars[k])) : m));
}

/* Section markers: a short window of measuring tape. Section n reads up to the n cm mark,
   and the centimetre that belongs to it, (n-1) to n, is underlined in oak. Section 1 shows the hook at zero. */
function tapeMarker(n) {
  const u = 5;                                   // SVG units per millimetre
  const from = (n - 1) * 10 - 3, to = n * 10 + 4; // millimetres shown
  const w = (to - from) * u, h = 20, x = (mm) => ((mm - from) * u).toFixed(1);
  let ticks = '', labels = '';
  for (let mm = Math.max(from, 0); mm <= to; mm++) {
    const len = mm % 10 === 0 ? 9.5 : mm % 5 === 0 ? 6.5 : 3.8;
    const accent = mm === n * 10 ? ' class="tape__accent"' : '';
    ticks += `<line${accent} x1="${x(mm)}" y1="1" x2="${x(mm)}" y2="${1 + len}"/>`;
    if (mm % 10 === 0 && mm > 0) labels += `<text${mm === n * 10 ? ' class="tape__accent"' : ''} x="${(+x(mm) + 2.2).toFixed(1)}" y="17.2">${mm / 10}</text>`;
  }
  const hook = n === 1 ? `<rect class="tape__hook" x="${(x(0) - 2.6).toFixed(1)}" y="-2" width="2.6" height="${h + 4}"/>` : '';
  const edgeFrom = n === 1 ? x(0) : 0;
  return `<span class="eyebrow__n eyebrow__tape" aria-hidden="true"><svg class="tape" viewBox="-3 -2 ${w + 3} ${h + 4}" width="${w + 3}" height="${h + 4}" focusable="false">`
    + `<g class="tape__scale">${hook}<line x1="${edgeFrom}" y1="1" x2="${w}" y2="1"/><line x1="${edgeFrom}" y1="19" x2="${w}" y2="19"/>`
    + `<line class="tape__span" x1="${x((n - 1) * 10)}" y1="19" x2="${x(n * 10)}" y2="19"/>${ticks}${labels}</g></svg></span>`;
}
const tapeMarkers = (html) => html.replace(/<span class="eyebrow__n">0?(\d+)<\/span>/g, (_, d) => tapeMarker(Number(d)));

function markCurrent(html, url) {
  html = html.split(`href="${url}"`).join(`href="${url}" aria-current="page"`);
  return html.replace(/data-section="([^"]+)"/g, (m, prefix) => (url.startsWith(prefix) ? `${m} data-current` : m));
}

export async function build() {
  const t0 = Date.now();
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });
  await fs.cp(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true, filter: (s) => !s.endsWith('.md') && !s.endsWith('.DS_Store') });

  const features = await loadFeatures();
  const layout = await read(path.join(SRC, 'layout.html'));
  const pages = await walk(path.join(SRC, 'pages'));
  const urls = [];

  for (const file of pages) {
    const rel = path.relative(path.join(SRC, 'pages'), file).split(path.sep).join('/');
    let src = await read(file);
    const m = src.match(/^\s*<!--meta\s+([\s\S]*?)-->/);
    if (!m) throw new Error(`${rel}: missing <!--meta {...} --> header`);
    const meta = JSON.parse(m[1]);
    src = src.slice(m[0].length);

    const url = rel === '404.html' ? '/404.html' : '/' + rel.replace(/index\.html$/, '');
    const outFile = path.join(DIST, rel);
    const canonical = SITE_URL ? `<link rel="canonical" href="${SITE_URL}${url}">` : '';
    const image = meta.image || '/assets/img/vc-kitchen-navy-skylight.jpg';

    const vars = {
      title: esc(meta.title),
      description: esc(meta.description),
      image: esc((SITE_URL || '') + image),
      canonical,
      bodyClass: esc(meta.bodyClass || ''),
      robots: meta.noindex ? '<meta name="robots" content="noindex">' : '',
    };
    let html = layout.replace('{{content}}', () => src).replace(/\{\{(title|description|image|canonical|bodyClass|robots)\}\}/g, (_, k) => vars[k]);
    html = tapeMarkers(applyFeatures(await include(html), features));
    html = markCurrent(html, url).replaceAll('{{year}}', String(new Date().getFullYear()));

    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await fs.writeFile(outFile, html);
    if (!meta.noindex) urls.push(url);
  }

  let robots = 'User-agent: *\nAllow: /\n';
  if (SITE_URL) {
    const today = new Date().toISOString().slice(0, 10);
    const xml = urls.sort().map((u) => `  <url><loc>${SITE_URL}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n');
    await fs.writeFile(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml}\n</urlset>\n`);
    robots += `Sitemap: ${SITE_URL}/sitemap.xml\n`;
  }
  await fs.writeFile(path.join(DIST, 'robots.txt'), robots);
  const on = Object.entries(features.flags).map(([k, v]) => `${k} ${v ? 'on' : 'off'}`).join(', ');
  console.log(`Built ${pages.length} pages into dist/ in ${Date.now() - t0}ms (${on})${SITE_URL ? ` (site URL ${SITE_URL})` : ''}`);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain', '.webp': 'image/webp', '.ico': 'image/x-icon' };

function serve(port = Number(process.env.PORT) || 8080) {
  http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/api/reviews') {
      // run the Netlify function locally (needs GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID in the environment)
      try {
        const fn = (await import(`./netlify/functions/reviews.mjs?t=${Date.now()}`)).default;
        const r = await fn(new Request(`http://localhost${req.url}`));
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(Buffer.from(await r.arrayBuffer()));
      } catch (e) { res.writeHead(500).end(String(e.message)); }
      return;
    }
    if (p.endsWith('/')) p += 'index.html';
    let file = path.join(DIST, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
    try {
      const stat = await fs.stat(file);
      if (stat.isDirectory()) {
        res.writeHead(301, { Location: p + '/' }).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(await fs.readFile(file));
    } catch {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      res.end(await fs.readFile(path.join(DIST, '404.html')).catch(() => 'Not found'));
    }
  }).listen(port, () => console.log(`Preview: http://localhost:${port}`));
}

await build();
if (process.argv.includes('--serve')) {
  serve();
  let timer;
  const rebuild = () => { clearTimeout(timer); timer = setTimeout(() => build().catch((e) => console.error(e.message)), 120); };
  watch(SRC, { recursive: true }, rebuild);
  watch(path.join(ROOT, 'assets'), { recursive: true }, rebuild);
  watch(path.join(ROOT, 'site.config.json'), rebuild);
}
