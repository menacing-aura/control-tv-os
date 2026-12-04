// The robot screensaver: after a few idle minutes the Control robot core drifts slowly across a dark
// screen with the clock, so no still picture sits on the panel. Any key, click, or scroll wakes it and
// that press does nothing else. With animations Reduced or Off it stays still (CSS, data-motion).

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

// 0.7.4: Settings › Screensaver › Style picks the robot core, a slideshow of the bundled landscapes, or a
// large clock alone; Settings › Home screen › 24-hour clock sets the clock format.
const photos = ['assets/coast.webp', 'assets/desert.webp', 'assets/night.webp', 'assets/ridge.webp'];

export function createScreensaver({ minutes, canStart, artwork, onWake = () => {}, style = () => 'robot', format = () => timeFormat }) {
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

  function show() {
    if (node) return;
    const kind = ['photos', 'clock'].includes(style()) ? style() : 'robot';
    node = document.createElement('div');
    node.className = `screensaver saver-${kind}`;
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', 'Screensaver. Press any button to wake.');
    node.innerHTML = `${kind === 'photos' ? `<div class="saver-photos" aria-hidden="true">${photos.map((src, index) =>
      `<img class="saver-photo${index ? '' : ' is-on'}" src="${src}" alt="">`).join('')}</div>` : ''}<div class="screensaver-drift">
        ${kind === 'robot' ? `<div class="screensaver-core">${artwork()}</div>` : ''}
        <p class="screensaver-clock"><time data-saver-time></time><span data-saver-date></span></p>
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
