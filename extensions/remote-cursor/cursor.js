// Conake Control (Control OS) — © 2026 Conake Studios. All rights reserved.
// Remote cursor for web pages (0.7.1).
//
// A TV-style pointer driven by the remote:
//   Arrow keys        move the cursor; it speeds up while a key is held
//   OK / Enter        click under the cursor
//   Hold OK           Scroll mode: the cursor becomes a scroll icon with a SCROLL badge and the
//                     arrows scroll the page (faster while held). OK or Back leaves Scroll mode.
//   Back              browser back (Escape, Backspace, BrowserBack); closes the window when there is no history
//   Menu or C         turn the cursor off and on, for sites that use the arrow keys themselves
//
// The same file runs as the content script of the Control OS remote-cursor extension (loaded with
// --load-extension by scripts/control-launch.sh and scripts/control-browse.sh) and as a plain page
// script on ui/cursor-test.html. Settings come from window.__controlCursorConfig (config.js, written
// by the launch scripts from Settings › Remote) and can be changed with window.controlCursor.configure().
(() => {
  if (window.top !== window) return;
  // At document_start the page may not have its <html> element yet; start as soon as it does.
  if (document.documentElement) start();
  else {
    new MutationObserver((_, observer) => {
      if (!document.documentElement) return;
      observer.disconnect();
      start();
    }).observe(document, { childList: true });
  }

function start() {
  const root = document.documentElement;
  if (root.hasAttribute('data-control-cursor')) return;
  root.setAttribute('data-control-cursor', 'on');

  const speeds = { slow: 520, normal: 860, fast: 1300 }; // pixels a second before acceleration
  const defaults = { enabled: true, speed: 'normal', hold: 600, motion: 'full' };
  const config = { ...defaults };
  const BACK = new Set(['Escape', 'Backspace', 'BrowserBack', 'GoBack']);
  const OK = new Set(['Enter', 'NumpadEnter', 'Select']);
  const TOGGLE = new Set(['ContextMenu', 'c', 'C']);
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  const state = {
    on: true,
    scroll: false,
    x: null, // centred the first time the cursor is drawn, once the window has a size
    y: null,
    held: new Map(), // arrow key -> time it went down
    okDown: 0,
    okTimer: 0,
    okConsumed: false,
    frame: 0,
    last: 0,
    hoverAt: 0,
    hoverTarget: null,
  };

  function configure(values = {}) {
    if (typeof values.enabled === 'boolean') config.enabled = values.enabled;
    if (Object.hasOwn(speeds, values.speed)) config.speed = values.speed;
    if (Number.isFinite(values.hold)) config.hold = Math.round(Math.max(300, Math.min(1500, values.hold)));
    if (['full', 'reduced', 'off'].includes(values.motion)) config.motion = values.motion;
    if (host) host.dataset.motion = motion();
    return { ...config };
  }

  function motion() {
    if (config.motion === 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced';
    return config.motion;
  }

  // Overlay: a closed shadow root keeps page styles out and our styles in.
  const host = document.createElement('control-cursor');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;contain:strict;';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>
    :host { --accent: #38e1ff; }
    .cursor { position: fixed; left: 0; top: 0; width: 44px; height: 44px; will-change: transform; transform-origin: 0 0;
      filter: drop-shadow(0 2px 3px rgba(0,0,0,.75)) drop-shadow(0 0 6px rgba(56,225,255,.55)); }
    .cursor svg { position: absolute; inset: 0; width: 44px; height: 44px; overflow: visible; }
    .pointer { transform-origin: 3px 3px; transition: transform .12s ease-out, opacity .12s; }
    .scroller { opacity: 0; transform: scale(.6); transform-origin: 22px 22px; transition: transform .16s ease-out, opacity .16s; }
    .cursor.scroll .pointer { opacity: 0; transform: scale(.6); }
    .cursor.scroll .scroller { opacity: 1; transform: none; }
    .cursor.press .pointer { transform: scale(.82); }
    .badge { position: absolute; left: 36px; top: 34px; padding: 2px 6px 2px 7px; font: 800 11px/14px "Inter", "Segoe UI", Ubuntu, Arial, sans-serif;
      letter-spacing: .14em; color: #021219; background: var(--accent); opacity: 0; transform: translateY(-4px);
      clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);
      transition: opacity .16s, transform .16s; white-space: nowrap; }
    .cursor.scroll .badge { opacity: 1; transform: none; }
    .ring { position: absolute; left: -16px; top: -16px; width: 32px; height: 32px; border: 2px solid var(--accent); border-radius: 50%;
      opacity: 0; transform: scale(.3); }
    .ring.go { animation: ring .34s ease-out; }
    @keyframes ring { from { opacity: .95; transform: scale(.3); } to { opacity: 0; transform: scale(1.5); } }
    .cursor.scroll.pulse .scroller { animation: pulse 1.6s ease-in-out infinite; }
    @keyframes pulse { 50% { transform: scale(1.08); } }
    .toast { position: fixed; left: 50%; bottom: 7vh; transform: translate(-50%, 12px); opacity: 0; max-width: 80vw;
      padding: 14px 24px 14px 20px; display: flex; gap: 12px; align-items: center;
      font: 600 20px/1.3 "Inter", "Segoe UI", Ubuntu, Arial, sans-serif; color: #eaf6ff;
      background: linear-gradient(180deg, rgba(14,24,38,.96), rgba(6,11,19,.96));
      box-shadow: inset 0 0 0 1px rgba(56,225,255,.45), inset 0 -3px 0 var(--accent), 0 12px 40px rgba(0,0,0,.6);
      clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px);
      transition: opacity .2s, transform .2s; }
    .toast.show { opacity: 1; transform: translate(-50%, 0); }
    .toast b { color: var(--accent); font-weight: 800; }
    .toast i { width: 10px; height: 10px; flex: none; background: var(--accent); clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
    :host([data-motion="reduced"]) .pointer, :host([data-motion="reduced"]) .scroller, :host([data-motion="reduced"]) .badge,
    :host([data-motion="reduced"]) .toast { transition-duration: .06s; }
    :host([data-motion="reduced"]) .ring.go, :host([data-motion="reduced"]) .cursor.scroll.pulse .scroller { animation: none; }
    :host([data-motion="off"]) * { transition: none !important; animation: none !important; }
    .hidden { display: none; }
  </style>
  <div class="cursor" part="cursor">
    <span class="ring"></span>
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <g class="pointer">
        <path d="M3 3 L3 31 L10.4 24.4 L15.4 35.6 L21.2 33 L16.3 22 L26 21.6 Z" fill="#ffffff" stroke="#38e1ff" stroke-width="2.4" stroke-linejoin="round"/>
      </g>
      <g class="scroller">
        <circle cx="22" cy="22" r="15" fill="#ffffff" stroke="#38e1ff" stroke-width="2.6"/>
        <path d="M22 9.5 L27 15.5 H17 Z M22 34.5 L17 28.5 H27 Z M9.5 22 L15.5 17 V27 Z M34.5 22 L28.5 27 V17 Z" fill="#04121a"/>
        <circle cx="22" cy="22" r="2.6" fill="#38e1ff"/>
      </g>
    </svg>
    <span class="badge">SCROLL</span>
  </div>
  <div class="toast" role="status"><i></i><span></span></div>`;
  const cursor = shadow.querySelector('.cursor');
  const ring = shadow.querySelector('.ring');
  const toastBox = shadow.querySelector('.toast');
  const toastText = toastBox.querySelector('span');
  let toastTimer = 0;

  function mount() {
    if (!host.isConnected) (document.body || root).appendChild(host);
    if (state.x === null) place();
  }

  function place() {
    if (state.x === null || state.y === null) {
      if (!innerWidth || !innerHeight) return;
      state.x = Math.round(innerWidth / 2);
      state.y = Math.round(innerHeight / 2);
    }
    // The pointer's tip is the hot spot; the scroll icon is centred on it. The cursor grows with the
    // screen so it reads from the couch: 44 px at 1280 wide, about 58 px at 1920, at most 76 px.
    const scale = Math.max(1, Math.min(1.75, innerWidth / 1460));
    const offset = (state.scroll ? 22 : 3) * scale;
    cursor.style.transform = `translate3d(${state.x - offset}px, ${state.y - offset}px, 0) scale(${scale.toFixed(3)})`;
  }

  function render() {
    cursor.classList.toggle('hidden', !state.on || !config.enabled);
    cursor.classList.toggle('scroll', state.scroll);
    cursor.classList.toggle('pulse', state.scroll && motion() === 'full');
    host.dataset.motion = motion();
    place();
  }

  function toast(html, ms = 2600) {
    mount();
    toastText.innerHTML = html;
    toastBox.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBox.classList.remove('show'), ms);
  }

  function clamp() {
    if (state.x === null || state.y === null) place();
    state.x = Math.max(0, Math.min(innerWidth - 1, state.x));
    state.y = Math.max(0, Math.min(innerHeight - 1, state.y));
  }

  // What is under the hot spot, looking through open shadow roots; our own overlay never takes clicks.
  function targetAt(x, y) {
    let element = document.elementFromPoint(x, y);
    while (element?.shadowRoot) {
      const inner = element.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === element) break;
      element = inner;
    }
    return element;
  }

  function mouse(type, target, extra = {}) {
    const init = { bubbles: true, cancelable: true, composed: true, view: window, clientX: state.x, clientY: state.y,
      screenX: state.x + screenX, screenY: state.y + screenY, button: 0, buttons: type.endsWith('down') ? 1 : 0, ...extra };
    const Pointer = type.startsWith('pointer') && typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const event = new Pointer(type, Pointer === PointerEvent ? { pointerId: 1, pointerType: 'mouse', isPrimary: true, ...init } : init);
    return target.dispatchEvent(event);
  }

  function hover(now) {
    if (now - state.hoverAt < 60) return;
    state.hoverAt = now;
    const target = targetAt(state.x, state.y);
    if (!target) return;
    if (target !== state.hoverTarget) {
      if (state.hoverTarget?.isConnected) {
        mouse('pointerout', state.hoverTarget, { relatedTarget: target });
        mouse('mouseout', state.hoverTarget, { relatedTarget: target });
        mouse('mouseleave', state.hoverTarget, { bubbles: false, relatedTarget: target });
      }
      mouse('pointerover', target);
      mouse('mouseover', target);
      mouse('mouseenter', target, { bubbles: false });
      state.hoverTarget = target;
    }
    mouse('pointermove', target);
    mouse('mousemove', target);
  }

  const editable = (element) => Boolean(element && (element.isContentEditable
    || element.tagName === 'TEXTAREA' || element.tagName === 'SELECT'
    || (element.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|range|color|file|image)$/i.test(element.type))));

  function click() {
    const target = targetAt(state.x, state.y);
    if (motion() !== 'off') {
      ring.classList.remove('go');
      void ring.offsetWidth; // restart the ripple
      ring.classList.add('go');
    }
    cursor.classList.add('press');
    setTimeout(() => cursor.classList.remove('press'), 110);
    if (!target) return;
    mouse('pointerdown', target);
    const allowed = mouse('mousedown', target);
    const focusable = target.closest?.('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"], iframe');
    if (allowed && focusable && typeof focusable.focus === 'function') focusable.focus({ preventScroll: true });
    mouse('pointerup', target);
    mouse('mouseup', target);
    mouse('click', target, { detail: 1 });
    if (target.tagName === 'IFRAME') toast('This frame is from another site: use its own buttons with the arrow keys, or press <b>Menu</b> to hand them the remote.');
  }

  // The element that scrolls under the cursor: the nearest scrollable ancestor, else the page.
  function scroller(dx, dy) {
    for (let node = targetAt(state.x, state.y); node && node !== document.body && node !== root; node = node.parentElement) {
      const style = getComputedStyle(node);
      const canY = dy && /(auto|scroll|overlay)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
      const canX = dx && /(auto|scroll|overlay)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1;
      if (canY || canX) {
        const atEnd = (dy > 0 && node.scrollTop + node.clientHeight >= node.scrollHeight - 1) || (dy < 0 && node.scrollTop <= 0)
          || (dx > 0 && node.scrollLeft + node.clientWidth >= node.scrollWidth - 1) || (dx < 0 && node.scrollLeft <= 0);
        if (!atEnd) return node;
      }
    }
    return document.scrollingElement || root;
  }

  function scrollBy(dx, dy, smooth = false) {
    const node = scroller(dx, dy);
    const behavior = smooth && motion() === 'full' ? 'smooth' : 'instant';
    if (node === document.scrollingElement || node === root) window.scrollBy({ left: dx, top: dy, behavior });
    else node.scrollBy({ left: dx, top: dy, behavior });
  }

  // One loop moves the cursor (or scrolls) while arrow keys are held, with acceleration.
  function tick(now) {
    state.frame = 0;
    if (!state.held.size) { state.last = 0; return; }
    const dt = Math.min(0.05, state.last ? (now - state.last) / 1000 : 1 / 60);
    state.last = now;
    let dx = 0;
    let dy = 0;
    let longest = 0;
    for (const [key, since] of state.held) {
      const [x, y] = ARROWS[key];
      dx += x;
      dy += y;
      longest = Math.max(longest, now - since);
    }
    // 1x for the first 250 ms, rising to 3.2x after about 1.5 s held.
    const boost = 1 + Math.min(2.2, Math.max(0, longest - 250) / 570);
    if (state.scroll) {
      if (motion() !== 'off') {
        const rate = (speeds[config.speed] * 1.15) * boost * dt;
        scrollBy(dx * rate, dy * rate);
      }
    } else {
      const rate = speeds[config.speed] * boost * dt;
      state.x += dx * rate;
      state.y += dy * rate;
      // Pushing against the top or bottom edge scrolls the page, like a TV browser.
      const edge = 6;
      if ((state.y <= edge && dy < 0) || (state.y >= innerHeight - edge && dy > 0)) scrollBy(0, dy * rate * 1.2);
      if ((state.x <= edge && dx < 0) || (state.x >= innerWidth - edge && dx > 0)) scrollBy(dx * rate * 1.2, 0);
      clamp();
      place();
      hover(now);
    }
    state.frame = requestAnimationFrame(tick);
  }

  function setScroll(on) {
    state.scroll = on;
    render();
    toast(on ? '<b>Scroll mode</b> · arrows scroll the page · OK or Back to leave' : 'Cursor mode · hold <b>OK</b> to scroll', on ? 2600 : 1600);
  }

  function setOn(on, announce = true) {
    state.on = on;
    if (!on) { state.held.clear(); state.scroll = false; clearTimeout(state.okTimer); state.okDown = 0; }
    root.setAttribute('data-control-cursor', on ? 'on' : 'off');
    render();
    if (announce) toast(on ? 'Remote cursor <b>on</b> · hold OK to scroll' : 'Remote cursor <b>off</b> · press <b>Menu</b> or <b>C</b> to turn it back on');
  }

  function goBack() {
    if (history.length > 1) history.back();
    else window.close();
  }

  function swallow(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function onKeyDown(event) {
    if (!config.enabled) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const active = document.activeElement;
    const typing = editable(active);
    const key = event.key;

    if (TOGGLE.has(key) && !typing) {
      swallow(event);
      if (!event.repeat) setOn(!state.on);
      return;
    }
    if (!state.on) return;
    if (typing) {
      // A text field has the keys; Escape hands them back to the cursor.
      if (key === 'Escape') { swallow(event); active.blur(); toast('Cursor mode · arrows move the cursor', 1400); }
      return;
    }
    mount();
    if (Object.hasOwn(ARROWS, key)) {
      swallow(event);
      if (!state.held.has(key)) state.held.set(key, performance.now());
      if (state.scroll && motion() === 'off') {
        const [x, y] = ARROWS[key];
        scrollBy(x * innerWidth * 0.3, y * innerHeight * 0.35);
      }
      if (!state.frame) state.frame = requestAnimationFrame(tick);
      return;
    }
    if (OK.has(key)) {
      swallow(event);
      if (event.repeat || state.okDown) return;
      state.okDown = performance.now();
      state.okConsumed = false;
      clearTimeout(state.okTimer);
      state.okTimer = setTimeout(() => {
        if (!state.okDown) return;
        state.okConsumed = true;
        setScroll(!state.scroll);
      }, config.hold);
      return;
    }
    if (BACK.has(key)) {
      swallow(event);
      if (event.repeat) return;
      if (state.scroll) setScroll(false);
      else goBack();
    }
  }

  function onKeyUp(event) {
    if (!config.enabled || !state.on) return;
    const key = event.key;
    if (Object.hasOwn(ARROWS, key)) {
      if (state.held.delete(key)) swallow(event);
      return;
    }
    if (OK.has(key) && state.okDown) {
      swallow(event);
      clearTimeout(state.okTimer);
      state.okDown = 0;
      if (state.okConsumed) return;
      if (state.scroll) setScroll(false);
      else click();
    }
  }

  function onBlur() {
    state.held.clear();
    clearTimeout(state.okTimer);
    state.okDown = 0;
  }

  // A real mouse moves the cursor too, so the two never disagree.
  function onMouseMove(event) {
    if (!event.isTrusted) return;
    state.x = event.clientX;
    state.y = event.clientY;
    place();
  }

  configure(window.__controlCursorConfig || {});
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlur);
  window.addEventListener('mousemove', onMouseMove, { passive: true });
  window.addEventListener('resize', () => { clamp(); place(); });
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
  render();

  // A small handle for the test page and the Control OS settings preview.
  const api = {
    configure: (values) => { const next = configure(values); render(); return next; },
    state: () => ({ on: state.on && config.enabled, scroll: state.scroll, x: Math.round(state.x), y: Math.round(state.y), ...config }),
    moveTo: (x, y) => { state.x = x; state.y = y; clamp(); place(); },
    toggle: () => setOn(!state.on),
  };
  try {
    Object.defineProperty(window, 'controlCursor', { value: Object.freeze(api), configurable: true });
  } catch { /* the page already defines it */ }
}
})();
