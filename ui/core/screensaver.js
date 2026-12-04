// The robot screensaver: after a few idle minutes the Control robot core drifts slowly across a dark
// screen with the clock, so no still picture sits on the panel. Any key, click, or scroll wakes it and
// that press does nothing else. With animations Reduced or Off it stays still (CSS, data-motion).

import { ambientScenes, sceneMarkup } from './scenes.js';

const escapeAttr = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

// 0.7.4: Settings › Screensaver › Style picks the robot core, a slideshow of the bundled landscapes, or a
// large clock alone; Settings › Home screen › 24-hour clock sets the clock format.
const photos = ['assets/coast.webp', 'assets/desert.webp', 'assets/night.webp', 'assets/ridge.webp'];
// 0.8.3: anime-style art (original), ambient scenes, weather, and your own photos (ui/core/scenes.js).
export const saverKinds = ['robot', 'photos', 'clock', 'anime', 'ambient', 'weather', 'my-photos'];
const animeOrder = ['sakura-night', 'rail-sunset', 'starry-hill'];

export function createScreensaver({ minutes, canStart, artwork, onWake = () => {}, style = () => 'robot', format = () => timeFormat,
  weather = () => null, myPhotos = () => [], ambient = () => ({ scene: 'aurora', info: 'clock', dim: 100 }) }) {
  let lastActive = Date.now();
  let node = null;
  let clockTimer = 0;

  function tick() {
    if (!node) return;
    const now = new Date();
    node.querySelector('[data-saver-time]').textContent = format().format(now);
    const slides = node.querySelectorAll('.saver-photo');
    if (slides.length && now.getSeconds() % 12 === 0) {
      const index = [...slides].findIndex((slide) => slide.classList.contains('is-on'));
      slides[index]?.classList.remove('is-on');
      slides[(index + 1) % slides.length].classList.add('is-on');
    }
    node.querySelector('[data-saver-date]').textContent = dateFormat.format(now);
  }

  // options: { kind, scene, info: 'clock' | 'weather' | 'none', dim } (Ambient Mode passes its own).
  function show(options = null) {
    if (node) return;
    let kind = options?.kind ?? (saverKinds.includes(style()) ? style() : 'robot');
    const settings = options ?? (kind === 'ambient' ? { ...ambient(), kind } : { kind });
    let scene = settings.scene;
    if (kind === 'ambient') {
      kind = ['photos', 'my-photos'].includes(scene) ? scene : animeOrder.includes(scene) ? 'anime' : 'ambient';
    }
    if (kind === 'anime' && !animeOrder.includes(scene)) scene = animeOrder[Math.floor(Date.now() / 3_600_000) % animeOrder.length];
    if (kind === 'ambient' && !ambientScenes[scene]) scene = 'aurora';
    const slides = kind === 'my-photos' ? myPhotos().slice(0, 60) : photos;
    if (kind === 'my-photos' && !slides.length) kind = 'photos';
    const info = settings.info ?? (kind === 'weather' ? 'weather' : 'clock');
    const now = weather();
    node = document.createElement('div');
    node.className = `screensaver saver-${kind}${options ? ' saver-ambient-mode' : ''}`;
    node.style.setProperty('--saver-dim', String((settings.dim ?? 100) / 100));
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', 'Screensaver. Press any button to wake.');
    node.innerHTML = `${['photos', 'my-photos'].includes(kind) ? `<div class="saver-photos" aria-hidden="true">${(kind === 'photos' ? photos : slides).map((src, index) =>
      `<img class="saver-photo${index ? '' : ' is-on'}" src="${escapeAttr(src)}" alt="">`).join('')}</div>` : ''}
      ${kind === 'anime' || kind === 'ambient' ? `<div class="saver-scene" aria-hidden="true">${sceneMarkup(scene)}</div>` : ''}
      <div class="screensaver-drift">
        ${kind === 'robot' ? `<div class="screensaver-core">${artwork()}</div>` : ''}
        ${info === 'none' ? '<p class="screensaver-clock" hidden><time data-saver-time></time><span data-saver-date></span></p>'
          : `<p class="screensaver-clock"><time data-saver-time></time><span data-saver-date></span></p>`}
        ${(info === 'weather' || kind === 'weather') ? `<p class="saver-weather">${now ? `<strong>${escapeAttr(now.temp)}</strong> ${escapeAttr(now.label)} · ${escapeAttr(now.city)}${now.range ? ` · ${escapeAttr(now.range)}` : ''}`
          : 'Weather is not available right now'}</p>` : ''}
      </div>
      <p class="screensaver-hint">Press any button to wake</p>`;
    document.body.append(node);
    document.body.classList.add('screensaver-on');
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  function hide() {
    if (!node) return;
    clearInterval(clockTimer);
    node.remove();
    node = null;
    document.body.classList.remove('screensaver-on');
    onWake();
  }

  function activity(event) {
    lastActive = Date.now();
    if (!node || event.type === 'pointermove') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    hide();
  }

  for (const type of ['keydown', 'pointerdown', 'wheel', 'pointermove']) {
    window.addEventListener(type, activity, { capture: true, passive: type === 'pointermove' });
  }
  // The key that woke the screensaver must not reach the page on release either.
  window.addEventListener('keyup', () => { lastActive = Date.now(); }, { capture: true });

  setInterval(() => {
    const limit = minutes();
    if (node || !limit || document.hidden) return;
    if (Date.now() - lastActive >= limit * 60_000 && canStart()) show();
  }, 2000);

  return {
    show,
    hide,
    active: () => Boolean(node),
    poke: () => { lastActive = Date.now(); },
  };
}
