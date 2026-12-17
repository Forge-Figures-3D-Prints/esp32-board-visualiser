// Builds dist/: one HTML page per board, with its title, description, specs and
// board list already in the markup so search engines can read them without
// running the app, plus robots.txt and sitemap.xml. Run by Vercel on deploy.
import { readFileSync, writeFileSync, rmSync, mkdirSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { ABOUT } from '../src/about.js';
import { SITE, meta, headTags, boardList, specsHtml, items, howto, docs, pathFor } from '../src/page.js';

const root = fileURLToPath(new URL('..', import.meta.url));

const fill = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`index.html no longer contains ${from}`);
  return html.replace(from, () => to);
};

export function render(id) {
  const b = BOARDS[id], m = meta(id), a = ABOUT[id], d = docs(id), template = readFileSync(`${root}index.html`, 'utf8');
  const swaps = [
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
    ['<p class="small" id="howto"></p>', `<p class="small" id="howto">${howto(id)}</p>`],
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
  for (const id of Object.keys(BOARDS)) writeFileSync(out + (id === DEFAULT ? 'index' : id) + '.html', render(id));
  writeFileSync(`${out}robots.txt`, robots());
  writeFileSync(`${out}sitemap.xml`, sitemap());
  console.log(`Built ${Object.keys(BOARDS).length} pages into dist/`);
}
