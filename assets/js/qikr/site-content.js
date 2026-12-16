// Site text an Admin changed on the admin page (/admin), from Flask's GET /api/site-content.
// The page keeps its own words (from _data/qikr.yml); each element marked data-qikr-content="<key>"
// shows the saved text for its key instead, when there is one. The text goes in with textContent, so
// it is always plain text, never HTML. If Flask can't be reached, the page simply keeps its own words.
import { Backend } from '../login/backend.js';

// Puts {key: text} into the elements of root marked with those keys. Returns how many it changed.
export function applySiteContent(root, content) {
  if (!content || typeof content !== 'object') return 0;
  let changed = 0;
  root.querySelectorAll('[data-qikr-content]').forEach((element) => {
    const text = content[element.dataset.qikrContent];
    if (typeof text === 'string' && text) {
      element.textContent = text;
      changed += 1;
    }
  });
  return changed;
}

export async function loadSiteContent(backend) {
  const answer = await backend.request('/api/site-content');
  return answer && typeof answer === 'object' ? answer : { content: {}, fields: {} };
}

// The site's Flask backend, from assets/js/api/config.js (built by Jekyll, so it is read only in a page).
async function siteFlask() {
  const { pythonURI, fetchOptions } = await import('../api/config.js');
  return new Backend(pythonURI, fetchOptions);
}

export async function showSiteContent(root, backend) {
  try {
    const { content } = await loadSiteContent(backend || await siteFlask());
    return applySiteContent(root, content);
  } catch {
    return 0; // the page's own words stay
  }
}
