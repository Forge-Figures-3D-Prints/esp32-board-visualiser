// Builds dist/: one HTML page per board, with its title, description, specs and
// board list already in the markup so search engines can read them without
// running the app, plus robots.txt and sitemap.xml. Run by Vercel on deploy.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, rmSync, mkdirSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { ABOUT } from '../src/about.js';
import { SITE, meta, headTags, boardList, specsHtml, items, docs, pathFor } from '../src/page.js';

const root = fileURLToPath(new URL('..', import.meta.url));

const fill = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`index.html no longer contains ${from}`);
  return html.replace(from, () => to);
};

// The styles and code load from /v/<release>/, where <release> changes with any of them,
// so a browser can't pair a stylesheet it kept with newer code, or the other way round.
// vercel.json and serve.js send /v/<anything>/ to the same files without it, so a page
// from an older release still finds them.
export function release() {
  const h = createHash('sha256');
  for (const f of ['style.css', ...['src', 'vendor'].flatMap(d => readdirSync(root + d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => `${e.parentPath}/${e.name}`.slice(root.length))).sort()]) h.update(f).update(readFileSync(root + f));
  return h.digest('hex').slice(0, 10);
}

export function render(id, v = release()) {
  const b = BOARDS[id], m = meta(id), a = ABOUT[id], d = docs(id), template = readFileSync(`${root}index.html`, 'utf8');
  const swaps = [
    ['src="/src/theme.js"', `src="/v/${v}/src/theme.js"`],
    ['href="/style.css"', `href="/v/${v}/style.css"`],
    ['src="/src/app.js"', `src="/v/${v}/src/app.js"`],
    [/<title>[^<]*<\/title>/, `<title>${m.title.replace(/&/g, '&amp;')}</title>`],
    [/<meta name="description" content="[^"]*">/, `<meta name="description" content="${m.description.replace(/&/g, '&amp;')}">\n${headTags(id)}`],
    ['<h1 id="title">ESP32 board visualiser</h1>', `<h1 id="title">${m.h1}</h1>`],
    ['<b id="current"></b>', `<b id="current">${b.name}</b>`],
    ['<div id="boards"></div>', `<div id="boards">${boardList(id)}</div>`],
    ['<span id="bestfor"></span>', `<span id="bestfor">${a.best}</span>`],
    ['<h2 id="abouttitle" tabindex="-1"></h2>', `<h2 id="abouttitle" tabindex="-1">About the ${b.name}</h2>`],
    ['<dl id="specs"></dl>', `<dl id="specs">${specsHtml(id)}</dl>`],
    ['<ul id="uses"></ul>', `<ul id="uses">${items(a.uses)}</ul>`],
    ['<ul id="pros"></ul>', `<ul id="pros">${items(a.pros)}</ul>`],
    ['<ul id="cons"></ul>', `<ul id="cons">${items(a.cons)}</ul>`],
    ['<span id="facts"></span>', `<span id="facts">${b.facts}</span>`],
    ['<a id="source">', `<a id="source" href="${b.source}">`],
    ['<a id="guide">', `<a id="guide" href="${d.guide}">`],
    ['<a id="bootdoc">', `<a id="bootdoc" href="${d.bootdoc}">`],
  ];
  return swaps.reduce((html, [from, to]) => {
    if (from instanceof RegExp && !from.test(html)) throw new Error(`index.html no longer matches ${from}`);
    return from instanceof RegExp ? html.replace(from, () => to) : fill(html, from, to);
  }, template);
}

export const robots = () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`;
export const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(BOARDS).sort((x, y) => (y === DEFAULT) - (x === DEFAULT)).map(id => `  <url><loc>${SITE}${pathFor(id)}</loc></url>`).join('\n')}
</urlset>
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = `${root}dist/`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  for (const p of ['style.css', 'assets', 'src', 'vendor', 'firmware']) cpSync(root + p, out + p, { recursive: true });
  const v = release();
  for (const id of Object.keys(BOARDS)) writeFileSync(out + (id === DEFAULT ? 'index' : id) + '.html', render(id, v));
  writeFileSync(`${out}robots.txt`, robots());
  writeFileSync(`${out}sitemap.xml`, sitemap());
  console.log(`Built ${Object.keys(BOARDS).length} pages into dist/`);
}
