// The admin page (/admin, navigation/admin.html): tabs for site text, events, calendar entries and users.
// Requests and their server-side checks are in admin-api.js. Everything the backends send is put on the page with
// textContent or as a form value, never as HTML. Deletes always ask first in a <dialog>.
import { pythonURI, javaURI, fetchOptions, springEnabled } from '../../api/config.js';
import { createBackends } from '../../login/backend.js';
import * as api from './admin-api.js';

const STATUS_TONE = { draft: 'neutral', published: 'good', registration: 'good', active: 'good', completed: 'neutral', archived: 'warn' };
const STATUS_LABEL = { draft: 'Draft', published: 'Published', registration: 'Registration open', active: 'Happening now', completed: 'Completed', archived: 'Archived' };
const ROLE_LABEL = { user: 'Student (User)', mentor: 'Mentor', teacher: 'Teacher', admin: 'Admin', guest: 'Guest' };
// The home page's parts, in page order, for grouping the Site text boxes by the first part of their key.
const CONTENT_GROUPS = { hero: 'Hero', certified: 'Badges', roles: 'Roles', lessons: 'Lessons in action', partners: 'Partners', testimonials: 'Testimonials', learners: 'Every learner', use_cases: 'Use cases', how: 'How it works', privacy: 'Privacy', workspace: 'Workspace links', contact: 'Contact', footer: 'Footer' };
const ARCHIVE_FROM = new Set(['published', 'registration', 'completed']);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value === true ? '' : value);
  });
  children.flat().forEach((child) => { if (child) node.append(child); });
  return node;
}

function pill(text, tone) {
  return el('strong', { class: `ocs__status-pill ocs__status-pill--${tone}`, text });
}

// A row action; label names the row for screen readers, such as "Delete Grace Hopper (hop)".
function button(text, onclick, extra = '', label = undefined) {
  return el('button', { class: `ocs__btn small ${extra}`.trim(), type: 'button', text, onclick, 'aria-label': label });
}

function actionsCell(actions) {
  return actions.children.length ? actions : el('small', { class: 'ocs__text', text: 'No actions' });
}

function roleLabel(role) {
  return ROLE_LABEL[String(role || '').toLowerCase()] || role || '';
}

// Marks the form's boxes that fail their own constraints (required, pattern, type) and moves focus to the first
// one, or to the problem message when every box is fine on its own.
function showProblems(form, problems, found) {
  say(problems, found.join(' '), true);
  let first = null;
  [...form.elements].forEach((control) => {
    if (!control.willValidate) return;
    const bad = !control.checkValidity();
    if (bad) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
    if (bad && !first) first = control;
  });
  (first || problems).focus();
}

function clearProblems(form, problems) {
  say(problems, '');
  form.querySelectorAll('[aria-invalid]').forEach((control) => control.removeAttribute('aria-invalid'));
}

function say(node, text, isProblem = false) {
  node.textContent = text || '';
  node.dataset.problem = isProblem ? 'true' : 'false';
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function emptyRow(cols, text) {
  return el('tr', {}, el('td', { colspan: String(cols), text }));
}

export async function startAdminPage(root, links) {
  const status = root.querySelector('#qikr-admin-status');
  const app = root.querySelector('#qikr-admin-app');
  const backends = createBackends({ pythonURI, javaURI, fetchOptions, springEnabled });

  let me;
  try {
    me = await api.whoAmI(backends);
  } catch (error) {
    status.textContent = '';
    if (error.status === 401) {
      status.append('Sign in with an Admin account to use this page. ', el('a', { href: links.login, text: 'Sign in' }));
    } else {
      status.textContent = `Your account could not be checked: ${api.problemOf(error)}`;
    }
    return;
  }
  if (!me.isAdmin) {
    status.textContent = 'This page is for Admins. Your account can keep using the rest of the site.';
    return;
  }
  status.textContent = `Signed in as ${me.name || me.uid} (Admin).`;
  status.className = 'ocs__text';
  app.hidden = false;

  const confirm = makeConfirm(root);
  const areas = {
    content: () => startContent(root, backends),
    events: () => startEvents(root, backends, confirm),
    calendar: () => startCalendar(root, backends, confirm),
    users: () => startUsers(root, backends, confirm, me),
  };
  startTabs(root, areas);
  root.querySelectorAll('dialog [data-close]').forEach((closer) => closer.addEventListener('click', () => closer.closest('dialog').close()));
}

/* ---------- Tabs: arrow keys move between them, each area loads the first time it is shown ---------- */

function startTabs(root, areas) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const started = new Set();
  function show(tab, focus) {
    tabs.forEach((other) => {
      const selected = other === tab;
      other.classList.toggle('active', selected);
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      root.querySelector(`#${other.getAttribute('aria-controls')}`).hidden = !selected;
    });
    if (focus) tab.focus();
    const area = tab.id.replace('qikr-tab-', '');
    if (!started.has(area)) {
      started.add(area);
      areas[area]();
    }
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => show(tab, false));
    tab.addEventListener('keydown', (event) => {
      const moves = { ArrowRight: 1, ArrowLeft: -1 };
      if (event.key in moves) {
        event.preventDefault();
        show(tabs[(index + moves[event.key] + tabs.length) % tabs.length], true);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        show(tabs[event.key === 'Home' ? 0 : tabs.length - 1], true);
      }
    });
  });
  show(tabs[0], false);
}

/* ---------- Delete confirmation ---------- */

function makeConfirm(root) {
  const dialog = root.querySelector('#qikr-confirm-dialog');
  const text = root.querySelector('#qikr-confirm-text');
  const yes = root.querySelector('#qikr-confirm-yes');
  // Red only for a delete; archiving and deactivating can be undone or kept, so they use the accent.
  return (question, action = 'Delete') => new Promise((resolve) => {
    text.textContent = question;
    yes.textContent = action;
    yes.className = action === 'Delete' ? 'ocs__btn alert-red fill' : 'ocs__btn accent fill';
    dialog.returnValue = 'cancel';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
  });
}

/* ---------- Site text ---------- */

async function startContent(root, backends) {
  const form = root.querySelector('#qikr-content-form');
  const holder = root.querySelector('#qikr-content-fields');
  const message = root.querySelector('#qikr-content-message');
  const defaults = JSON.parse(root.ownerDocument.getElementById('qikr-content-defaults').textContent);
  let saved = {};
  let limits = {};
  try {
    ({ content: saved = {}, fields: limits = {} } = await api.loadContent(backends));
  } catch (error) {
    say(message, `The saved text could not be loaded: ${api.problemOf(error)}`, true);
    return;
  }
  function box(field) {
    const id = `qikr-content-${field.key.replace(/\./g, '-')}`;
    const long = limits[field.key] > 200;
    const control = el(long ? 'textarea' : 'input', { class: 'ocs__input', id, name: field.key, maxlength: String(limits[field.key]), rows: long ? '4' : undefined });
    control.value = saved[field.key] || field.text;
    const changed = saved[field.key] ? el('small', { text: 'Changed from the page’s own words.' }) : null;
    return el('div', { class: 'ocs__field' }, el('label', { class: 'ocs__label', for: id, text: field.label }), control, changed);
  }

  function render() {
    const shown = defaults.filter((field) => limits[field.key]);
    holder.replaceChildren(...Object.entries(CONTENT_GROUPS).map(([group, name]) => {
      const fields = shown.filter((field) => field.key.split('.')[0] === group);
      if (!fields.length) return null;
      return el('fieldset', { class: 'qikr-admin__group' }, el('legend', { text: name }), el('div', { class: 'ocs__grid--col2' }, fields.map(box)));
    }).filter(Boolean));
  }
  render();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const own = Object.fromEntries(defaults.map((field) => [field.key, field.text]));
    const changes = api.contentChanges(saved, api.editedContent(formValues(form), own));
    if (!Object.keys(changes).length) {
      say(message, 'Nothing has changed.');
      return;
    }
    try {
      ({ content: saved } = await api.saveContent(backends, changes));
      render();
      say(message, `Saved ${Object.keys(changes).length} change${Object.keys(changes).length === 1 ? '' : 's'}. The home page shows it now.`);
    } catch (error) {
      say(message, `Not saved: ${api.problemOf(error)}`, true);
    }
  });
}

/* ---------- Events ---------- */

function startEvents(root, backends, confirm) {
  const rows = root.querySelector('#qikr-events-rows');
  const message = root.querySelector('#qikr-events-message');
  const dialog = root.querySelector('#qikr-event-dialog');
  const form = root.querySelector('#qikr-event-form');
  const problems = root.querySelector('#qikr-event-problems');
  let editing = null;

  async function act(work, done) {
    try {
      await work();
      say(message, done);
      await load();
    } catch (error) {
      say(message, api.problemOf(error), true);
    }
  }

  function open(event) {
    editing = event;
    form.reset();
    clearProblems(form, problems);
    root.querySelector('#qikr-event-dialog-title').textContent = event ? 'Edit event' : 'New event';
    const slug = form.elements.slug;
    slug.readOnly = Boolean(event);
    if (event) {
      form.elements.title.value = event.title || '';
      slug.value = (event.page_path || '').replace(/^\/events\//, '').replace(/\/$/, '');
      form.elements.date.value = event.date || '';
      form.elements.start_time.value = event.start_time || '';
      form.elements.end_time.value = event.end_time || '';
      form.elements.location.value = (event.location && event.location.name) || '';
      form.elements.description.value = event.description || '';
    }
    dialog.showModal();
  }

  async function load() {
    rows.replaceChildren(emptyRow(5, 'Loading events…'));
    let events;
    try {
      events = await api.listEvents(backends);
    } catch (error) {
      rows.replaceChildren(emptyRow(5, `Events could not be loaded: ${api.problemOf(error)}`));
      return;
    }
    if (!events.length) {
      rows.replaceChildren(emptyRow(5, 'No events yet.'));
      return;
    }
    rows.replaceChildren(...events.map((event) => {
      const actions = el('div', { class: 'ocs__links qikr-admin__actions' });
      const name = event.title || event.page_path;
      if (event.status !== 'archived') actions.append(button('Edit', () => open(event), '', `Edit ${name}`));
      if (event.status === 'draft') {
        actions.append(button('Publish', () => act(() => api.setEventStatus(backends, event.id, 'published'), `Published “${event.title}”.`), '', `Publish ${name}`));
      }
      if (ARCHIVE_FROM.has(event.status)) {
        actions.append(button('Archive', async () => {
          if (await confirm(`Archive “${event.title}”? It stays on the site but can't be changed again.`, 'Archive')) {
            act(() => api.setEventStatus(backends, event.id, 'archived'), `Archived “${event.title}”.`);
          }
        }, '', `Archive ${name}`));
      }
      if (event.status === 'draft') {
        actions.append(button('Delete', async () => {
          if (await confirm(`Delete the draft “${event.title}”? This can't be undone.`)) {
            act(() => api.deleteEvent(backends, event.id), `Deleted “${event.title}”.`);
          }
        }, 'alert-red', `Delete ${name}`));
      }
      return el('tr', {},
        el('td', { text: event.title || '' }),
        el('td', { text: [event.date, event.start_time].filter(Boolean).join(' ') }),
        el('td', { text: event.page_path || '' }),
        el('td', {}, pill(STATUS_LABEL[event.status] || event.status, STATUS_TONE[event.status] || 'neutral')),
        el('td', {}, actionsCell(actions)));
    }));
  }

  root.querySelector('#qikr-event-new').addEventListener('click', () => open(null));
  form.addEventListener('submit', async (submit) => {
    submit.preventDefault();
    const values = formValues(form);
    const found = api.checkEvent(values, editing);
    if (found.length) {
      showProblems(form, problems, found);
      return;
    }
    clearProblems(form, problems);
    if (editing && !Object.keys(api.eventChanges(editing, values)).length) {
      dialog.close();
      say(message, 'Nothing has changed.');
      return;
    }
    try {
      if (editing) await api.updateEvent(backends, editing, values);
      else await api.createEvent(backends, values);
      dialog.close();
      say(message, editing ? `Saved “${values.title.trim()}”.` : `Created “${values.title.trim()}” as a draft. Publish it when it is ready.`);
      await load();
    } catch (error) {
      say(problems, api.problemOf(error), true);
    }
  });
  load();
}

/* ---------- Calendar ---------- */

function startCalendar(root, backends, confirm) {
  const rows = root.querySelector('#qikr-calendar-rows');
  const message = root.querySelector('#qikr-calendar-message');
  const dialog = root.querySelector('#qikr-calendar-dialog');
  const form = root.querySelector('#qikr-calendar-form');
  const problems = root.querySelector('#qikr-calendar-problems');
  let editing = null;
  let entries = [];

  if (!backends.spring) {
    rows.replaceChildren(emptyRow(4, 'This site has no Spring backend, so there is no calendar to manage.'));
    root.querySelector('#qikr-calendar-new').disabled = true;
    return;
  }

  function open(entry) {
    editing = entry;
    form.reset();
    clearProblems(form, problems);
    root.querySelector('#qikr-calendar-dialog-title').textContent = entry ? 'Edit calendar entry' : 'New calendar entry';
    if (entry) {
      form.elements.title.value = entry.title || '';
      form.elements.date.value = entry.date || '';
      form.elements.period.value = entry.period || '';
      form.elements.description.value = entry.description || '';
    }
    dialog.showModal();
  }

  async function load() {
    rows.replaceChildren(emptyRow(4, 'Loading calendar entries…'));
    try {
      entries = (await api.listCalendar(backends)).filter((entry) => !entry.break); // breaks aren't edited here
    } catch (error) {
      rows.replaceChildren(emptyRow(4, `Calendar entries could not be loaded: ${api.problemOf(error)}`));
      return;
    }
    if (!entries.length) {
      rows.replaceChildren(emptyRow(4, 'No calendar entries yet.'));
      return;
    }
    entries.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    rows.replaceChildren(...entries.map((entry) => el('tr', {},
      el('td', { text: entry.title || '' }),
      el('td', { text: entry.date || '' }),
      el('td', { text: entry.period || '' }),
      el('td', {}, el('div', { class: 'ocs__links qikr-admin__actions' },
        button('Edit', () => open(entry), '', `Edit ${entry.title} on ${entry.date}`),
        button('Delete', async () => {
          if (await confirm(`Delete the calendar entry “${entry.title}” on ${entry.date}? This can't be undone.`)) {
            try {
              await api.deleteCalendarEntry(backends, entry.id);
              say(message, `Deleted “${entry.title}”.`);
              await load();
            } catch (error) {
              say(message, api.calendarProblem(error), true);
            }
          }
        }, 'alert-red', `Delete ${entry.title} on ${entry.date}`))))));
  }

  root.querySelector('#qikr-calendar-new').addEventListener('click', () => open(null));
  form.addEventListener('submit', async (submit) => {
    submit.preventDefault();
    const values = formValues(form);
    const found = api.checkCalendarEntry(values);
    const same = editing ? null : api.sameCalendarEntry(entries, values);
    if (same) found.push(`“${same.title}” is already on ${same.date}. Edit that entry instead.`);
    if (found.length) {
      showProblems(form, problems, found);
      return;
    }
    clearProblems(form, problems);
    try {
      if (editing) await api.updateCalendarEntry(backends, editing.id, values);
      else await api.createCalendarEntry(backends, values);
      dialog.close();
      say(message, `Saved “${values.title.trim()}”.`);
      await load();
    } catch (error) {
      say(problems, api.calendarProblem(error), true);
    }
  });
  load();
}

/* ---------- Users ---------- */

function startUsers(root, backends, confirm, me) {
  const rows = root.querySelector('#qikr-users-rows');
  const message = root.querySelector('#qikr-users-message');
  const pager = root.querySelector('#qikr-users-pager');
  const dialog = root.querySelector('#qikr-user-dialog');
  const form = root.querySelector('#qikr-user-form');
  const problems = root.querySelector('#qikr-user-problems');
  const passwordField = root.querySelector('#qikr-user-password-field');
  let editing = null;
  let page = 1;

  async function act(work, done) {
    try {
      await work();
      say(message, done);
      await load();
    } catch (error) {
      say(message, api.problemOf(error), true);
    }
  }

  function open(user) {
    editing = user;
    form.reset();
    clearProblems(form, problems);
    root.querySelector('#qikr-user-dialog-title').textContent = user ? `Edit ${user.name || user.uid}` : 'New user';
    form.elements.uid.readOnly = Boolean(user);
    passwordField.hidden = Boolean(user);
    form.elements.password.required = !user;
    form.elements.role.disabled = Boolean(user && user.uid === me.uid);
    if (user) {
      form.elements.name.value = user.name || '';
      form.elements.uid.value = user.uid || '';
      form.elements.email.value = user.email || '';
      form.elements.role.value = user.role || 'User';
    } else {
      form.elements.role.value = 'User';
    }
    dialog.showModal();
  }

  async function load() {
    rows.replaceChildren(emptyRow(5, 'Loading users…'));
    let users;
    let pagination;
    try {
      ({ users, pagination } = await api.listUsers(backends, page));
    } catch (error) {
      rows.replaceChildren(emptyRow(5, `Users could not be loaded: ${api.problemOf(error)}`));
      return;
    }
    rows.replaceChildren(...(users.length ? users.map((user) => {
      const self = user.uid === me.uid;
      const who = `${user.name || user.uid} (${user.uid})`;
      const actions = el('div', { class: 'ocs__links qikr-admin__actions' }, button('Edit', () => open(user), '', `Edit ${who}`));
      if (!self) {
        if (user.active) {
          actions.append(button('Deactivate', async () => {
            if (await confirm(`Deactivate ${user.name || user.uid}? They can't sign in until an Admin or Teacher activates them again.`, 'Deactivate')) {
              act(() => api.deactivateUser(backends, user.uid), `Deactivated ${user.uid}.`);
            }
          }, '', `Deactivate ${who}`));
        } else {
          actions.append(button('Activate', () => act(() => api.activateUser(backends, user.uid), `Activated ${user.uid}.`), '', `Activate ${who}`));
        }
        actions.append(button('Delete', async () => {
          if (await confirm(`Delete ${user.name || user.uid} (${user.uid}) and their account for good? This can't be undone. Deactivate instead to keep their work.`)) {
            act(() => api.deleteUser(backends, user.uid), `Deleted ${user.uid}.`);
          }
        }, 'alert-red', `Delete ${who}`));
      }
      return el('tr', {},
        el('td', { text: user.name || '' }),
        el('td', { text: user.uid || '' }),
        el('td', { text: roleLabel(user.role) }),
        el('td', {}, user.active ? pill('Active', 'good') : pill('Inactive', 'warn')),
        el('td', {}, actionsCell(actions)));
    }) : [emptyRow(5, 'No users.')]));
    pager.replaceChildren();
    if (pagination && (pagination.has_next || pagination.has_prev)) {
      const pages = Math.max(1, Math.ceil(pagination.total / pagination.per_page));
      const prev = button('Previous', () => { page -= 1; load(); });
      const next = button('Next', () => { page += 1; load(); });
      prev.disabled = !pagination.has_prev;
      next.disabled = !pagination.has_next;
      pager.append(prev, el('small', { text: `Page ${page} of ${pages}` }), next);
    }
  }

  root.querySelector('#qikr-user-new').addEventListener('click', () => open(null));
  form.addEventListener('submit', async (submit) => {
    submit.preventDefault();
    const values = formValues(form);
    if (!editing) {
      const found = api.checkNewUser(values);
      if (found.length) {
        showProblems(form, problems, found);
        return;
      }
      clearProblems(form, problems);
      try {
        const { springProblem } = await api.createUser(backends, values);
        form.elements.password.value = '';
        dialog.close();
        say(message, springProblem
          ? `Created ${values.uid}. Spring did not make a matching account (${springProblem}), so the calendar and messages may not work for them yet.`
          : `Created ${values.uid}.`);
        await load();
      } catch (error) {
        form.elements.password.value = '';
        if (error.partial) {
          dialog.close();
          say(message, `Made the account ${error.partial.uid}, but it is a${error.partial.active ? 'n active' : 'n inactive'} ${error.partial.role}: ${api.problemOf(error)} Finish it from the list (Edit to set the role, Activate to let them sign in).`, true);
          await load();
          return;
        }
        say(problems, api.problemOf(error), true);
      }
      return;
    }
    if (!values.name.trim()) {
      showProblems(form, problems, ['Give the person a name.']);
      return;
    }
    if (!values.email.trim() && editing.email) {
      showProblems(form, problems, ['An email can be changed here but not removed.']);
      return;
    }
    if (values.email && values.email.trim() !== (editing.email || '') && !api.EMAIL.test(values.email)) {
      showProblems(form, problems, ['The email is not an email address.']);
      return;
    }
    clearProblems(form, problems);
    try {
      await api.updateUser(backends, editing.uid, values);
      if (values.role && values.role !== editing.role && editing.uid !== me.uid) {
        await api.changeRole(backends, editing.uid, values.role);
      }
      dialog.close();
      say(message, `Saved ${editing.uid}.`);
      await load();
    } catch (error) {
      say(problems, api.problemOf(error), true);
    }
  });
  load();
}
