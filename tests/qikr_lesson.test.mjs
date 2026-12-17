// "See our lessons in action" on the home page: the clip, its still frame and VR note, and the pause button.
// Run: node --test tests/qikr_lesson.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { startsStill, clipState } from '../assets/js/qikr/lesson-clip.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const lessons = (() => {
  const yaml = read('_data/qikr.yml');
  const block = yaml.slice(yaml.indexOf('\nlessons:'), yaml.indexOf('\npartners:'));
  const get = (key) => new RegExp(`^ {2}${key}: "?(.+?)"?$`, 'm').exec(block)?.[1];
  return { clip: get('clip'), still: get('still'), badge: get('badge'), note: get('note'), alt: get('alt') };
})();

test('the clip and its still frame are real files, and the words say it runs in VR', () => {
  for (const path of [lessons.clip, lessons.still]) {
    assert.match(path, /^\/images\/qikr\/lessons\/.+\.webp$/);
    assert.ok(existsSync(new URL(`..${path}`, import.meta.url)), `${path} exists`);
  }
  assert.match(lessons.badge, /\bVR\b/);
  assert.match(lessons.note, /\bVR\b/);
  assert.ok(lessons.alt.length > 40, 'the clip has a real description');
});

test('the home page has one lessons section, still for reduced motion even without JavaScript', () => {
  const home = read('_includes/qikr/home.html') + read('_includes/qikr/lesson-clip.html');
  assert.equal(home.match(/data-qikr-section="lessons"/g)?.length, 1);
  assert.match(home, /\{% include qikr\/lesson-clip\.html %\}/);
  assert.match(home, /BodyParts3D|c\.text/, 'the clip carries its anatomy credit');
  assert.match(home, /<source media="\(prefers-reduced-motion: reduce\)" srcset="\{\{ q\.lessons\.still/);
  assert.match(home, /data-lesson-toggle[^>]*hidden>/, 'the button waits for the script');
  for (const key of ['title', 'subtitle', 'badge', 'note']) assert.match(home, new RegExp(`data-qikr-content="lessons\\.${key}"`));
});

test('the button shows the still frame to pause and the clip to play', () => {
  const words = { clip: 'c.webp', still: 's.webp', pause: 'Pause', play: 'Play' };
  assert.deepEqual(clipState(true, words), { src: 'c.webp', label: 'Pause' });
  assert.deepEqual(clipState(false, words), { src: 's.webp', label: 'Play' });
});

test('reduced motion starts on the still frame', () => {
  assert.equal(startsStill({ matchMedia: (q) => ({ matches: q.includes('reduce') }) }), true);
  assert.equal(startsStill({ matchMedia: () => ({ matches: false }) }), false);
  assert.equal(startsStill({}), false);
});
