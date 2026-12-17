// "Who's visiting?" on the home page (_includes/qikr/visitor.html). On the first visit a quiet dialog asks who
// is visiting; the choice reorders the home page's own sections and highlights the matching role card. A
// "Viewing as" line changes it later. Only the choice is stored, in localStorage, and nothing is sent anywhere.
// Without JavaScript, with a #link into the page, or with storage blocked, nobody is asked and the page keeps
// its usual order.

export const STORAGE_KEY = 'qikr-visitor';
export const SKIPPED = 'skip';

// localStorage behind try/catch (as ThemeDecorStore in user-preferences.js does). `works` is false when it can't
// be written, as in some private windows: then the dialog never opens by itself, since it could not remember.
export function visitorStorage(win = globalThis) {
  try {
    const store = win.localStorage;
    const probe = `${STORAGE_KEY}-probe`;
    store.setItem(probe, '1');
    store.removeItem(probe);
    return {
      works: true,
      read() { try { return store.getItem(STORAGE_KEY); } catch { return null; } },
      save(value) { try { store.setItem(STORAGE_KEY, value); return true; } catch { return false; } },
    };
  } catch {
    return { works: false, read: () => null, save: () => false };
  }
}

// The section keys in their new order: the visitor's list first, then the rest in their usual order.
export function sectionOrder(usual, order) {
  const first = (order || []).filter((key, i, all) => usual.includes(key) && all.indexOf(key) === i);
  return [...first, ...usual.filter((key) => !first.includes(key))];
}

export function findAudience(config, id) {
  return (config.audiences || []).find((audience) => audience.id === id) || null;
}

// Crawlers and automated browsers start every visit with empty storage; asking them would put a dialog over
// the page they are reading.
export const ROBOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|lighthouse|inspectiontool/i;

// Ask only a person, on a first visit that storage can remember, and not when a #link points into the page.
export function shouldAsk({ stored, storageWorks, hash, robot = false }) {
  return storageWorks && !stored && !hash && !robot;
}

export function startVisitor(root, { contentReady, win = window } = {}) {
  const doc = root && root.ownerDocument;
  const template = doc && doc.getElementById('qikr-visitor-template');
  const bar = doc && doc.getElementById('qikr-visitor-bar');
  const data = doc && doc.getElementById('qikr-visitor-data');
  if (!template || !bar || !data) return null;
  const config = JSON.parse(data.textContent);
  const storage = visitorStorage(win);

  const footer = root.querySelector(':scope > .qikr-home__footer');
  const sections = new Map([...root.querySelectorAll(':scope > [data-qikr-section]')].map((el) => [el.dataset.qikrSection, el]));
  const usual = [...sections.keys()];
  const cards = root.querySelector('[data-qikr-role]')?.parentElement;
  const usualCards = cards ? [...cards.children] : [];
  let current = null; // the audience now shown, or null for the usual page

  function apply(audience) {
    current = audience && audience.order ? audience : null;
    for (const key of sectionOrder(usual, current && current.order)) root.insertBefore(sections.get(key), footer);
    if (cards) {
      const lead = current && usualCards.find((card) => card.dataset.qikrRole === current.highlight);
      for (const card of lead ? [lead, ...usualCards.filter((c) => c !== lead)] : usualCards) {
        card.classList.toggle('qikr-home__card--tint', card === lead);
        cards.append(card);
      }
    }
    showBar(audience);
  }

  // For the "Start with" links: scroll to a section (scroll-margin-top keeps the heading off the screen's edge)
  // and move focus to its heading, without adding a #link, which on a reload would show the usual page instead. scrollIntoView keeps
  // the site's own scroll behavior, as the #link itself would.
  function goTo(heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
    (heading.closest('[data-qikr-section]') || heading).scrollIntoView();
  }

  // The line names the choice and links to the first two sections, by their own headings.
  function showBar(audience) {
    bar.querySelector('[data-visitor-label]').textContent = audience ? audience.short : config.everyone;
    const start = bar.querySelector('[data-visitor-start]');
    const links = bar.querySelector('[data-visitor-links]');
    links.replaceChildren();
    for (const key of current ? current.order.slice(0, 2) : []) {
      const heading = sections.get(key)?.querySelector('h2[id]');
      if (!heading) continue;
      if (links.childElementCount) links.append(' · ');
      const link = doc.createElement('a');
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent.trim();
      link.addEventListener('click', (event) => {
        event.preventDefault();
        goTo(heading);
      });
      links.append(link);
    }
    start.hidden = !links.childElementCount;
    bar.hidden = false;
  }

  // The brief "loading" step: the page is rearranged at once and drawn dimmed, then fades back from the next
  // frame. There is no added wait; with reduced motion the CSS drops the fade.
  // The rearranged sections all sit below the hero, which fills most screens, so after a pick the page also
  // moves down to the first of them: without that the pick looked like it did nothing until the page was
  // scrolled.
  function tune(audience) {
    if ((audience && audience.order ? audience : null) === current) return showBar(audience);
    if (doc.hidden) return showPick(audience); // nobody sees a fade in a hidden tab, and its frames are paused
    root.classList.add('qikr-home--tuning');
    root.setAttribute('aria-busy', 'true');
    showPick(audience);
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => {
      root.classList.remove('qikr-home--tuning');
      root.removeAttribute('aria-busy');
    }));
  }

  function showPick(audience) {
    apply(audience);
    const heading = current && sections.get(current.order[0])?.querySelector('h2[id]');
    if (heading) glideTo(heading);
  }

  // After a pick the page glides down until the first section sits about two fifths of the way down the screen.
  // The end of the hero (its button and badges) stays in view above it, so it reads as moving down the same page
  // rather than a jump to somewhere else. With reduced motion, or in a hidden tab, it moves there at once.
  function glideTo(heading) {
    const section = heading.closest('[data-qikr-section]') || heading;
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
    const top = Math.max(0, section.getBoundingClientRect().top + win.scrollY - win.innerHeight * 0.4);
    const still = doc.hidden || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    win.scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
  }

  function ask() {
    const opener = doc.activeElement;
    const dialog = template.content.firstElementChild.cloneNode(true);
    const combo = dialog.querySelector('[role="combobox"]');
    const list = dialog.querySelector('[role="listbox"]');
    const options = [...list.querySelectorAll('[role="option"]')];
    let active = -1;

    function mark(index) {
      active = Math.max(0, Math.min(options.length - 1, index));
      options.forEach((option, i) => option.setAttribute('aria-selected', String(i === active)));
      combo.setAttribute('aria-activedescendant', options[active].id);
    }
    function openList() {
      list.hidden = false;
      combo.setAttribute('aria-expanded', 'true');
      mark(Math.max(0, options.findIndex((o) => current && o.dataset.visitorId === current.id)));
    }
    function closeList() {
      list.hidden = true;
      combo.setAttribute('aria-expanded', 'false');
      combo.removeAttribute('aria-activedescendant');
    }
    // A pick is saved and shown. Dismissing keeps the page as it was (see done).
    let picked = false;
    function finish(id) {
      const audience = id === SKIPPED ? null : findAudience(config, id);
      picked = Boolean(audience);
      dialog.close();
      done();
      if (audience) {
        storage.save(audience.id);
        tune(audience);
      }
    }

    combo.addEventListener('click', () => (list.hidden ? openList() : closeList()));
    combo.addEventListener('keydown', (event) => {
      const open = !list.hidden;
      const keys = {
        ArrowDown: () => (open ? mark(active + 1) : openList()),
        ArrowUp: () => (open ? mark(active - 1) : openList()),
        Home: () => open && mark(0),
        End: () => open && mark(options.length - 1),
        Enter: () => (open ? finish(options[active].dataset.visitorId) : openList()),
        ' ': () => (open ? finish(options[active].dataset.visitorId) : openList()),
      };
      if (keys[event.key]) {
        event.preventDefault();
        keys[event.key]();
      } else if (event.key === 'Tab' && open) {
        closeList();
      } else if (open && event.key.length === 1) {
        // type a letter to jump to the next choice that starts with it ("s" for "A student")
        const letter = event.key.toLowerCase();
        const starts = (o) => o.textContent.trim().toLowerCase().replace(/^an? /, '').startsWith(letter);
        const next = options.findIndex((o, i) => i > active && starts(o));
        const first = options.findIndex(starts);
        if (next >= 0 || first >= 0) mark(next >= 0 ? next : first);
      }
    });
    // a button also clicks on Space's keyup; the keydown above already acted
    combo.addEventListener('keyup', (event) => { if (event.key === ' ') event.preventDefault(); });
    options.forEach((option, i) => {
      option.addEventListener('click', () => finish(option.dataset.visitorId));
      option.addEventListener('pointermove', () => i !== active && mark(i)); // one highlighted row, not two
    });
    dialog.querySelector('[data-visitor-skip]').addEventListener('click', () => finish(SKIPPED));
    // Esc closes the list first, then the dialog (as a skip)
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      if (!list.hidden) closeList();
      else finish(SKIPPED);
    });
    // a click on the backdrop, outside the card, is a skip too
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) finish(SKIPPED);
    });
    // Remove the dialog and hand focus back to whatever opened it (the "Change" button), once.
    // A close without a pick (Skip, Esc, a click outside, a phone's back gesture) is remembered as a skip, but
    // only when there is no choice yet.
    function done() {
      if (!dialog.isConnected) return;
      if (!picked && !storage.read()) storage.save(SKIPPED);
      dialog.remove();
      if (opener && opener !== doc.body && opener.isConnected) opener.focus();
    }
    dialog.addEventListener('close', done);

    if (current) combo.querySelector('[data-visitor-value]').textContent = findAudience(config, current.id).label;
    doc.body.append(dialog);
    dialog.showModal();
    combo.focus();
  }

  bar.querySelector('[data-visitor-change]').addEventListener('click', ask);
  // the headings can change once the saved site text arrives; keep the links' words in step
  if (contentReady && typeof contentReady.then === 'function') contentReady.then(() => showBar(current), () => {});

  const stored = storage.read();
  const hash = win.location.hash;
  const audience = stored && stored !== SKIPPED ? findAudience(config, stored) : null;
  if (audience && !hash) {
    // a reload part way down: keep the section that was at the top in view after the reorder
    const anchor = win.scrollY > 0 ? [...root.children].find((el) => el.getBoundingClientRect().bottom > 0) : null;
    const before = anchor && anchor.getBoundingClientRect().top;
    apply(audience);
    if (anchor) win.scrollBy(0, anchor.getBoundingClientRect().top - before);
  } else {
    showBar(null);
  }
  const nav = win.navigator || {};
  const robot = Boolean(nav.webdriver) || ROBOT.test(nav.userAgent || '');
  if (shouldAsk({ stored, storageWorks: storage.works, hash, robot })) ask();
  return { apply, ask, get current() { return current; } };
}
