// What a board's page says and where it lives. Shared by the browser (src/app.js)
// and the build (scripts/build.js), so the HTML search engines read matches what
// the page shows once it runs.
import { BOARDS, DEFAULT } from './boards.js';
import { ABOUT, specsFor } from './about.js';
import { CHIPS } from './chips.js';

export const SITE = 'https://esp32visualiser.forgeandfigures.co.za';
const BRAND = ' | Forge & Firmware';

// The default board lives at the root, every other board at /<id>.
export const pathFor = id => id === DEFAULT ? '/' : `/${id}`;
export const idFromPath = path => {
  const id = path.replace(/^\/|\.html$|\/$/g, '');
  return id === '' || id === 'index' ? DEFAULT : Object.hasOwn(BOARDS, id) ? id : null;
};

export function meta(id) {
  const b = BOARDS[id], root = id === DEFAULT;
  const base = root ? 'ESP32 pinout visualiser and GPIO simulator' : `${b.name} pinout and GPIO simulator`;
  return {
    title: (base + BRAND).length <= 62 ? base + BRAND : base,
    description: root
      ? `Free interactive pinouts for ${Object.keys(BOARDS).length} ESP32, S2, S3, C3 and C6 boards. Pick a pin to see what it does, simulate it and copy the Arduino sketch.`
      : `Interactive ${b.name} pinout (${b.hint}). See what each pin does, simulate it and copy the Arduino sketch. Free, no board needed.`,
    h1: `${b.name} pinout visualiser`,
    url: SITE + pathFor(id),
  };
}

export const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const items = list => list.map(t => `<li>${t}</li>`).join('');
export const specsHtml = id => Object.entries({ Chip: BOARDS[id].chip, ...specsFor(BOARDS[id]) }).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
export const boardLink = id => `<a href="${pathFor(id)}"><b>${BOARDS[id].name}</b><span>${BOARDS[id].hint}</span></a>`;
export const boardList = current => Object.keys(CHIPS).map(c => `<h3>${c}</h3><ul>${Object.values(BOARDS).filter(x => x.chip === c)
  .map(x => `<li>${boardLink(x.id).replace('<a ', x.id === current ? '<a aria-current="page" ' : '<a ')}</li>`).join('')}</ul>`).join('');
export const howto = id => `In the Arduino IDE, choose “${BOARDS[id].arduino}” and use Arduino-ESP32 core 3.1 or later. ${BOARDS[id].serial ?? ''}`.trim();
export function docs(id) {
  const chip = BOARDS[id].chip.toLowerCase().replace('-', '');
  return {
    guide: `https://docs.espressif.com/projects/esp-idf/en/stable/${chip}/api-reference/peripherals/gpio.html`,
    bootdoc: `https://docs.espressif.com/projects/esptool/en/latest/${chip}/advanced-topics/boot-mode-selection.html`,
  };
}

// <head> tags beyond the title and description: canonical, social cards and structured data.
export function headTags(id) {
  const m = meta(id), b = BOARDS[id], image = `${SITE}/assets/og-card.png`;
  const app = {
    '@type': 'WebApplication',
    name: id === DEFAULT ? 'ESP32 board visualiser' : `${b.name} visualiser`,
    url: m.url,
    description: m.description,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript. Board detection needs Chrome or Edge on a computer.',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'ZAR' },
    image,
    publisher: { '@type': 'Organization', name: 'Forge & Figures', url: 'https://forgeandfigures.co.za', logo: `${SITE}/assets/logo.webp` },
  };
  const graph = [app];
  if (id !== DEFAULT) graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'ESP32 board visualiser', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: b.name, item: m.url },
    ],
  });
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return [
    `<link rel="canonical" href="${m.url}">`,
    '<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">',
    '<meta name="theme-color" content="#0b0b0b" media="(prefers-color-scheme: dark)">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Forge &amp; Firmware">',
    `<meta property="og:title" content="${esc(m.title)}">`,
    `<meta property="og:description" content="${esc(m.description)}">`,
    `<meta property="og:url" content="${m.url}">`,
    `<meta property="og:image" content="${image}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="ESP32 board visualiser by Forge &amp; Firmware">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(m.title)}">`,
    `<meta name="twitter:description" content="${esc(m.description)}">`,
    `<meta name="twitter:image" content="${image}">`,
    `<script type="application/ld+json">${json}</script>`,
  ].join('\n');
}
