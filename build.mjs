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

import { promises as fs, watch } from 'node:fs';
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

function markCurrent(html, url) {
  html = html.split(`href="${url}"`).join(`href="${url}" aria-current="page"`);
  return html.replace(/data-section="([^"]+)"/g, (m, prefix) => (url.startsWith(prefix) ? `${m} data-current` : m));
}

export async function build() {
  const t0 = Date.now();
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });
  await fs.cp(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true, filter: (s) => !s.endsWith('.md') && !s.endsWith('.DS_Store') });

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
    const image = meta.image || '/assets/img/hero-kitchen.jpg';

    const vars = {
      title: esc(meta.title),
      description: esc(meta.description),
      image: esc((SITE_URL || '') + image),
      canonical,
      bodyClass: esc(meta.bodyClass || ''),
      robots: meta.noindex ? '<meta name="robots" content="noindex">' : '',
    };
    let html = layout.replace('{{content}}', () => src).replace(/\{\{(title|description|image|canonical|bodyClass|robots)\}\}/g, (_, k) => vars[k]);
    html = await include(html);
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
  console.log(`Built ${pages.length} pages into dist/ in ${Date.now() - t0}ms${SITE_URL ? ` (site URL ${SITE_URL})` : ''}`);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain', '.webp': 'image/webp', '.ico': 'image/x-icon' };

function serve(port = Number(process.env.PORT) || 8080) {
  http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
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
}
