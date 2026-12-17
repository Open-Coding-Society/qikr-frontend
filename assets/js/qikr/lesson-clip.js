// "See our lessons in action" on the home page (_includes/qikr/home.html). The clip is an animated WebP; this adds
// the button that pauses it (by showing its still frame) and plays it again, since moving content longer than five
// seconds needs a way to stop it (WCAG 2.2.2). With reduced motion the <picture> already shows the still frame,
// even without JavaScript, and the button offers to play it. Without JavaScript the button stays hidden.

export function startsStill(win = globalThis) {
  return Boolean(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// The picture's source and image for a state: the clip while playing, the still frame while paused.
export function clipState(playing, { clip, still, pause, play }) {
  return { src: playing ? clip : still, label: playing ? pause : play };
}

export function startLessonClip(figure, { win = window } = {}) {
  const img = figure && figure.querySelector('img[data-clip][data-still]');
  const button = figure && figure.querySelector('[data-lesson-toggle]');
  if (!img || !button) return null;
  const source = figure.querySelector('source');
  const words = { clip: img.dataset.clip, still: img.dataset.still, pause: button.dataset.pause, play: button.dataset.play };
  let playing = !startsStill(win);

  function show() {
    const { src, label } = clipState(playing, words);
    if (source) source.srcset = src; // the reduced-motion source wins over img.src, so both change together
    img.src = src;
    button.textContent = label;
  }

  button.addEventListener('click', () => {
    playing = !playing;
    show();
  });
  button.textContent = clipState(playing, words).label;
  button.hidden = false;
  return { get playing() { return playing; } };
}
