import { icon as renderIcon } from '../scripts/icons.js';

const maxVisible = 3;
const volumeDuration = 1900;
const leaveDuration = 260;

// Notifications slide out before they are removed, unless animations are off.
function animated(document) {
  return document.documentElement.dataset.motion !== 'off';
}

export function createNotifications({ container, volumeIndicator, timeout = 4200 }) {
  const document = container.ownerDocument;
  const visible = new Map();
  let volumeTimer;

  function element(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }

  container.setAttribute('role', 'status');
  container.setAttribute('aria-atomic', 'false');
  container.setAttribute('aria-relevant', 'additions text');

  const volumeHeading = element('div', 'volume-heading');
  const volumeIcon = element('span', 'volume-icon');
  const volumeValue = element('span', 'volume-value');
  const meter = element('div', 'volume-meter');
  const fill = element('span', 'volume-fill');

  volumeIcon.innerHTML = renderIcon('audio');
  volumeHeading.append(volumeIcon, volumeValue);
  meter.setAttribute('aria-hidden', 'true');
  meter.append(fill);
  volumeIndicator.setAttribute('role', 'status');
  volumeIndicator.setAttribute('aria-label', 'Volume');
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

  function notify(message, { detail = '', icon = 'info', key = message, timeout: duration = timeout } = {}) {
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

  function hideVolume() {
    clearTimeout(volumeTimer);
    volumeIndicator.hidden = true;
  }

  function showVolume(volume, muted) {
    const value = Number.isFinite(volume) ? Math.round(Math.max(0, Math.min(100, volume))) : 0;
    volumeIndicator.dataset.muted = String(Boolean(muted));
    volumeIndicator.hidden = false;
    volumeValue.textContent = muted ? 'Muted' : `${value}%`;
    fill.style.width = muted ? '0%' : `${value}%`;
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(hideVolume, volumeDuration);
  }

  return {
    notify,
    showVolume,
    clear() {
      for (const key of visible.keys()) dismiss(key);
      hideVolume();
    },
  };
}
