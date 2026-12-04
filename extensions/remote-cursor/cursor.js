// Conake Control (Control OS) — © 2026 Conake Studios. All rights reserved.
// Remote cursor for web pages (0.7.1) with an on-screen keyboard (0.7.3).
//
// A TV-style pointer driven by the remote:
//   Arrow keys        move the cursor; it speeds up while a key is held
//   OK / Enter        click under the cursor
//   Hold OK           Scroll mode: the cursor becomes a scroll icon with a SCROLL badge and the
//                     arrows scroll the page (faster while held). OK or Back leaves Scroll mode.
//   Back              browser back (Escape, Backspace, BrowserBack); closes the window when there is no history
//   Menu or C         turn the cursor off and on, for sites that use the arrow keys themselves
//
// On-screen keyboard (0.7.3): pressing OK on a text field (input, textarea, contenteditable) opens a TV
// keyboard at the bottom of the screen. Arrows move between keys, OK presses one, Back closes it.
// Keys type into the field through the browser's own editing commands, so the page gets real
// beforeinput/input events. Typing on a real keyboard hides it. Settings › Remote › On-screen keyboard
// turns it off (config.keyboard = false).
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
  const defaults = { enabled: true, speed: 'normal', hold: 600, motion: 'full', keyboard: true };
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
    if (typeof values.keyboard === 'boolean') config.keyboard = values.keyboard;
    if (!config.keyboard && kb?.open) closeKeyboard(false);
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
    .kb { position: fixed; left: 50%; bottom: 3vh; width: min(1180px, 94vw); transform: translate(-50%, 24px); opacity: 0;
      padding: 18px 20px 20px; box-sizing: border-box; pointer-events: auto; color: #eaf6ff;
      font: 700 24px/1 "Inter", "Segoe UI", Ubuntu, Arial, sans-serif;
      background: linear-gradient(180deg, rgba(16,27,42,.97), rgba(6,11,19,.98));
      box-shadow: inset 0 0 0 2px rgba(56,225,255,.55), inset 0 -4px 0 var(--accent), 0 24px 70px rgba(0,0,0,.7);
      clip-path: polygon(18px 0, 100% 0, 100% calc(100% - 18px), calc(100% - 18px) 100%, 0 100%, 0 18px);
      transition: opacity .2s, transform .2s; }
    .kb.show { opacity: 1; transform: translate(-50%, 0); }
    .kb-head { display: flex; align-items: center; gap: 12px; margin: 0 4px 14px; font-size: 15px; letter-spacing: .16em; color: #8fb4c9; }
    .kb-head i { width: 10px; height: 10px; background: var(--accent); clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
    .kb-head b { color: var(--accent); font-weight: 800; }
    .kb-head span { margin-left: auto; letter-spacing: .04em; font-weight: 600; }
    .kb-head kbd { font: inherit; color: #eaf6ff; padding: 1px 6px; border: 1px solid rgba(56,225,255,.5); }
    .kb-row { display: flex; gap: 8px; margin-top: 8px; }
    .kb button { all: unset; box-sizing: border-box; flex: 1 1 0; min-width: 0; height: 62px; display: flex; align-items: center;
      justify-content: center; gap: 8px; cursor: pointer; color: #eaf6ff; font: inherit; white-space: nowrap;
      background: linear-gradient(180deg, rgba(40,58,82,.9), rgba(22,34,50,.92)); box-shadow: inset 0 0 0 1px rgba(143,180,201,.22);
      clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
      transition: transform .1s ease-out, background-color .1s, box-shadow .1s, color .1s; }
    .kb button.wide { flex-grow: 1.6; font-size: 18px; letter-spacing: .06em; }
    .kb button.space { flex-grow: 5.2; font-size: 16px; letter-spacing: .2em; color: #8fb4c9; }
    .kb button.on { color: #021219; background: var(--accent); }
    .kb button.go { color: #021219; background: linear-gradient(180deg, #5fe9ff, #1d9fd0); }
    .kb button.focus { box-shadow: inset 0 0 0 3px var(--accent), 0 0 0 2px rgba(56,225,255,.35), 0 0 22px rgba(56,225,255,.55);
      transform: scale(1.07); z-index: 1; color: #fff; background: linear-gradient(180deg, rgba(56,92,128,.95), rgba(28,48,72,.95)); }
    .kb button.go.focus, .kb button.on.focus { color: #021219; background: #9ff3ff; }
    .kb button.hit { transform: scale(.94); }
    :host([data-motion="reduced"]) .kb, :host([data-motion="reduced"]) .kb button { transition-duration: .05s; }
    :host([data-motion="reduced"]) .kb button.focus { transform: none; }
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
  <div class="toast" role="status"><i></i><span></span></div>
  <div class="kb hidden" role="group" aria-label="On-screen keyboard"></div>`;
  const cursor = shadow.querySelector('.cursor');
  const ring = shadow.querySelector('.ring');
  const toastBox = shadow.querySelector('.toast');
  const toastText = toastBox.querySelector('span');
  let toastTimer = 0;
  const kbBox = shadow.querySelector('.kb');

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
    cursor.classList.toggle('hidden', !state.on || !config.enabled || kb.open);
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
    if (config.keyboard) {
      const field = deepActive();
      if (textField(field) && (field === target || field.contains(target) || target.contains?.(field) || focusable === field)) openKeyboard(field);
    }
    if (target.tagName === 'IFRAME') toast('This frame is from another site: use its own buttons with the arrow keys, or press <b>Menu</b> to hand them the remote.');
  }


  // ---------- On-screen keyboard (0.7.3) ----------
  const layouts = {
    letters: ['1234567890', 'qwertyuiop', 'asdfghjkl@', ['shift', ...'zxcvbnm.', 'back'], ['symbols', ',', 'space', '-', 'enter', 'close']],
    symbols: ['1234567890', '!@#$%^&*()', '-_=+[]{};:', ['shift', ...'"\'/\\|?<>', 'back'], ['letters', ',', 'space', '.', 'enter', 'close']],
  };
  const labels = { shift: '⇧ Shift', back: '⌫', symbols: '?123', letters: 'ABC', space: 'SPACE', enter: 'Enter ⏎', close: 'Close ✕' };
  const kb = { open: false, target: null, layout: 'letters', shift: false, caps: false, row: 1, col: 0, keys: [] };

  const textField = (element) => Boolean(element && (element.isContentEditable || element.tagName === 'TEXTAREA'
    || (element.tagName === 'INPUT' && /^(text|search|email|url|tel|password|number|)$/i.test(element.getAttribute('type') || '')))
    && !element.disabled && !element.readOnly);

  // The focused element, looking into open shadow roots (some sites put their search box in one).
  function deepActive() {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
    return element;
  }

  function drawKeyboard() {
    const rows = layouts[kb.layout];
    const upper = kb.shift || kb.caps;
    const enterLabel = kb.target?.tagName === 'INPUT' ? (kb.target.type === 'search' || kb.target.form ? 'Go ⏎' : labels.enter) : labels.enter;
    kb.keys = rows.map((row) => [...row]);
    const head = `<div class="kb-head"><i></i><b>KEYBOARD</b>${kb.layout === 'symbols' ? '· SYMBOLS' : ''}
      <span><kbd>OK</kbd> type · <kbd>Back</kbd> close · or use a real keyboard</span></div>`;
    kbBox.innerHTML = head + kb.keys.map((row, r) => `<div class="kb-row">${row.map((key, c) => {
      const special = Object.hasOwn(labels, key) && key.length > 1;
      const text = special ? (key === 'enter' ? enterLabel : labels[key]) : (upper ? key.toUpperCase() : key);
      const cls = [special ? (key === 'space' ? 'space' : 'wide') : '', key === 'enter' ? 'go' : '',
        key === 'shift' && (kb.shift || kb.caps) ? 'on' : '', r === kb.row && c === kb.col ? 'focus' : ''].join(' ').trim();
      const name = key === 'space' ? 'Space' : special ? labels[key].replace(/[^\w ]/g, '').trim() || key : text;
      return `<button type="button" tabindex="-1" data-r="${r}" data-c="${c}" class="${cls}" aria-label="${name.replace(/"/g, '&quot;')}">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</button>`;
    }).join('')}</div>`).join('');
  }

  function focusKey(row, col) {
    kb.row = Math.max(0, Math.min(kb.keys.length - 1, row));
    kb.col = Math.max(0, Math.min(kb.keys[kb.row].length - 1, col));
    kbBox.querySelector('button.focus')?.classList.remove('focus');
    kbBox.querySelector(`button[data-r="${kb.row}"][data-c="${kb.col}"]`)?.classList.add('focus');
  }

  // Up and Down land on the key nearest in x, since the bottom rows have wide keys.
  function moveKey(dx, dy) {
    if (dx) {
      const length = kb.keys[kb.row].length;
      focusKey(kb.row, (kb.col + dx + length) % length);
      return;
    }
    const row = kb.row + dy;
    if (row < 0 || row >= kb.keys.length) return;
    const from = kbBox.querySelector(`button[data-r="${kb.row}"][data-c="${kb.col}"]`)?.getBoundingClientRect();
    const middle = from ? from.left + from.width / 2 : 0;
    let best = 0;
    let distance = Infinity;
    kbBox.querySelectorAll(`button[data-r="${row}"]`).forEach((button) => {
      const box = button.getBoundingClientRect();
      const gap = Math.abs(box.left + box.width / 2 - middle);
      if (gap < distance) { distance = gap; best = Number(button.dataset.c); }
    });
    focusKey(row, best);
  }

  function openKeyboard(target) {
    if (!config.keyboard || !textField(target)) return;
    mount();
    kb.target = target;
    kb.layout = target.tagName === 'INPUT' && /^(number|tel)$/i.test(target.type) ? 'symbols' : 'letters';
    kb.shift = false;
    kb.caps = false;
    kb.row = 1;
    kb.col = 0;
    drawKeyboard();
    kb.open = true;
    kbBox.classList.remove('hidden');
    root.setAttribute('data-control-keyboard', 'open');
    if (motion() === 'off') kbBox.classList.add('show');
    else requestAnimationFrame(() => kbBox.classList.add('show'));
    render();
    // Keep the field visible above the keyboard.
    const box = target.getBoundingClientRect();
    const top = kbBox.getBoundingClientRect().top || innerHeight * 0.55;
    if (box.bottom > top - 16 || box.top < 0) target.scrollIntoView({ block: 'center', behavior: motion() === 'full' ? 'smooth' : 'instant' });
  }

  // handBack: Back, Close and Enter give the remote back to the cursor (the field loses focus, so the
  // arrows move the cursor again). A real key keeps the field focused so typing carries on there.
  function closeKeyboard(handBack = true) {
    if (!kb.open) return;
    const target = kb.target;
    kb.open = false;
    kbBox.classList.remove('show');
    kbBox.classList.add('hidden');
    root.removeAttribute('data-control-keyboard');
    kb.target = null;
    render();
    if (handBack && target?.isConnected && deepActive() === target) {
      target.blur();
      toast('Cursor mode · press <b>OK</b> on a field to type again', 1400);
    }
  }

  // Types through the browser's editing commands so the page sees real beforeinput/input events,
  // with a value-setter fallback (that frameworks such as React also notice) when they are refused.
  function insert(text) {
    const target = kb.target;
    if (!target?.isConnected) { closeKeyboard(false); return; }
    if (deepActive() !== target) target.focus({ preventScroll: true });
    let done = false;
    try { done = document.execCommand('insertText', false, text); } catch { done = false; }
    if (done || target.isContentEditable) return;
    const proto = target.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    let start = target.value.length;
    let end = start;
    try { start = target.selectionStart ?? start; end = target.selectionEnd ?? end; } catch { /* email and number fields have no selection */ }
    setter.call(target, target.value.slice(0, start) + text + target.value.slice(end));
    try { target.setSelectionRange(start + text.length, start + text.length); } catch { /* see above */ }
    target.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: text }));
  }

  function erase() {
    const target = kb.target;
    if (!target?.isConnected) { closeKeyboard(false); return; }
    if (deepActive() !== target) target.focus({ preventScroll: true });
    let done = false;
    try { done = document.execCommand('delete', false); } catch { done = false; }
    if (done || target.isContentEditable) return;
    const setter = Object.getOwnPropertyDescriptor(target.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set;
    let start = target.value.length;
    let end = start;
    try { start = target.selectionStart ?? start; end = target.selectionEnd ?? end; } catch { /* no selection API */ }
    if (start === end && start > 0) start -= 1;
    setter.call(target, target.value.slice(0, start) + target.value.slice(end));
    try { target.setSelectionRange(start, start); } catch { /* no selection API */ }
    target.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'deleteContentBackward' }));
  }

  // Enter: a new line in a textarea or rich editor; in a one-line field, the form is sent (or the
  // page's own Enter handler runs, for search boxes without a form) and the keyboard closes.
  function submit() {
    const target = kb.target;
    if (!target?.isConnected) { closeKeyboard(false); return; }
    if (target.tagName === 'TEXTAREA' || target.isContentEditable) {
      if (target.isContentEditable) { try { document.execCommand('insertParagraph', false); } catch { insert('\n'); } } else insert('\n');
      return;
    }
    closeKeyboard(false);
    const init = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true };
    const allowed = target.dispatchEvent(new KeyboardEvent('keydown', init));
    target.dispatchEvent(new KeyboardEvent('keypress', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
    if (allowed && target.form) {
      if (typeof target.form.requestSubmit === 'function') target.form.requestSubmit();
      else target.form.submit();
    }
    if (target.isConnected && deepActive() === target) target.blur();
  }

  function pressKey(row = kb.row, col = kb.col) {
    const key = kb.keys[row]?.[col];
    if (key === undefined) return;
    const button = kbBox.querySelector(`button[data-r="${row}"][data-c="${col}"]`);
    if (button && motion() !== 'off') {
      button.classList.add('hit');
      setTimeout(() => button.classList.remove('hit'), 90);
    }
    if (key === 'close') { closeKeyboard(true); return; }
    if (key === 'enter') { submit(); return; }
    if (key === 'back') { erase(); return; }
    if (key === 'space') { insert(' '); return; }
    if (key === 'symbols' || key === 'letters') {
      kb.layout = key;
      kb.shift = false;
      drawKeyboard();
      focusKey(kb.row, kb.col);
      return;
    }
    if (key === 'shift') {
      // One press shifts the next letter; a second press locks capitals; a third turns them off.
      if (kb.caps) { kb.caps = false; kb.shift = false; } else if (kb.shift) { kb.caps = true; kb.shift = false; } else kb.shift = true;
      drawKeyboard();
      return;
    }
    insert(kb.shift || kb.caps ? key.toUpperCase() : key);
    if (kb.shift) { kb.shift = false; drawKeyboard(); }
  }

  // A real mouse (or touch) can use the keys too; mousedown is cancelled so the field keeps focus.
  kbBox.addEventListener('mousedown', (event) => event.preventDefault());
  kbBox.addEventListener('click', (event) => {
    const button = event.target.closest?.('button[data-r]');
    if (!button) return;
    focusKey(Number(button.dataset.r), Number(button.dataset.c));
    pressKey(Number(button.dataset.r), Number(button.dataset.c));
  });

  // Keys while the keyboard is open. Returns true when the key was used.
  const KB_BACK = new Set(['Escape', 'BrowserBack', 'GoBack']);
  function keyboardKey(event) {
    const key = event.key;
    if (Object.hasOwn(ARROWS, key)) {
      swallow(event);
      const [x, y] = ARROWS[key];
      moveKey(x, y);
      return true;
    }
    if (OK.has(key)) {
      swallow(event);
      pressKey();
      return true;
    }
    if (KB_BACK.has(key)) {
      swallow(event);
      if (!event.repeat) closeKeyboard(true);
      return true;
    }
    // Anything else is a real keyboard: hide ours and let the key reach the field.
    closeKeyboard(false);
    return false;
  }

  // The field lost focus to something else on the page: put the keyboard away.
  document.addEventListener('focusout', () => {
    if (!kb.open) return;
    setTimeout(() => {
      if (!kb.open) return;
      const active = deepActive();
      if (active !== kb.target && active !== document.body && active !== null) closeKeyboard(false);
    }, 0);
  }, true);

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
    if (!on) { state.held.clear(); state.scroll = false; clearTimeout(state.okTimer); state.okDown = 0; closeKeyboard(false); }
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
    if (!config.enabled || !event.isTrusted) return;
    if (event.ctrlKey || event.altKey || event.metaKey) { if (kb.open) closeKeyboard(false); return; }
    if (kb.open && keyboardKey(event)) return;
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
    if (!config.enabled || !state.on || !event.isTrusted) return;
    const key = event.key;
    if (kb.open && (Object.hasOwn(ARROWS, key) || OK.has(key) || KB_BACK.has(key))) { swallow(event); return; }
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
    state: () => ({ on: state.on && config.enabled, scroll: state.scroll, keyboardOpen: kb.open, x: Math.round(state.x), y: Math.round(state.y), ...config }),
    moveTo: (x, y) => { state.x = x; state.y = y; clamp(); place(); },
    toggle: () => setOn(!state.on),
    keyboard: () => ({ open: kb.open, layout: kb.layout, shift: kb.shift, caps: kb.caps, row: kb.row, col: kb.col,
      key: kb.keys[kb.row]?.[kb.col] ?? null }),
    openKeyboard: (element) => openKeyboard(element ?? deepActive()),
    closeKeyboard: () => closeKeyboard(true),
  };
  try {
    Object.defineProperty(window, 'controlCursor', { value: Object.freeze(api), configurable: true });
  } catch { /* the page already defines it */ }
}
})();
