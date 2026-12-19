import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BOARDS, DEFAULT } from '../src/boards.js';
import { meta, pathFor, idFromPath, SITE } from '../src/page.js';
import { render, sitemap, release } from '../scripts/build.js';

const ids = Object.keys(BOARDS);

test('titles and descriptions fit in search results and are unique', () => {
  for (const id of ids) {
    const m = meta(id);
    assert.ok(m.title.length <= 62, `${id} title is ${m.title.length} characters`);
    assert.ok(m.description.length <= 158, `${id} description is ${m.description.length} characters`);
  }
  assert.equal(new Set(ids.map(id => meta(id).title)).size, ids.length);
  assert.equal(new Set(ids.map(id => meta(id).description)).size, ids.length);
});

test('every board has a path that leads back to it', () => {
  assert.equal(pathFor(DEFAULT), '/');
  for (const id of ids) assert.equal(idFromPath(pathFor(id)), id);
  assert.equal(idFromPath('/xiao-esp32c3.html'), 'xiao-esp32c3');
  assert.equal(idFromPath('/index.html'), DEFAULT);
  assert.equal(idFromPath('/nope'), null);
});

test('each page carries its own canonical, social tags, structured data and content', () => {
  for (const id of ids) {
    const html = render(id), m = meta(id);
    assert.ok(html.includes(`<link rel="canonical" href="${m.url}">`), id);
    assert.ok(html.includes(`<h1 id="title">${m.h1}</h1>`), id);
    assert.ok(html.includes('og:image'), id);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(ld['@graph'][0].url, m.url);
    assert.match(html, /<dl id="specs"><div>/);
    assert.ok(html.includes(`aria-current="page" href="${pathFor(id)}"`), id);
    assert.equal(html.match(/<a [^>]*href="\/[^"]*"><b>/g).length, ids.length);
  }
});

test('the sitemap lists every board once', () => {
  const locs = [...sitemap().matchAll(/<loc>(.*?)<\/loc>/g)].map(x => x[1]);
  assert.deepEqual(locs.sort(), ids.map(id => SITE + pathFor(id)).sort());
});

test('every script the page loads parses', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(dir)) execFileSync(process.execPath, ['--check', fileURLToPath(new URL(f, dir))], { stdio: 'pipe' });
});

test('every page loads its styles and code from one release', () => {
  for (const id of Object.keys(BOARDS)) {
    const found = [...render(id).matchAll(/(?:src|href)="(\/[^"]*\.(?:js|css))"/g)].map(m => m[1]);
    assert.deepEqual(found, ['src/theme.js', 'style.css', 'src/app.js'].map(f => `/v/${release()}/${f}`), id);
  }
});
