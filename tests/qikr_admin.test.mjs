// The admin page's requests (assets/js/qikr/admin/admin-api.js) and the home page's site text
// (assets/js/qikr/site-content.js), with fake backends that record what was asked.
// Run: node --test tests/qikr_admin.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../assets/js/qikr/admin/admin-api.js';
import { applySiteContent, loadSiteContent, showSiteContent } from '../assets/js/qikr/site-content.js';
import { BackendError } from '../assets/js/login/backend.js';
import { readFileSync } from 'node:fs';

// A backend that answers from a list of [method path, answer] and records every request.
function fakeBackend(answers = {}) {
  const calls = [];
  return {
    calls,
    async request(path, { method = 'GET', body } = {}) {
      calls.push({ method, path, body });
      const answer = answers[`${method} ${path}`];
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer(body) : answer ?? null;
    },
  };
}

const eventForm = { title: ' Spring Workshop ', slug: 'spring-workshop', date: '2027-03-15', start_time: '10:00', end_time: '12:00', location: ' Library ', description: ' Bring a laptop. ' };
const calendarForm = { title: ' Exam ', date: '2027-01-10', period: 'Personal', description: ' Unit 3 ' };
const userForm = { name: ' Ada Lovelace ', uid: 'ada', email: 'ada@example.com', password: 'Aa1!aaaaaa', role: 'Teacher' };

/* ---------- problemOf ---------- */

test('problemOf shows what the server said, or a plain sentence for the status', () => {
  assert.equal(api.problemOf(new BackendError({ status: 409, method: 'DELETE', path: '/api/user', body: { message: 'At least one active Admin account must remain' } })), 'At least one active Admin account must remain');
  assert.equal(api.problemOf(new BackendError({ status: 400, method: 'POST', path: '/x', body: { error: 'uid taken' } })), 'uid taken');
  assert.match(api.problemOf(new BackendError({ status: 401, method: 'GET', path: '/api/id' })), /Sign in again/);
  assert.match(api.problemOf(new BackendError({ status: 403, method: 'GET', path: '/x' })), /not allowed/);
  assert.match(api.problemOf(new BackendError({ status: 0, method: 'GET', path: '/x' })), /could not be reached/);
});

test('whoAmI reads Flask /api/id and only is_admin === true counts as an Admin', async () => {
  const flask = fakeBackend({ 'GET /api/id': { uid: 'toby', name: 'Toby', role: 'Admin', is_admin: true } });
  assert.deepEqual(await api.whoAmI({ flask }), { uid: 'toby', name: 'Toby', role: 'Admin', isAdmin: true });
  const teacher = fakeBackend({ 'GET /api/id': { uid: 'niko', role: 'Teacher', is_admin: 'yes' } });
  assert.equal((await api.whoAmI({ flask: teacher })).isAdmin, false);
});

/* ---------- Site text ---------- */

test('contentChanges sends only the keys whose text differs from what is saved, trimmed', () => {
  const saved = { 'hero.lead': 'Old lead', 'hero.kicker': 'Kicker' };
  const edited = { 'hero.lead': ' New lead ', 'hero.kicker': 'Kicker', 'how.title': '', 'contact.title': ' Talk to us ' };
  assert.deepEqual(api.contentChanges(saved, edited), { 'hero.lead': 'New lead', 'contact.title': 'Talk to us' });
  assert.deepEqual(api.contentChanges({ 'hero.lead': 'Old' }, { 'hero.lead': '' }), { 'hero.lead': '' }, 'clearing a saved key sends an empty text');
});

test('saveContent PUTs {content} to Flask', async () => {
  const flask = fakeBackend({ 'PUT /api/site-content': (body) => ({ content: body.content, fields: {} }) });
  const answer = await api.saveContent({ flask }, { 'hero.lead': 'New' });
  assert.deepEqual(flask.calls, [{ method: 'PUT', path: '/api/site-content', body: { content: { 'hero.lead': 'New' } } }]);
  assert.deepEqual(answer.content, { 'hero.lead': 'New' });
});

test('applySiteContent puts saved text in with textContent and leaves the rest', () => {
  const elements = [
    { dataset: { qikrContent: 'hero.lead' }, textContent: 'Page lead' },
    { dataset: { qikrContent: 'hero.kicker' }, textContent: 'Page kicker' },
    { dataset: { qikrContent: 'how.title' }, textContent: 'Page how' },
  ];
  const root = { querySelectorAll: () => elements };
  const changed = applySiteContent(root, { 'hero.lead': '<img src=x onerror=alert(1)>', 'how.title': '', 'unknown': 'x' });
  assert.equal(changed, 1);
  assert.equal(elements[0].textContent, '<img src=x onerror=alert(1)>', 'markup stays text');
  assert.equal(elements[1].textContent, 'Page kicker');
  assert.equal(elements[2].textContent, 'Page how', 'an empty saved text keeps the page words');
  assert.equal(applySiteContent(root, null), 0);
});

test('showSiteContent keeps the page words when Flask cannot be reached', async () => {
  const element = { dataset: { qikrContent: 'hero.lead' }, textContent: 'Page lead' };
  const root = { querySelectorAll: () => [element] };
  const down = fakeBackend({ 'GET /api/site-content': new BackendError({ status: 0, method: 'GET', path: '/api/site-content' }) });
  assert.equal(await showSiteContent(root, down), 0);
  assert.equal(element.textContent, 'Page lead');
  const up = fakeBackend({ 'GET /api/site-content': { content: { 'hero.lead': 'Saved lead' }, fields: {} } });
  assert.equal(await showSiteContent(root, up), 1);
  assert.equal(element.textContent, 'Saved lead');
  assert.deepEqual(await loadSiteContent(fakeBackend()), { content: {}, fields: {} }, 'an empty answer is no saved text');
});

/* ---------- Events ---------- */

test('checkEvent asks for a title, a page name, a date and a start time, and a sensible end', () => {
  assert.deepEqual(api.checkEvent(eventForm), []);
  const problems = api.checkEvent({ ...eventForm, title: ' ', slug: 'Bad Slug', date: '', start_time: '', end_time: '9' });
  assert.equal(problems.length, 5);
  assert.deepEqual(api.checkEvent({ ...eventForm, end_time: '09:00' }), ['The end time must be after the start time.']);
});

test('createEvent POSTs the event front matter keys with the page under /events/', async () => {
  const flask = fakeBackend({ 'POST /api/event': { event: { id: 7 } } });
  await api.createEvent({ flask }, eventForm);
  assert.deepEqual(flask.calls[0], {
    method: 'POST', path: '/api/event',
    body: { page_path: '/events/spring-workshop/', title: 'Spring Workshop', date: '2027-03-15', start_time: '10:00', end_time: '12:00', description: 'Bring a laptop.', location: { name: 'Library' } },
  });
});

const savedEvent = { id: 7, title: 'Spring Workshop', page_path: '/events/spring-workshop/', date: '2027-03-15', start_time: '10:00', end_time: '12:00', description: 'Bring a laptop.', location: { name: 'Library', address: '13137 Poway Rd', url: 'https://example.org/map' } };

test('updateEvent sends only what changed, and keeps a location\'s address and link', async () => {
  const flask = fakeBackend();
  await api.updateEvent({ flask }, savedEvent, { ...eventForm, title: 'Spring Workshop (moved)', location: 'Library' });
  assert.deepEqual(flask.calls[0], { method: 'PUT', path: '/api/event', body: { id: 7, title: 'Spring Workshop (moved)' } });
  assert.deepEqual(api.eventChanges(savedEvent, { ...eventForm, location: 'Main Hall' }).location, { name: 'Main Hall', address: '13137 Poway Rd', url: 'https://example.org/map' }, 'a new name keeps the address and link');
  assert.deepEqual(api.eventChanges(savedEvent, { ...eventForm, location: '', end_time: '' }), { end_time: null, location: null }, 'cleared boxes clear only those fields');
  assert.deepEqual(api.eventChanges(savedEvent, eventForm), {}, 'an unchanged form changes nothing');
});

test('an all-day event can be edited without giving it a start time', () => {
  const allDay = { ...savedEvent, start_time: null, end_time: null };
  assert.deepEqual(api.checkEvent({ ...eventForm, start_time: '', end_time: '' }, allDay), []);
  assert.deepEqual(api.checkEvent({ ...eventForm, start_time: '', end_time: '' }), ['Pick a start time.'], 'a new event needs one');
  assert.equal('start_time' in api.eventChanges(allDay, { ...eventForm, start_time: '', end_time: '' }), false);
});

test('status and delete use their own requests', async () => {
  const flask = fakeBackend();
  await api.setEventStatus({ flask }, 7, 'archived');
  await api.deleteEvent({ flask }, 7);
  assert.deepEqual(flask.calls.map((c) => `${c.method} ${c.path}`), ['PUT /api/event/status', 'DELETE /api/event']);
  assert.deepEqual(flask.calls[0].body, { id: 7, status: 'archived' });
  assert.deepEqual(flask.calls[1].body, { id: 7 });
});

test('listEvents asks for every event the caller manages, drafts included', async () => {
  const flask = fakeBackend({ 'GET /api/event?mine=true': { events: [{ id: 1 }], count: 1 } });
  assert.deepEqual(await api.listEvents({ flask }), [{ id: 1 }]);
});

/* ---------- Calendar ---------- */

test('checkCalendarEntry needs a title, a date, a description and a period', () => {
  assert.deepEqual(api.checkCalendarEntry(calendarForm), []);
  assert.equal(api.checkCalendarEntry({ title: '', date: '', period: ' ', description: '' }).length, 4);
});

test('calendar entries go to Spring\'s admin routes, which make shared entries', async () => {
  const spring = fakeBackend({ 'GET /api/calendar/public/events': [{ id: 3 }] });
  assert.deepEqual(await api.listCalendar({ spring }), [{ id: 3 }]);
  await api.createCalendarEntry({ spring }, calendarForm);
  await api.updateCalendarEntry({ spring }, 3, calendarForm);
  await api.deleteCalendarEntry({ spring }, '3/../x');
  assert.deepEqual(spring.calls[1], { method: 'POST', path: '/api/calendar/admin/events', body: { title: 'Exam', description: 'Unit 3', date: '2027-01-10', period: 'Personal' } });
  assert.deepEqual(spring.calls[2], { method: 'PUT', path: '/api/calendar/admin/events/3', body: { newTitle: 'Exam', description: 'Unit 3', date: '2027-01-10', period: 'Personal' } });
  assert.equal(spring.calls[3].path, '/api/calendar/admin/events/3%2F..%2Fx', 'an id is encoded into the path');
  assert.equal(spring.calls[3].method, 'DELETE');
  assert.match(api.calendarProblem({ status: 403, body: { error: 'Forbidden' } }), /Admin role on the Spring backend/);
  assert.equal(api.calendarProblem({ status: 409, body: { message: 'There is already a shared entry with this title on this date.' } }), 'There is already a shared entry with this title on this date.');
});

test('sameCalendarEntry finds an entry for everyone with the same title and date, which add_event would overwrite', () => {
  const entries = [{ id: 1, title: 'Exam', date: '2027-01-10', individual: '' }, { id: 2, title: 'Exam', date: '2027-01-11', individual: '' }, { id: 3, title: 'Exam', date: '2027-01-10', individual: 'toby' }];
  assert.equal(api.sameCalendarEntry(entries, { ...calendarForm, title: ' exam ' }).id, 1);
  assert.equal(api.sameCalendarEntry(entries, { ...calendarForm, date: '2027-01-12' }), null);
});

/* ---------- Users ---------- */

test('checkNewUser follows the backends\' password rule and asks for a name and a user ID', () => {
  assert.deepEqual(api.checkNewUser(userForm), []);
  assert.equal(api.checkNewUser({ ...userForm, name: '', uid: 'a b', email: 'nope', password: 'short' }).length, 4);
  assert.equal(api.checkNewUser({ ...userForm, password: 'Aa1aaaaaaa' }).length, 1, 'a password without a symbol is refused');
});

test('createUser makes the Flask account, sets its role, verifies it, then makes the Spring account', async () => {
  const flask = fakeBackend({
    'POST /api/user/admin-create': { uid: 'ada', role: 'Mentor', active: false },
    'POST /api/user/ada/role': { uid: 'ada', role: 'Teacher', active: false },
    'POST /api/user/ada/verify': { uid: 'ada', role: 'Teacher', active: true },
  });
  const spring = fakeBackend({ 'POST /api/person/create': { response: 'created' } });
  const result = await api.createUser({ flask, spring }, userForm);
  assert.deepEqual(flask.calls.map((c) => `${c.method} ${c.path}`), ['POST /api/user/admin-create', 'POST /api/user/ada/role', 'POST /api/user/ada/verify']);
  assert.deepEqual(flask.calls[0].body, { accountType: 'mentor', name: 'Ada Lovelace', uid: 'ada', password: 'Aa1!aaaaaa', email: 'ada@example.com' });
  assert.deepEqual(flask.calls[1].body, { role: 'Teacher' });
  assert.equal(result.user.active, true);
  assert.equal(result.springProblem, null);
  assert.equal(spring.calls[0].path, '/api/person/create');
});

test('createUser skips the role call for a Mentor, and a Spring refusal is reported, not thrown', async () => {
  const flask = fakeBackend({ 'POST /api/user/admin-create': { uid: 'ada', role: 'Mentor' }, 'POST /api/user/ada/verify': { uid: 'ada', active: true } });
  const spring = fakeBackend({ 'POST /api/person/create': new BackendError({ status: 409, method: 'POST', path: '/api/person/create', body: { error: 'uid taken' } }) });
  const result = await api.createUser({ flask, spring }, { ...userForm, role: 'Mentor' });
  assert.deepEqual(flask.calls.map((c) => c.path), ['/api/user/admin-create', '/api/user/ada/verify']);
  assert.equal(result.springProblem, 'uid taken');
});

test('when a step after creating the account fails, the error says the account exists and how it was left', async () => {
  const flask = fakeBackend({
    'POST /api/user/admin-create': { uid: 'ada', role: 'Mentor', active: false },
    'POST /api/user/ada/role': new BackendError({ status: 403, method: 'POST', path: '/api/user/ada/role', body: { message: 'Only an Admin can change an Admin\'s role or make someone an Admin' } }),
  });
  await assert.rejects(api.createUser({ flask, spring: fakeBackend() }, { ...userForm, role: 'Admin' }), (error) => {
    assert.deepEqual(error.partial, { uid: 'ada', role: 'Mentor', active: false });
    return true;
  });
});

test('a Flask refusal while creating a user stops before anything else is asked', async () => {
  const flask = fakeBackend({ 'POST /api/user/admin-create': new BackendError({ status: 400, method: 'POST', path: '/x', body: { message: 'User ID ada is a duplicate or invalid' } }) });
  const spring = fakeBackend();
  await assert.rejects(api.createUser({ flask, spring }, userForm), (error) => api.problemOf(error) === 'User ID ada is a duplicate or invalid');
  assert.equal(flask.calls.length, 1);
  assert.equal(spring.calls.length, 0);
});

test('user changes use the existing routes, with the uid encoded into paths', async () => {
  const flask = fakeBackend({ 'GET /api/user?page=2&per_page=50': { users: [{ uid: 'a' }], pagination: { page: 2, has_next: false } } });
  assert.deepEqual(await api.listUsers({ flask }, 2), { users: [{ uid: 'a' }], pagination: { page: 2, has_next: false } });
  await api.updateUser({ flask }, 'ada', { name: ' Ada ', email: ' a@b.co ', password: 'ignored', role: 'Admin' });
  await api.changeRole({ flask }, 'a/b', 'Teacher');
  await api.activateUser({ flask }, 'ada');
  await api.deactivateUser({ flask }, 'ada');
  await api.deleteUser({ flask }, 'ada');
  const [, update, role, activate, deactivate, remove] = flask.calls;
  assert.deepEqual(update.body, { uid: 'ada', name: 'Ada', email: 'a@b.co' }, 'an edit never sends a password or a role');
  assert.equal(role.path, '/api/user/a%2Fb/role');
  assert.deepEqual(role.body, { role: 'Teacher' });
  assert.equal(activate.path, '/api/user/ada/verify');
  assert.equal(deactivate.path, '/api/user/ada/deactivate');
  assert.deepEqual([remove.method, remove.path, remove.body], ['DELETE', '/api/user', { uid: 'ada' }]);
});

/* ---------- The three lists of site text keys agree ---------- */

test('the admin page and the home page name the same site text keys', () => {
  const admin = readFileSync(new URL('../navigation/admin.html', import.meta.url), 'utf8');
  // the home page and the includes it shares with the other Qikr pages (the footer and the lesson clip)
  const home = ['home', 'footer', 'lesson-clip'].map((name) => readFileSync(new URL(`../_includes/qikr/${name}.html`, import.meta.url), 'utf8')).join('\n');
  const adminKeys = [...admin.matchAll(/"key": "([a-z_.0-9]+)"/g)].map((m) => m[1]).sort();
  // The home page marks keys literally, and in two loops (the headline's parts and the contact lines).
  const homeKeys = new Set([...home.matchAll(/data-qikr-content="([a-z_.0-9]+)"/g)].map((m) => m[1]));
  const looped = { 'hero.title.': /'hero\.title\.' \| append: forloop\.index0/, 'contact.lines.': /data-qikr-content="contact\.lines\.\{\{ forloop\.index0 \}\}"/ };
  assert.equal(adminKeys.length, 31); // as many as Flask's model/dataconfigs/site_content.json lists
  assert.equal(new Set(adminKeys).size, adminKeys.length, 'no key twice');
  adminKeys.forEach((key) => {
    const loop = Object.keys(looped).find((prefix) => key.startsWith(prefix));
    assert.ok(loop ? looped[loop].test(home) : homeKeys.has(key), `the home page marks ${key}`);
  });
  homeKeys.forEach((key) => assert.ok(adminKeys.includes(key), `the admin page has a box for ${key}`));
});

test('editedContent turns a box left at the page\'s own words into no saved text', () => {
  const own = { 'hero.lead': 'Page lead', 'hero.kicker': 'Page kicker' };
  assert.deepEqual(api.editedContent({ 'hero.lead': ' Page lead ', 'hero.kicker': 'New kicker' }, own), { 'hero.lead': '', 'hero.kicker': 'New kicker' });
  assert.deepEqual(api.contentChanges({ 'hero.lead': 'Saved lead' }, api.editedContent({ 'hero.lead': 'Page lead' }, own)), { 'hero.lead': '' }, 'going back to the page words removes the saved text');
});
