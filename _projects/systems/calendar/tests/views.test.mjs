// The calendar page's two views and its filter (CalendarViews.js): what the main and personal calendars show,
// that the filter keeps the same options, and that the page holds only the two view buttons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mainEvents, personalEvents, sharedEvents, filterEvents, activeFilterCount, emptyFilters, holidaysFromWeeks, unavailableOptions, SOURCES } from '../js/CalendarViews.js';

const page = await readFile(new URL('../index.md', import.meta.url), 'utf8');

const publicList = [
  { id: 1, date: '2026-12-18', title: '[P1] Demo day', description: 'Bring a laptop', type: 'event', period: 'CSP', break: false, name: null },
  { id: 2, date: '2026-12-21', title: 'Winter Break', description: 'School is out', type: 'break', period: null, break: true, name: 'Winter Break' },
];

test('the main calendar shows the main events, breaks and school holidays', () => {
  const events = mainEvents(publicList, [{ title: 'Labor Day', start: '2026-09-07', notes: '' }, { title: 'Clash', start: '2026-12-21' }]);
  assert.deepEqual(events.map((e) => [e.id, e.title, e.start, e.extendedProps.source]), [
    ['main-1', 'Demo day', '2026-12-18', 'events'],
    ['break-2', 'Break: Winter Break', '2026-12-21', 'breaks'],
    ['holiday-2026-09-07', 'Labor Day', '2026-09-07', 'breaks'],
  ], 'a holiday on a day that already has a break is not doubled');
  assert.deepEqual(events[0].classNames, ['priority-p1']);
});

test('the personal calendar is only the account\'s own items and the issues it owns', () => {
  const items = [
    { id: 7, date: '2026-12-19', title: 'CS Pathway: level 2', type: 'event', groupName: 'CS Pathway', period: '', individual: 'hop' },
    { id: 8, date: '2026-12-20', title: 'Office hours', type: 'appointment', groupName: 'Team A', period: 'CSP', individual: 'hop' },
  ];
  const issues = [
    { id: 3, title: 'Fix login', dueDate: '2026-12-22', author: 'hop' },
    { id: 4, title: 'Someone else', dueDate: '2026-12-22', author: 'niko' },
    { id: 5, title: 'No date', author: 'hop' },
  ];
  const events = personalEvents(items, issues, 'Hop');
  assert.deepEqual(events.map((e) => [e.id, e.extendedProps.source, e.extendedProps.type]), [
    ['own-7', 'cs-pathway', 'event'], ['own-8', 'events', 'appointment'], ['issue-3', 'issues', 'issue'],
  ]);
  assert.deepEqual(personalEvents(items, issues, ''), personalEvents(items, [], ''), 'no uid: no issues');
});

test('signed in, the main calendar also has the older shared entries, but never main, owned or break ones', () => {
  const events = sharedEvents([
    { id: 9, date: '2026-12-18', title: 'Team A: finish rubric', individual: '', groupName: 'Team A', main: false },
    { id: 1, date: '2026-12-18', title: 'Demo day', individual: '', main: true },
    { id: 2, date: '2026-12-18', title: 'Hop study', individual: 'hop', main: false },
    { id: 5, date: '2026-12-21', title: 'Winter Break', break: true, main: false },
  ]);
  assert.deepEqual(events.map((e) => e.id), ['shared-9']);
});

test('options that cannot match in a view are disabled', () => {
  assert.deepEqual(unavailableOptions('main', false), { source: ['cs-pathway', 'issues'], type: ['issue', 'appointment'], group: ['cs pathway'] });
  assert.deepEqual(unavailableOptions('main', true), { source: ['cs-pathway', 'issues'], type: ['issue'], group: [] });
  assert.deepEqual(unavailableOptions('personal', true), { source: [], type: [], group: [] });
});

test('a group also matches events of its course', () => {
  const events = mainEvents([{ id: 1, date: '2026-12-18', title: 'CSP sprint review', period: 'CSP' }, { id: 2, date: '2026-12-18', title: 'CSA quiz', period: 'CSA' }]);
  assert.deepEqual(filterEvents(events, { group: 'hunger games', groupCourse: 'CSP' }).map((e) => e.id), ['main-1']);
  assert.deepEqual(filterEvents(events, { group: 'hunger games' }).map((e) => e.id), []);
});

test('each filter option narrows the calendar', () => {
  const events = [
    ...mainEvents(publicList),
    ...personalEvents([{ id: 7, date: '2026-12-19', title: 'CS Pathway: level 2', groupName: 'CS Pathway', individual: 'hop' },
      { id: 8, date: '2026-12-20', title: 'Office hours', type: 'appointment', groupName: 'Team A', period: 'CSP' }],
    [{ id: 3, title: 'Fix login', dueDate: '2026-12-22', author: 'hop' }], 'hop'),
  ];
  const ids = (filters) => filterEvents(events, filters).map((e) => e.id);
  assert.equal(ids(emptyFilters()).length, 5);
  assert.deepEqual(ids({ source: 'events' }), ['main-1', 'own-8']);
  assert.deepEqual(ids({ source: 'cs-pathway' }), ['own-7']);
  assert.deepEqual(ids({ source: 'issues' }), ['issue-3']);
  assert.deepEqual(ids({ source: 'breaks' }), ['break-2']);
  assert.deepEqual(ids({ type: 'appointment' }), ['own-8']);
  assert.deepEqual(ids({ type: 'issue' }), ['issue-3']);
  assert.deepEqual(ids({ type: 'break' }), ['break-2']);
  assert.deepEqual(ids({ type: 'event' }), ['main-1', 'own-7']);
  assert.deepEqual(ids({ group: 'cs pathway' }), ['own-7']);
  assert.deepEqual(ids({ group: 'team a' }), ['own-8']);
  assert.deepEqual(ids({ start: '2026-12-20' }), ['break-2', 'own-8', 'issue-3']);
  assert.deepEqual(ids({ end: '2026-12-19' }), ['main-1', 'own-7']);
  assert.deepEqual(ids({ query: 'LAPTOP' }), ['main-1'], 'search covers the description, any case');
});

test('the count on the Filter button counts each filter that is on', () => {
  assert.equal(activeFilterCount(emptyFilters()), 0);
  assert.equal(activeFilterCount({ query: '  ' }), 0);
  assert.equal(activeFilterCount({ query: 'quiz', source: 'events', type: 'event', group: 'csp', start: '2026-01-01', end: '2026-02-01' }), 6);
});

test('school holiday weeks become school days', () => {
  const days = holidaysFromWeeks({
    4: { monday: '2026-09-07', friday: '2026-09-12', holidays: ['Labor Day'] },
    16: { monday: '2026-11-23', friday: '2026-11-27', holidays: ['Thanksgiving Break'], skip_week: true },
    5: { monday: '2026-09-14', friday: '2026-09-18' },
  });
  assert.deepEqual(days.map((d) => d.start), ['2026-09-07', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27']);
});

test('the page has only the two view buttons, Personal starts hidden, and the filter keeps its options', () => {
  const buttons = [...page.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)].map((m) => m[1].trim());
  assert.deepEqual(buttons, ['Main calendar', 'Personal calendar', 'Clear filters', 'Done', 'Close']);
  assert.match(page, /data-calendar-view="personal" aria-pressed="false" hidden>/);
  assert.match(page, /<details class="ocs__popover calendar-filter"/);
  const sources = [...page.matchAll(/name="source">([\s\S]*?)<\/select>/g)][0][1];
  assert.deepEqual([...sources.matchAll(/value="([^"]*)"/g)].map((m) => m[1]), SOURCES);
  for (const name of ['query', 'type', 'group', 'start', 'end']) assert.match(page, new RegExp(`name="${name}"`));
  assert.doesNotMatch(page, /api\/calendar\/(add_event|edit|delete|breaks)/, 'the page changes nothing');
});
