// 0.8.5 Performance and debug overlay: frames per second, frame times, and how long the picture takes to
// answer a key press (key press to the next drawn frame), measured in the interface itself. Game Mode turns
// on the FPS view (G); Developer Mode adds a debug view with the route, open panels, the focused control,
// memory, and the page's size.

export const overlayKey = 'control-os.overlay.v1';
export const overlayModes = Object.freeze({ off: 'Off', fps: 'FPS & latency', debug: 'Debug' });

// Frame statistics from requestAnimationFrame timestamps (ms).
export function frameStats(times) {
  if (times.length < 2) return { fps: 0, average: 0, worst: 0 };
  const deltas = times.slice(1).map((time, index) => time - times[index]);
  const span = times.at(-1) - times[0];
  return {
    fps: Math.round((deltas.length * 1000) / span),
    average: Math.round((span / deltas.length) * 10) / 10,
    worst: Math.round(Math.max(...deltas) * 10) / 10,
  };
}

export function readOverlayMode(storage = globalThis.localStorage) {
  try {
    const value = storage?.getItem(overlayKey);
    return Object.hasOwn(overlayModes, value) ? value : 'off';
  } catch {
    return 'off';
  }
}

export function createStatsOverlay({ debugInfo = () => ({}) } = {}) {
  let mode = 'off';
  let node = null;
  let frame = 0;
  let times = [];
  let latency = null;
  let lastPaint = 0;

  const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function onKey(event) {
    const pressed = event.timeStamp;
    requestAnimationFrame(() => { latency = Math.round((performance.now() - pressed) * 10) / 10; });
  }

  function paint() {
    const stats = frameStats(times);
    const lines = [['FPS', stats.fps], ['Frame', `${stats.average} ms avg · ${stats.worst} ms worst`],
      ['Input → frame', latency === null ? 'press a key' : `${latency} ms`]];
    if (mode === 'debug') {
      const info = debugInfo();
      const memory = performance.memory ? `${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB heap` : 'n/a';
      lines.push(['Route', info.route ?? '—'], ['Panels', info.overlays ?? '—'], ['Focus', info.focus ?? '—'],
        ['Memory', memory], ['DOM', `${document.getElementsByTagName('*').length} elements`], ['Bridge', info.bridge ?? '—']);
    }
    node.innerHTML = lines.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('');
  }

  function tick(now) {
    times.push(now);
    while (times.length > 2 && now - times[0] > 1000) times.shift();
    if (now - lastPaint > 250) { paint(); lastPaint = now; }
    frame = requestAnimationFrame(tick);
  }

  function set(next) {
    mode = Object.hasOwn(overlayModes, next) ? next : 'off';
    try { globalThis.localStorage?.setItem(overlayKey, mode); } catch { /* private mode */ }
    if (mode === 'off') {
      cancelAnimationFrame(frame);
      frame = 0;
      node?.remove();
      node = null;
      removeEventListener('keydown', onKey, true);
      return mode;
    }
    if (!node) {
      node = document.createElement('dl');
      node.className = 'stats-overlay';
      node.setAttribute('aria-hidden', 'true');
      document.body.append(node);
      addEventListener('keydown', onKey, true);
      times = [];
      frame = requestAnimationFrame(tick);
    }
    node.dataset.mode = mode;
    return mode;
  }

  return {
    set,
    mode: () => mode,
    toggle: (preferred = 'fps') => set(mode === 'off' ? preferred : 'off'),
    restore: () => set(readOverlayMode()),
  };
}
