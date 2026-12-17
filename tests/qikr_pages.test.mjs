// The Qikr pages rebuilt from qikr.ai, the Product page, the Workspace hub, the top nav and the sitemap.
// Run: node --test tests/qikr_pages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));
const permalink = (path) => /^permalink: (.+)$/m.exec(read(path))?.[1];

test('the top nav is Product, qikr.ai\'s own pages in its order, then the Workspace hub', () => {
  const config = read('_config.yml');
  const nav = /nav_pages:\n((?: {2}- .+\n)+)/.exec(config)[1].split('\n').filter(Boolean).map((l) => l.replace('  - ', ''));
  assert.deepEqual(nav, ['product', 'about', 'blogs', 'faq', 'contact', 'workspace'].map((n) => `navigation/qikr/${n}.html`));
  nav.forEach((path) => assert.ok(exists(path), `${path} exists`));
  assert.deepEqual(nav.map(permalink), ['/product', '/about', '/blogs/', '/faq', '/contact', '/workspace']);
});

test('the Workspace hub links every tool that left the top nav, each to its own page', () => {
  const yaml = read('_data/qikr.yml');
  const links = [...yaml.slice(yaml.indexOf('\nworkspace:')).matchAll(/- \{ title: ([^,]+), text: [^,]+, href: (\S+) \}/g)].map((m) => [m[1], m[2]]);
  const hrefs = Object.fromEntries(links);
  for (const [title, href] of [['Events', '/events/'], ['Calendar', '/calendar'], ['Messages', '/dm'], ['Topics', '/topics/']]) {
    assert.equal(hrefs[title], href, `${title} keeps its own URL`);
  }
  assert.equal(new Set(links.map(([, href]) => href)).size, links.length, 'one card per destination');
  assert.match(read('navigation/qikr/workspace.html'), /\{% include qikr\/workspace-grid\.html %\}/);
  assert.match(read('_includes/qikr/home.html'), /\{% include qikr\/workspace-grid\.html %\}/, 'the home page shows the same list');
});

test('every blog post has its page and its body, and the footer links go to these pages', () => {
  const yaml = read('_data/qikr_pages/blogs.yml');
  const slugs = [...yaml.matchAll(/^- slug: (\S+)$/gm)].map((m) => m[1]);
  assert.equal(slugs.length, 5);
  for (const slug of slugs) {
    assert.equal(permalink(`navigation/qikr/blogs/${slug}.html`), `/blogs/${slug}`);
    assert.ok(exists(`_includes/qikr/blogs/${slug}.html`), `${slug} body`);
  }
  const q = read('_data/qikr.yml');
  assert.match(q, /^ {2}about: \/about$/m);
  assert.match(q, /^ {2}blog: \/blogs\/$/m);
  assert.match(q, /^ {2}contact: \/contact$/m);
});

test('no em dashes in the rebuilt pages\' words', () => {
  for (const path of ['_data/qikr_pages/about.yml', '_data/qikr_pages/faq.yml', '_data/qikr_pages/blogs.yml', '_data/qikr_pages/contact.yml', '_data/qikr_pages/product.yml']) {
    assert.ok(!read(path).includes('—'), path);
  }
});

test('the sitemap lists pages and posts with full addresses, but not admin or sign-in pages', () => {
  const sitemap = read('sitemap.xml');
  assert.match(sitemap, /^permalink: \/sitemap\.xml$/m);
  assert.match(sitemap, /site\.pages \| concat: site\.posts/);
  assert.match(sitemap, /<loc>\{\{ site\.url \}\}\{\{ p\.url \| relative_url \| xml_escape \}\}<\/loc>/);
  for (const url of ['/404.html', '/admin', '/login', '/logout', '/signup']) assert.ok(sitemap.includes(url), `skips ${url}`);
  assert.match(read('_config.yml'), /^url: https:\/\/open-coding-society\.github\.io$/m);
});
