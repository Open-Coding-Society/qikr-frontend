// The requests the admin page (/admin) makes, on the routes the backends already have. Each one is
// checked on the server by that backend's own role rules; the page's admin check only decides what it shows.
//
//   Site text  Flask  GET/PUT /api/site-content                        (PUT: Admin)
//   Events     Flask  GET /api/event?mine=true, POST/PUT/DELETE /api/event, PUT /api/event/status
//                                                                       (staff; delete only a draft nobody joined)
//   Calendar   Spring GET /api/calendar/public/events (the main events, as visitors see them), POST /api/calendar/admin/events,
//                     PUT/DELETE /api/calendar/admin/events/{id}         (writes: ROLE_ADMIN; shared entries only)
//   Users      Flask  GET /api/user?page, POST /api/user/admin-create, POST /api/user/{uid}/role,
//                     POST /api/user/{uid}/verify, POST /api/user/{uid}/deactivate, PUT /api/user,
//                     DELETE /api/user                                  (staff; delete Admin only; the last
//                                                                        active Admin or Teacher is kept)
// Every function takes { flask, spring } from login/backend.js's createBackends and rejects with its BackendError.

export const EVENT_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const UID = /^[A-Za-z0-9_.-]{2,40}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The message a backend sent with a refusal, or a plain one naming the request.
export function problemOf(error) {
  const body = error && error.body;
  if (body && typeof body === 'object') {
    if (typeof body.message === 'string' && body.message) return body.message;
    if (typeof body.error === 'string' && body.error) return body.error;
  }
  if (typeof body === 'string' && body.trim() && body.length < 300) return body.trim();
  if (error && error.status === 401) return 'Sign in again: your session has ended.';
  if (error && error.status === 403) return 'Your account is not allowed to do that.';
  if (error && error.status === 0) return 'The server could not be reached.';
  return (error && error.message) || 'Something went wrong.';
}

// Who is signed in to Flask, and whether the admin page is for them.
export async function whoAmI({ flask }) {
  const me = await flask.request('/api/id');
  return { uid: me.uid, name: me.name, role: me.role, isAdmin: me.is_admin === true };
}

/* ---------- Site text ---------- */

export function loadContent({ flask }) {
  return flask.request('/api/site-content');
}

// The Site text form's values as saved text: a box left at the page's own words (own) is no saved text, so it
// goes back to, or stays, the page's words.
export function editedContent(values, own) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value).trim() === String(own[key] || '').trim() ? '' : value]));
}

// Only the keys whose text differs from what is saved are sent; an empty text goes back to the page's words.
export function contentChanges(saved, edited) {
  const changes = {};
  Object.entries(edited).forEach(([key, value]) => {
    const text = String(value ?? '').trim();
    if (text !== (saved[key] || '')) changes[key] = text;
  });
  return changes;
}

export function saveContent({ flask }, changes) {
  return flask.request('/api/site-content', { method: 'PUT', body: { content: changes } });
}

/* ---------- Events (Flask Event Service) ---------- */

// original is the event being edited (null for a new one): an all-day event, which has no start time, may stay one.
export function checkEvent(form, original = null) {
  const problems = [];
  const allDay = Boolean(original && !original.start_time);
  if (!form.title.trim()) problems.push('Give the event a title.');
  if (!EVENT_SLUG.test(form.slug)) problems.push('The page name may use lowercase letters, numbers and dashes, such as spring-workshop.');
  if (!DATE.test(form.date)) problems.push('Pick a date.');
  if (!(allDay && !form.start_time) && !TIME.test(form.start_time)) problems.push('Pick a start time.');
  if (form.end_time && !TIME.test(form.end_time)) problems.push('The end time is not a time.');
  if (form.end_time && TIME.test(form.start_time) && form.end_time <= form.start_time) problems.push('The end time must be after the start time.');
  return problems;
}

export function eventBody(form) {
  const body = {
    title: form.title.trim(),
    date: form.date,
    start_time: form.start_time,
    end_time: form.end_time || null,
    description: form.description.trim() || null,
  };
  if (form.location.trim()) body.location = { name: form.location.trim() };
  else body.location = null;
  return body;
}

export async function listEvents({ flask }) {
  const answer = await flask.request('/api/event?mine=true');
  return (answer && answer.events) || [];
}

export function createEvent({ flask }, form) {
  return flask.request('/api/event', { method: 'POST', body: { page_path: `/events/${form.slug}/`, ...eventBody(form) } });
}

// Only what the form changed: the Event Service replaces a whole field, so an unchanged location keeps the address
// and link the Event Builder may have set, and a changed name keeps them too.
export function eventChanges(original, form) {
  const next = eventBody(form);
  const changes = {};
  ['title', 'date', 'start_time', 'end_time', 'description'].forEach((key) => {
    if ((next[key] || null) !== (original[key] || null)) changes[key] = next[key];
  });
  const name = form.location.trim();
  const before = original.location && typeof original.location === 'object' ? original.location : null;
  if (name !== ((before && before.name) || '')) changes.location = name ? { ...(before || {}), name } : null;
  return changes;
}

export function updateEvent({ flask }, original, form) {
  return flask.request('/api/event', { method: 'PUT', body: { id: original.id, ...eventChanges(original, form) } });
}

export function setEventStatus({ flask }, id, status) {
  return flask.request('/api/event/status', { method: 'PUT', body: { id, status } });
}

export function deleteEvent({ flask }, id) {
  return flask.request('/api/event', { method: 'DELETE', body: { id } });
}

/* ---------- Calendar (Spring) ---------- */

export function checkCalendarEntry(form) {
  const problems = [];
  if (!form.title.trim()) problems.push('Give the entry a title.');
  if (!DATE.test(form.date)) problems.push('Pick a date.');
  if (!form.description.trim()) problems.push('Add a description.');
  if (!form.period.trim()) problems.push('Give the period or group, such as Personal.');
  return problems;
}

// Spring refuses a second shared entry with the same title and date (409); the page says so before sending.
export function sameCalendarEntry(entries, form) {
  const title = form.title.trim().toLowerCase();
  return entries.find((entry) => !entry.individual && entry.date === form.date && String(entry.title || '').trim().toLowerCase() === title) || null;
}

// Spring keeps its own roles: an Admin made on this page is not an Admin there until Spring's role page says so.
export function calendarProblem(error) {
  if (error && error.status === 403) return 'Only an account with the Admin role on the Spring backend can change shared calendar entries.';
  return problemOf(error);
}

export async function listCalendar({ spring }) {
  const answer = await spring.request('/api/calendar/public/events');
  return Array.isArray(answer) ? answer : [];
}

export function createCalendarEntry({ spring }, form) {
  // the admin routes always make a shared entry (one every signed-in account sees)
  return spring.request('/api/calendar/admin/events', {
    method: 'POST',
    body: { title: form.title.trim(), description: form.description.trim(), date: form.date, period: form.period.trim() },
  });
}

export function updateCalendarEntry({ spring }, id, form) {
  return spring.request(`/api/calendar/admin/events/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: { newTitle: form.title.trim(), description: form.description.trim(), date: form.date, period: form.period.trim() },
  });
}

export function deleteCalendarEntry({ spring }, id) {
  return spring.request(`/api/calendar/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* ---------- Users (Flask) ---------- */

export function checkNewUser(form) {
  const problems = [];
  if (!form.name.trim()) problems.push('Give the person a name.');
  if (!UID.test(form.uid)) problems.push('The user ID may use 2 to 40 letters, numbers, dots, dashes and underscores.');
  if (form.email && !EMAIL.test(form.email)) problems.push('The email is not an email address.');
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[`~!@#$%^&*()]).{8,}$/.test(form.password)) {
    problems.push('The password needs 8 or more characters with an uppercase letter, a lowercase letter, a number and one of ` ~ ! @ # $ % ^ & * ( ).');
  }
  return problems;
}

export async function listUsers({ flask }, page = 1, perPage = 50) {
  const answer = await flask.request(`/api/user?page=${page}&per_page=${perPage}`);
  if (Array.isArray(answer)) return { users: answer, pagination: null };
  return { users: (answer && answer.users) || [], pagination: (answer && answer.pagination) || null };
}

// A new account: Flask makes it (inactive, hashed password) as a staff-created type, the chosen role is set
// through the role route and its checks, and the account is verified so it can sign in. Spring gets the same
// account best effort, as sign-up does, so the person can use the Spring parts of the site.
export async function createUser({ flask, spring }, form) {
  const account = { accountType: 'mentor', name: form.name.trim(), uid: form.uid, password: form.password };
  if (form.email) account.email = form.email.trim();
  let user = await flask.request('/api/user/admin-create', { method: 'POST', body: account });
  // After this the account exists: a later step that fails says so, so the Admin finishes it from the list
  // instead of trying again and getting "duplicate".
  try {
    if (form.role && form.role !== user.role) {
      user = await flask.request(`/api/user/${encodeURIComponent(form.uid)}/role`, { method: 'POST', body: { role: form.role } });
    }
    user = await flask.request(`/api/user/${encodeURIComponent(form.uid)}/verify`, { method: 'POST', body: {} });
  } catch (error) {
    error.partial = { uid: form.uid, role: user.role, active: Boolean(user.active) };
    throw error;
  }
  let springProblem = null;
  if (spring) {
    try {
      await spring.request('/api/person/create', {
        method: 'POST',
        body: { uid: form.uid, name: form.name.trim(), email: form.email ? form.email.trim() : '', password: form.password },
      });
    } catch (error) {
      springProblem = problemOf(error);
    }
  }
  return { user, springProblem };
}

export function updateUser({ flask }, uid, form) {
  const body = { uid, name: form.name.trim() };
  if (form.email !== undefined) body.email = form.email.trim();
  return flask.request('/api/user', { method: 'PUT', body });
}

export function changeRole({ flask }, uid, role) {
  return flask.request(`/api/user/${encodeURIComponent(uid)}/role`, { method: 'POST', body: { role } });
}

export function activateUser({ flask }, uid) {
  return flask.request(`/api/user/${encodeURIComponent(uid)}/verify`, { method: 'POST', body: {} });
}

export function deactivateUser({ flask }, uid) {
  return flask.request(`/api/user/${encodeURIComponent(uid)}/deactivate`, { method: 'POST', body: {} });
}

export function deleteUser({ flask }, uid) {
  return flask.request('/api/user', { method: 'DELETE', body: { uid } });
}
