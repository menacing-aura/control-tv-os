import { icon as renderIcon } from '../scripts/icons.js';

const maxVisible = 3;
const volumeDuration = 1900;
const leaveDuration = 260;

// Notifications slide out before they are removed, unless animations are off.
function animated(document) {
  return document.documentElement.dataset.motion !== 'off';
}

export const historyLimit = 30;

export function createNotifications({ container, volumeIndicator, timeout = 4200, onLog }) {
  const document = container.ownerDocument;
  const visible = new Map();
  // 0.7.0 Notification center: the last 30 toasts, newest first. A toast that updates in place
  // within a few seconds (volume, a download) replaces its entry instead of adding one.
  let history = [];
  let volumeTimer;
  let fadeTimer;

  function element(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }

  container.setAttribute('role', 'status');
  container.setAttribute('aria-atomic', 'false');
  container.setAttribute('aria-relevant', 'additions text');

  // 0.7.0 robot HUD: a chamfered readout with a segmented bar for volume and brightness.
  const segments = 20;
  const volumeHeading = element('div', 'volume-heading');
  const volumeIcon = element('span', 'volume-icon');
  const volumeLabel = element('span', 'volume-label');
  const volumeValue = element('span', 'volume-value');
  const meter = element('div', 'volume-meter');
  const fill = element('span', 'volume-fill');
  const cells = element('div', 'hud-cells');
  for (let index = 0; index < segments; index += 1) cells.append(element('i', 'hud-cell'));

  volumeIcon.innerHTML = renderIcon('audio');
  volumeHeading.append(volumeIcon, volumeLabel, volumeValue);
  meter.setAttribute('aria-hidden', 'true');
  meter.append(fill, cells);
  volumeIndicator.setAttribute('role', 'status');
  volumeIndicator.setAttribute('aria-label', 'Volume');
  volumeIndicator.classList.add('robot-hud');
  volumeIndicator.replaceChildren(volumeHeading, meter);
  volumeIndicator.hidden = true;

  function dismiss(key) {
    const entry = visible.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    visible.delete(key);
    if (!animated(document) || !entry.node.isConnected) {
      entry.node.remove();
      return;
    }
    entry.node.classList.add('is-leaving');
    entry.node.removeAttribute('role');
    setTimeout(() => entry.node.remove(), leaveDuration);
  }

  function makeNotification() {
    const node = element('div', 'notification');
    const glyph = element('span', 'notification-icon');
    const copy = element('div', 'notification-copy');
    const title = element('p', 'notification-title');
    const detail = element('p', 'notification-detail');
    const timer = element('span', 'notification-timer');
    timer.setAttribute('aria-hidden', 'true');
    copy.append(title, detail);
    node.append(glyph, copy, timer);
    return { node, glyph, title, detail, bar: timer };
  }

  function log(message, detail, icon, key) {
    const now = Date.now();
    const last = history[0];
    const item = { title: message, detail, icon, key, at: now };
    if (last && last.key === key && now - last.at < 6000) history = [item, ...history.slice(1)];
    else history = [item, ...history].slice(0, historyLimit);
    onLog?.(history);
  }

  function notify(message, { detail = '', icon = 'info', key = message, timeout: duration = timeout } = {}) {
    log(message, detail, icon, key);
    let entry = visible.get(key);
    const isNew = !entry;

    if (isNew) {
      if (visible.size === maxVisible) dismiss(visible.keys().next().value);
      entry = makeNotification();
      visible.set(key, entry);
    } else clearTimeout(entry.timer);

    if (entry.icon !== icon) {
      entry.glyph.innerHTML = renderIcon(icon);
      entry.icon = icon;
    }
    if (entry.title.textContent !== message) entry.title.textContent = message;
    if (entry.detail.textContent !== detail) entry.detail.textContent = detail;
    entry.detail.hidden = !detail;

    entry.node.style.setProperty('--duration', `${duration}ms`);
    if (isNew) container.append(entry.node);
    else {
      // Restart the countdown line and give the update a small pulse.
      entry.node.classList.remove('is-updated');
      entry.bar.replaceWith(entry.bar = entry.bar.cloneNode());
      void entry.node.offsetWidth; // eslint-disable-line no-void
      entry.node.classList.add('is-updated');
    }
    entry.timer = setTimeout(() => dismiss(key), duration);
  }

  function hideVolume({ fade = false } = {}) {
    clearTimeout(volumeTimer);
    clearTimeout(fadeTimer);
    volumeIndicator.classList.remove('is-shown');
    if (fade && animated(document)) fadeTimer = setTimeout(() => { volumeIndicator.hidden = true; }, 320);
    else volumeIndicator.hidden = true;
  }

  function showLevel(kind, level, muted = false, min = 0) {
    const value = Number.isFinite(level) ? Math.round(Math.max(0, Math.min(100, level))) : 0;
    const brightness = kind === 'brightness';
    if (volumeIndicator.dataset.kind !== kind) {
      volumeIndicator.dataset.kind = kind;
      volumeIcon.innerHTML = renderIcon(brightness ? 'brightness' : 'audio');
      volumeLabel.textContent = brightness ? 'Brightness' : 'Volume';
      volumeIndicator.setAttribute('aria-label', brightness ? 'Brightness' : 'Volume');
    }
    volumeIndicator.dataset.muted = String(Boolean(muted));
    clearTimeout(fadeTimer);
    volumeIndicator.hidden = false;
    void volumeIndicator.offsetWidth; // eslint-disable-line no-void
    volumeIndicator.classList.add('is-shown');
    volumeValue.textContent = muted ? 'Muted' : `${value}%`;
    const share = muted ? 0 : (value - min) / (100 - min);
    fill.style.width = `${Math.round(share * 100)}%`;
    const lit = Math.round(share * segments);
    [...cells.children].forEach((cell, index) => cell.classList.toggle('on', index < lit));
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(() => hideVolume({ fade: true }), volumeDuration);
  }

  return {
    notify,
    showVolume: (volume, muted) => showLevel('volume', volume, muted),
    showBrightness: (level) => showLevel('brightness', level, false, 0),
    history: () => history,
    clearHistory() {
      history = [];
      onLog?.(history);
    },
    clear() {
      for (const key of visible.keys()) dismiss(key);
      hideVolume();
    },
  };
}
