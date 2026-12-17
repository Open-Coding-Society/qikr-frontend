// Event text on /calendar comes from any signed-in account, so it must never run as
// code. CalendarSafeHtml escapes plain text and cleans HTML with DOMPurify, and when DOMPurify
// didn't load it escapes instead of passing the HTML through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CalendarSafeHtml } from '../js/CalendarSafeHtml.js';

const ATTACK = '<img src=x onerror=alert(1)>';

// A stand-in for DOMPurify that records what it was asked to clean.
function recordingPurifier(answer) {
  const calls = [];
  return {
    calls,
    sanitize(html, options) {
      calls.push({ html, options });
      return answer;
    },
  };
}

test('escape turns the five HTML characters into entities', () => {
  assert.equal(
    CalendarSafeHtml.escape(`<a title="x" class='y'>Q&A</a>`),
    '&lt;a title=&quot;x&quot; class=&#039;y&#039;&gt;Q&amp;A&lt;/a&gt;'
  );
});

test('escape gives an empty string for a missing value', () => {
  assert.equal(CalendarSafeHtml.escape(null), '');
  assert.equal(CalendarSafeHtml.escape(undefined), '');
  assert.equal(CalendarSafeHtml.escape(3), '3');
});

test('clean hands the HTML to DOMPurify and returns what it gives back', () => {
  const purifier = recordingPurifier('<b>Quiz</b>');
  assert.equal(CalendarSafeHtml.clean(`<b>Quiz</b>${ATTACK}`, purifier), '<b>Quiz</b>');
  assert.equal(purifier.calls.length, 1);
  assert.equal(purifier.calls[0].html, `<b>Quiz</b>${ATTACK}`);
});

test('clean asks DOMPurify to keep link targets, so description links still open in a new tab', () => {
  const purifier = recordingPurifier('');
  CalendarSafeHtml.clean('<a href="https://example.com" target="_blank" rel="noopener">x</a>', purifier);
  assert.deepEqual(purifier.calls[0].options, { ADD_ATTR: ['target'] });
});

test('clean escapes the HTML when DOMPurify did not load, instead of passing it through', () => {
  assert.equal(CalendarSafeHtml.clean(ATTACK, null), '&lt;img src=x onerror=alert(1)&gt;');
});

test('clean gives an empty string for an event with no description', () => {
  const purifier = recordingPurifier('should not be used');
  assert.equal(CalendarSafeHtml.clean('', purifier), '');
  assert.equal(CalendarSafeHtml.clean(null, purifier), '');
  assert.equal(purifier.calls.length, 0);
});

// An element as the browser keeps it: textContent is innerHTML with its tags gone and its
// entities read, which is all the editor needs here.
const editor = (innerHTML) => ({
  innerHTML,
  textContent: innerHTML.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&'),
});

test('saving reads the cleaned description HTML back from the editor', () => {
  const purifier = recordingPurifier('<b>Quiz</b>');
  assert.equal(CalendarSafeHtml.editorHtml(editor(CalendarSafeHtml.clean('<b>Quiz</b>', purifier)), purifier), '<b>Quiz</b>');
});

test('without DOMPurify, saving gives back the description exactly as it was, not its escaped form', () => {
  // Edit showed the description as text, so the editor's text is the description's HTML.
  const shown = editor(CalendarSafeHtml.clean('<b>Quiz</b> &amp; notes', null));
  assert.equal(CalendarSafeHtml.editorHtml(shown, null), '<b>Quiz</b> &amp; notes');
});

/* ── The calendar page ─────────────────────────────────────────────────── */

// The calendar page (index.md) runs CalendarViews.js. Event titles reach the calendar only as FullCalendar's own
// text, and a description reaches the event window only through CalendarSafeHtml.clean.
const views = await readFile(new URL('../js/CalendarViews.js', import.meta.url), 'utf8');
const { describeEvent } = await import('../js/CalendarViews.js');

test('the page imports the helper it calls', () => {
  assert.match(views, /import \{ CalendarSafeHtml \} from '\.\/CalendarSafeHtml\.js';/);
});

test('an event description reaches the event window only through CalendarSafeHtml.clean', () => {
  assert.match(views, /return \{ html: CalendarSafeHtml\.clean\(slackToHtml\(body\)\), docUrl \};/);
  assert.deepEqual([...views.matchAll(/\.innerHTML = ([^;]+);/g)].map((m) => m[1]), ['html'], 'the cleaned description is the only HTML set');
  assert.doesNotMatch(views, /eventContent|insertAdjacentHTML|outerHTML/, 'titles stay FullCalendar text');
});

test('without DOMPurify a description is escaped, never passed through', () => {
  const shown = describeEvent('<img src=x onerror="alert(1)">', 'https://site.example');
  assert.doesNotMatch(shown.html, /<img/);
});
