// The calendar page (index.md): the main calendar for everyone and, once signed in, a personal calendar.
//
//   Main calendar      GET /api/calendar/public/events  the main events Admins manage, and breaks, public fields only;
//                                                       open without signing in
//                      GET /api/calendar/events          signed in only: the older shared entries (no owner, not main),
//                                                       which signed-in accounts always saw
//                      plus the school holidays from _data/school_calendar.yml
//   Personal calendar  GET /api/calendar/personal/events  the signed-in account's own items only (Spring checks it)
//                      GET /api/calendar/issues          kept to the issues this account wrote (author)
//
// The pure functions are exported for tests/views.test.mjs; startCalendarPage wires the page.

import { CalendarSafeHtml } from './CalendarSafeHtml.js';
import { CalendarAlerts } from './CalendarAlerts.js';
import { splitLinkedDoc } from './CalendarDocLinks.js';

export const SOURCES = ['all', 'events', 'cs-pathway', 'issues', 'breaks'];

export function escapeHtml(s) { return s ? s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;") : ''; }

// An event description's Slack-style text (*bold*, `code`, <url|text> links) as HTML. Moved here unchanged from the
// page's inline script; tests/slack_text.test.mjs checks it.
export function slackToHtml(text) {
    if (!text) return '';
    let processed = text;
    const codeBlocks = [];
    processed = processed.replace(/```([\s\S]*?)```/g, (m, c) => { codeBlocks.push(c); return `%%CB${codeBlocks.length-1}%%`; });
    const inlineCodes = [];
    processed = processed.replace(/`([^`]+)`/g, (m, c) => { inlineCodes.push(c); return `%%IC${inlineCodes.length-1}%%`; });
    const links = [];
    // A link stops at its first "<" as well as its ">": without that, a description full of links
    // that never close is read to the end again from every "<http:".
    processed = processed.replace(/<((https?|ftp|mailto):[^|<>]+)(?:\|([^<>]+))?>/g, (m, url, p, t) => { links.push({url, linkText: t || url}); return `%%LK${links.length-1}%%`; });
    processed = processed.replace(/(\*)([^*]+)\1/g, '<strong>$2</strong>').replace(/(_)([^_]+)\1/g, '<em>$2</em>').replace(/(~)([^~]+)\1/g, '<del>$2</del>');
    // A description can say "%%LK0%%" itself. A placeholder with no code or link behind it stays as
    // typed: looking up a link that isn't there used to throw, so the event's window never opened.
    processed = processed.replace(/%%CB(\d+)%%/g, (m, i) => codeBlocks[i] === undefined ? m : `<pre><code>${escapeHtml(codeBlocks[i])}</code></pre>`);
    processed = processed.replace(/%%IC(\d+)%%/g, (m, i) => inlineCodes[i] === undefined ? m : `<code>${escapeHtml(inlineCodes[i])}</code>`);
    processed = processed.replace(/%%LK(\d+)%%/g, (m, i) => { const l = links[i]; if (!l) return m; return `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(l.linkText)}</a>`; });
    return processed.replace(/\n/g, '<br>');
}

// What the event window shows of a description: the linked doc and ticker alert lines taken out, and the rest as
// HTML that only ever reaches the page through CalendarSafeHtml.clean (DOMPurify).
export function describeEvent(description, origin) {
  const { body: text, docUrl } = splitLinkedDoc(description, origin);
  const { body } = CalendarAlerts.split(text);
  return { html: CalendarSafeHtml.clean(slackToHtml(body)), docUrl };
}

export function emptyFilters() {
  return { query: '', source: 'all', type: '', group: '', groupCourse: '', start: '', end: '' };
}

// Filter options that can't match anything in a view: the main calendar has no issues or CS Pathway tasks, and
// signed out it has no appointments either. They are disabled rather than hidden, so the list keeps its shape.
export function unavailableOptions(view, signedIn) {
  if (view === 'personal') return { source: [], type: [], group: [] };
  return {
    source: ['cs-pathway', 'issues'],
    type: signedIn ? ['issue'] : ['issue', 'appointment'],
    group: signedIn ? [] : ['cs pathway'],
  };
}

// How many filters are on, for the small count on the Filter button.
export function activeFilterCount(filters) {
  const f = { ...emptyFilters(), ...filters };
  return [f.query.trim(), f.source !== 'all', f.type, f.group, f.start, f.end].filter(Boolean).length;
}

function day(value) {
  return String(value || '').slice(0, 10);
}

function isCsPathway(entry) {
  return String(entry.title || '').includes('CS Pathway')
    || String(entry.groupName || '').toLowerCase() === 'cs pathway'
    || String(entry.period || '').toLowerCase() === 'cs pathway';
}

// A priority written into a title ("[P1] Quiz") becomes a class, as the page always did.
function priorityOf(title) {
  const match = /^\[(P[0-3])\]\s*/.exec(title || '');
  return { priority: match ? match[1] : 'P2', title: match ? title.slice(match[0].length) : (title || '') };
}

// Main calendar: the public main events, breaks, and the school holidays.
export function mainEvents(publicEvents, holidays = []) {
  const events = (Array.isArray(publicEvents) ? publicEvents : []).map((entry) => {
    if (entry.break) {
      return {
        id: `break-${entry.id}`, title: `Break: ${entry.name || entry.title || 'Break'}`, start: day(entry.date), allDay: true,
        classNames: ['fc-event-break'],
        extendedProps: { source: 'breaks', type: 'break', description: entry.description || '', period: '', groupName: '' },
      };
    }
    const { priority, title } = priorityOf(entry.title);
    return {
      id: `main-${entry.id}`, title, start: day(entry.date), allDay: true,
      classNames: [`priority-${priority.toLowerCase()}`],
      extendedProps: { source: 'events', type: entry.type || 'event', description: entry.description || '', period: entry.period || '', groupName: '' },
    };
  });
  const breakDays = new Set(events.filter((e) => e.extendedProps.type === 'break').map((e) => e.start));
  for (const holiday of holidays) {
    if (breakDays.has(holiday.start)) continue;
    events.push({
      id: `holiday-${holiday.start}`, title: holiday.title, start: holiday.start, allDay: true,
      classNames: ['fc-event-break', 'fc-school-holiday'],
      extendedProps: { source: 'breaks', type: 'break', description: holiday.notes || holiday.title, period: '', groupName: '' },
    });
  }
  return events;
}

// The older shared entries (no owner, not main) that signed-in accounts see on the main calendar, as before.
export function sharedEvents(entries) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && !entry.break && !entry.main && !String(entry.individual || '').trim())
    .map((entry) => {
      const { priority, title } = priorityOf(entry.title);
      const csPathway = isCsPathway(entry);
      return {
        id: `shared-${entry.id}`, title, start: day(entry.date), allDay: true,
        classNames: [`priority-${priority.toLowerCase()}`].concat(csPathway ? ['fc-event-cs-pathway'] : []),
        extendedProps: {
          source: csPathway ? 'cs-pathway' : 'events', type: entry.type || 'event', description: entry.description || '',
          period: entry.period || '', groupName: entry.groupName || '',
        },
      };
    });
}

// Personal calendar: this account's own items, and the issues it wrote that have a due date.
export function personalEvents(items, issues, uid) {
  const own = (Array.isArray(items) ? items : []).map((entry) => {
    const { priority, title } = priorityOf(entry.title);
    const csPathway = isCsPathway(entry);
    return {
      id: `own-${entry.id}`, title, start: day(entry.date), allDay: true,
      classNames: [`priority-${priority.toLowerCase()}`].concat(csPathway ? ['fc-event-cs-pathway'] : []),
      extendedProps: {
        source: csPathway ? 'cs-pathway' : 'events', type: entry.type || 'event', description: entry.description || '',
        period: entry.period || '', groupName: entry.groupName || '',
      },
    };
  });
  const me = String(uid || '').toLowerCase();
  for (const issue of Array.isArray(issues) ? issues : []) {
    if (!issue || !issue.dueDate || !me || String(issue.author || '').toLowerCase() !== me) continue;
    own.push({
      id: `issue-${issue.id}`, title: `Issue: ${issue.title || ''}`.trim(), start: day(issue.dueDate), allDay: true,
      classNames: ['fc-event-issue'],
      extendedProps: { source: 'issues', type: 'issue', description: issue.description || '', period: '', groupName: issue.groupName || '' },
    });
  }
  return own;
}

export function filterEvents(events, filters) {
  const f = { ...emptyFilters(), ...filters };
  const query = f.query.trim().toLowerCase();
  const group = f.group.trim().toLowerCase();
  return events.filter((event) => {
    const p = event.extendedProps || {};
    if (f.source !== 'all' && p.source !== f.source) return false;
    if (f.type && String(p.type).toLowerCase() !== f.type) return false;
    if (group) {
      // a group matches its name, or its course against the event's course (period), as the page always did
      const course = String(f.groupCourse || '').trim().toLowerCase();
      const byName = `${p.groupName} ${p.period}`.toLowerCase().includes(group);
      if (!byName && !(course && String(p.period).toLowerCase() === course)) return false;
    }
    if (f.start && event.start < f.start) return false;
    if (f.end && event.start > f.end) return false;
    if (query && !`${event.title} ${p.description} ${p.groupName} ${p.period}`.toLowerCase().includes(query)) return false;
    return true;
  });
}

// _data/school_calendar.yml weeks with holidays, as days on the calendar (school days only for a week off).
export function holidaysFromWeeks(weeks) {
  const out = [];
  for (const week of Object.values(weeks || {})) {
    if (!week || !week.holidays || !week.monday) continue;
    const title = [].concat(week.holidays).join(' / ');
    const monday = day(week.monday);
    if (week.skip_week && week.friday) {
      const end = new Date(`${day(week.friday)}T00:00:00`);
      for (let d = new Date(`${monday}T00:00:00`); d <= end; d.setDate(d.getDate() + 1)) {
        if (d.getDay() === 0 || d.getDay() === 6) continue;
        const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        out.push({ title, start: local, notes: week.notes || '' });
      }
    } else {
      out.push({ title, start: monday, notes: week.notes || '' });
    }
  }
  return out;
}

async function getJson(url, fetchOptions) {
  try {
    const response = await fetch(url, { ...fetchOptions, method: 'GET' });
    if (!response.ok) return { status: response.status, data: null };
    return { status: response.status, data: await response.json() };
  } catch {
    return { status: 0, data: null };
  }
}

export async function startCalendarPage(root, { javaURI, fetchOptions, loginUrl, win = window } = {}) {
  const doc = root.ownerDocument;
  const $ = (selector) => root.querySelector(selector);
  const viewButtons = [...root.querySelectorAll('[data-calendar-view]')];
  const status = $('#calendar-status');
  const filterBox = $('#calendar-filter');
  const form = $('#calendar-filter-form');
  const count = $('#calendar-filter-count');
  const dialog = $('#calendar-event');
  const weeks = JSON.parse(doc.getElementById('calendar-school-weeks')?.textContent || '{}');

  let view = 'main';
  let filters = emptyFilters();
  let signedIn = false;
  let loadProblem = false;
  let personalProblem = false;
  let spoken = '';
  const loaded = { main: [], personal: [] };

  function readFilters() {
    const data = new FormData(form);
    const groupOption = form.elements.group.selectedOptions[0];
    return {
      query: data.get('query') || '', source: data.get('source') || 'all', type: data.get('type') || '', group: data.get('group') || '',
      groupCourse: (groupOption && groupOption.dataset.course) || '', start: data.get('start') || '', end: data.get('end') || '',
    };
  }

  function say() {
    const parts = [];
    if (view === 'personal') parts.push('Showing your personal calendar: only your own items.');
    else parts.push('Showing the main calendar.');
    const on = activeFilterCount(filters);
    if (on) parts.push(`${on} filter${on === 1 ? '' : 's'} on.`);
    if (loadProblem && view === 'main') parts.push('The main events could not be loaded right now.');
    if (personalProblem) parts.push('Your personal calendar could not be loaded right now.');
    // the status is a live region: rewrite it only when its words change, not on every keystroke
    const words = parts.join(' ') + (signedIn || personalProblem ? '' : ' sign-in');
    if (words === spoken) return;
    spoken = words;
    status.replaceChildren(parts.join(' '));
    if (!signedIn && !personalProblem) {
      const link = doc.createElement('a');
      link.href = loginUrl;
      link.textContent = 'Sign in';
      status.append(' ', link, ' to see your personal calendar.');
    }
  }

  const narrow = win.matchMedia('(max-width: 640px)');
  const calendar = new win.FullCalendar.Calendar($('#calendar'), {
    initialView: narrow.matches ? 'listMonth' : 'dayGridMonth',
    headerToolbar: { left: 'prev,next today', center: 'title', right: '' },
    height: 'auto',
    eventInteractive: true, // events take focus and open with Enter, so the keyboard reaches the event window
    events: [],
    eventClick(info) {
      info.jsEvent.preventDefault();
      const p = info.event.extendedProps;
      $('#calendar-event-title').textContent = info.event.title;
      $('#calendar-event-when').textContent = info.event.start.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
        + (p.period ? ` · ${p.period}` : '') + (p.groupName ? ` · ${p.groupName}` : '');
      const { html, docUrl } = describeEvent(p.description, win.location.origin);
      $('#calendar-event-description').innerHTML = html; // cleaned by CalendarSafeHtml.clean
      const doc = $('#calendar-event-doc');
      doc.hidden = !docUrl;
      doc.querySelector('a').href = docUrl || '#';
      doc.querySelector('a').textContent = docUrl;
      dialog.showModal();
    },
  });
  narrow.addEventListener('change', () => calendar.changeView(narrow.matches ? 'listMonth' : 'dayGridMonth'));
  calendar.render();
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());

  function draw() {
    calendar.removeAllEventSources();
    calendar.addEventSource(filterEvents(loaded[view], filters));
    const on = activeFilterCount(filters);
    count.textContent = String(on);
    count.hidden = !on;
    say();
  }

  // Disable the options that can't match in this view; a chosen one goes back to its "All" choice.
  function limitOptions() {
    const off = unavailableOptions(view, signedIn);
    for (const name of ['source', 'type', 'group']) {
      const select = form.elements[name];
      for (const option of select.options) option.disabled = off[name].includes(option.value);
      if (select.selectedOptions[0] && select.selectedOptions[0].disabled) select.selectedIndex = 0;
    }
    filters = readFilters();
  }

  function show(next) {
    view = next === 'personal' && signedIn ? 'personal' : 'main';
    for (const button of viewButtons) {
      const active = button.dataset.calendarView === view;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    limitOptions();
    draw();
  }
  viewButtons.forEach((button) => button.addEventListener('click', () => show(button.dataset.calendarView)));

  // The filter: a native <details> popover. Changes apply at once; Esc or a click outside closes it.
  form.addEventListener('input', () => { filters = readFilters(); draw(); });
  form.addEventListener('reset', () => setTimeout(() => { filters = readFilters(); draw(); }));
  form.querySelector('[data-filter-done]').addEventListener('click', () => { filterBox.open = false; filterBox.querySelector('summary').focus(); });
  filterBox.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && filterBox.open) { event.preventDefault(); filterBox.open = false; filterBox.querySelector('summary').focus(); }
  });
  doc.addEventListener('click', (event) => { if (filterBox.open && !filterBox.contains(event.target)) filterBox.open = false; });

  // Main calendar: for everyone
  const publicEvents = await getJson(`${javaURI}/api/calendar/public/events`, fetchOptions);
  loaded.main = mainEvents(publicEvents.data, holidaysFromWeeks(weeks));
  loadProblem = publicEvents.status !== 200;

  // Personal calendar: only once signed in (Spring answers 401 or 403 otherwise; any other failure is a problem
  // to report, not a reason to tell a signed-in person to sign in)
  const personal = await getJson(`${javaURI}/api/calendar/personal/events`, fetchOptions);
  signedIn = personal.status === 200;
  personalProblem = !signedIn && personal.status !== 401 && personal.status !== 403;
  if (signedIn) {
    const [person, issues, shared] = await Promise.all([getJson(`${javaURI}/api/person/get`, fetchOptions),
      getJson(`${javaURI}/api/calendar/issues`, fetchOptions), getJson(`${javaURI}/api/calendar/events`, fetchOptions)]);
    const uid = person.data && person.data.uid;
    loaded.personal = personalEvents(personal.data, issues.data, uid);
    loaded.main = loaded.main.concat(sharedEvents(shared.data));
    const groupSelect = form.querySelector('[name="group"]');
    const groups = person.data && person.data.id ? await getJson(`${javaURI}/api/groups/person/${encodeURIComponent(person.data.id)}`, fetchOptions) : { data: null };
    for (const group of Array.isArray(groups.data) ? groups.data : []) {
      if (!group || !group.name) continue;
      const option = doc.createElement('option');
      option.value = String(group.name).toLowerCase();
      option.textContent = group.course ? `${group.name} (${group.course})` : group.name;
      if (group.course) option.dataset.course = String(group.course);
      groupSelect.append(option);
    }
  }
  viewButtons.find((b) => b.dataset.calendarView === 'personal').hidden = !signedIn;
  show('main');
  return { calendar, show, get view() { return view; }, get signedIn() { return signedIn; } };
}
