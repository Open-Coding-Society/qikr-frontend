// "Who's visiting?" on the home page: the stored choice, the section order, when to ask, and that the
// visitor lists in _data/qikr.yml only name sections and role cards the home page really has.
// Run: node --test tests/qikr_visitor.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visitorStorage, sectionOrder, findAudience, shouldAsk, ROBOT, STORAGE_KEY, SKIPPED } from '../assets/js/qikr/visitor.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function fakeStorage({ blocked = false, readOnly = false } = {}) {
  const items = new Map();
  return {
    items,
    getItem(key) { if (blocked) throw new Error('blocked'); return items.has(key) ? items.get(key) : null; },
    setItem(key, value) { if (blocked || readOnly) throw new Error('blocked'); items.set(key, String(value)); },
    removeItem(key) { if (blocked) throw new Error('blocked'); items.delete(key); },
  };
}

// The visitor block of _data/qikr.yml, read with patterns since the repo has no YAML parser for node.
function visitorData() {
  const yaml = read('_data/qikr.yml');
  const block = yaml.slice(yaml.indexOf('\nvisitor:'));
  return [...block.matchAll(/- id: (\S+)\n((?: {6}.*\n?)*)/g)].map(([, id, body]) => ({
    id,
    label: /label: (.+)/.exec(body)?.[1],
    highlight: /highlight: (\S+)/.exec(body)?.[1] || null,
    order: (/order: \[(.*)\]/.exec(body)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean),
  }));
}

test('storage saves and reads only the choice, under one key', () => {
  const store = fakeStorage();
  const storage = visitorStorage({ localStorage: store });
  assert.equal(storage.works, true);
  assert.equal(storage.read(), null);
  assert.equal(storage.save('teacher'), true);
  assert.equal(storage.read(), 'teacher');
  assert.deepEqual([...store.items.keys()], [STORAGE_KEY], 'the probe is removed; nothing else is kept');
});

test('blocked or read-only storage is reported, and nothing throws', () => {
  for (const store of [fakeStorage({ blocked: true }), fakeStorage({ readOnly: true })]) {
    const storage = visitorStorage({ localStorage: store });
    assert.equal(storage.works, false);
    assert.equal(storage.read(), null);
    assert.equal(storage.save('teacher'), false);
  }
  const missing = visitorStorage({ get localStorage() { throw new Error('SecurityError'); } });
  assert.equal(missing.works, false);
});

test('the visitor order comes first and the rest keep their usual order', () => {
  const usual = ['roles', 'partners', 'testimonials', 'privacy', 'contact'];
  assert.deepEqual(sectionOrder(usual, ['privacy', 'roles']), ['privacy', 'roles', 'partners', 'testimonials', 'contact']);
  assert.deepEqual(sectionOrder(usual, null), usual);
  assert.deepEqual(sectionOrder(usual, ['nope', 'privacy', 'privacy']), ['privacy', 'roles', 'partners', 'testimonials', 'contact'], 'unknown and repeated keys are ignored');
});

test('the dialog opens only on a first visit that can be remembered, without a #link', () => {
  assert.equal(shouldAsk({ stored: null, storageWorks: true, hash: '' }), true);
  assert.equal(shouldAsk({ stored: 'teacher', storageWorks: true, hash: '' }), false, 'return visit');
  assert.equal(shouldAsk({ stored: SKIPPED, storageWorks: true, hash: '' }), false, 'skipped before');
  assert.equal(shouldAsk({ stored: null, storageWorks: false, hash: '' }), false, 'storage blocked: never nag');
  assert.equal(shouldAsk({ stored: null, storageWorks: true, hash: '#qikr-privacy-title' }), false, 'deep link');
  assert.equal(shouldAsk({ stored: null, storageWorks: true, hash: '', robot: true }), false, 'crawler');
});

test('crawlers are recognised and people are not', () => {
  for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (compatible; bingbot/2.0)',
    'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)', 'facebookexternalhit/1.1', 'Mozilla/5.0 Chrome-Lighthouse']) {
    assert.ok(ROBOT.test(ua), ua);
  }
  for (const ua of ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36']) {
    assert.ok(!ROBOT.test(ua), ua);
  }
});

test('findAudience finds a choice by id and nothing else', () => {
  const config = { audiences: [{ id: 'teacher' }, { id: 'looking' }] };
  assert.equal(findAudience(config, 'teacher').id, 'teacher');
  assert.equal(findAudience(config, 'skip'), null);
  assert.equal(findAudience({}, 'teacher'), null);
});

test('5 to 7 visitors plus "Just looking", each naming only real sections and role cards', () => {
  const audiences = visitorData();
  const looking = audiences.filter((a) => a.label === 'Just looking');
  assert.equal(looking.length, 1);
  assert.equal(looking[0].order.length, 0, '"Just looking" keeps the usual page');
  const tuned = audiences.filter((a) => a.label !== 'Just looking');
  assert.ok(tuned.length >= 5 && tuned.length <= 7, `${tuned.length} visitors`);
  assert.equal(new Set(audiences.map((a) => a.id)).size, audiences.length, 'ids are unique');

  const home = read('_includes/qikr/home.html');
  const sections = [...home.matchAll(/data-qikr-section="([a-z_]+)"/g)].map((m) => m[1]);
  const roles = [...read('_data/qikr.yml').matchAll(/^ {4}- key: (\S+)$/gm)].map((m) => m[1]);
  assert.ok(home.includes('data-qikr-role="{{ role.key | escape }}"'));
  for (const a of tuned) {
    assert.deepEqual([...a.order].sort(), [...sections].sort(), `${a.id} orders every section once`);
    assert.ok(roles.includes(a.highlight), `${a.id} highlights a real role card`);
  }
});

test('the dialog stays out of the page without JavaScript', () => {
  const include = read('_includes/qikr/visitor.html');
  assert.match(include, /<div class="qikr-visitor__bar" id="qikr-visitor-bar" hidden>/);
  assert.match(read('assets/css/qikr-home.scss'), /\.qikr-visitor__bar \{[\s\S]*?&\[hidden\] \{\s*display: none;/, 'its display: flex must not beat [hidden]');
  assert.match(include, /<template id="qikr-visitor-template">\s*<dialog/);
  assert.match(include, /role="combobox"[^>]*aria-controls="qikr-visitor-list"/);
  assert.match(include, /role="listbox"/);
});
