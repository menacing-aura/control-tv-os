// Motion for Control OS: the boot sequence, the living background, the travelling focus ring,
// the sliding navigation highlight, page transitions, and the rolling clock.
//
// Everything here animates transform and opacity only, draws the particle canvas with
// requestAnimationFrame at about 30 frames a second, and stops while the page is hidden, a panel is
// open, media plays, or animations are reduced. The level is set on <html data-motion>:
//   full     everything
//   reduced  short fades only: no boot sequence, no moving background, the ring jumps instead of gliding
//   off      no animation at all
// Settings › Accessibility (or Display) › Animations chooses the level. The Reduced motion toggle
// and the system's prefers-reduced-motion setting limit Full to Reduced.

const photos = ['coast', 'night', 'ridge', 'desert'];
const photoInterval = 20_000;
const ringPadding = 5;
const trackFor = 480;
const tiles = '.app-card, .media-card, .input-card, .quick-card, .setting-card, .feature-card, .bookmark-tile';

function element(tag, className, attributes = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

// Particles: soft motes of light drifting upward, drawn from one pre-rendered sprite per colour.
// In the Control theme the same sprites become data pulses that run along the background grid.
function createParticles(canvas, root) {
  const context = canvas.getContext('2d', { alpha: true });
  const colors = ['227,255,154', '134,222,209', '192,171,255', '255,154,180', '56,225,255', '96,150,255'];
  const sprites = colors.map((rgb) => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const draw = sprite.getContext('2d');
    const gradient = draw.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, `rgba(${rgb},1)`);
    gradient.addColorStop(0.25, `rgba(${rgb},0.55)`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    draw.fillStyle = gradient;
    draw.fillRect(0, 0, 32, 32);
    return sprite;
  });
  const weak = (navigator.hardwareConcurrency || 4) <= 2 || (navigator.deviceMemory || 4) <= 2;
  let motes = [];
  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;
  let grid = 0;
  let pulses = [];

  // The grid is 3rem in control-theme.css; the canvas draws at half resolution.
  function spawnPulse(anywhere) {
    const across = Math.random() < 0.55;
    const lines = Math.max(1, Math.floor((across ? height : width) / grid));
    const length = across ? width : height;
    const forward = Math.random() < 0.5;
    return {
      across,
      line: (1 + Math.floor(Math.random() * lines)) * grid,
      at: anywhere ? Math.random() * length : (forward ? -40 : length + 40),
      speed: (28 + Math.random() * 48) * (forward ? 1 : -1),
      tail: 18 + Math.random() * 34,
      sprite: sprites[Math.random() < 0.7 ? 4 : 5],
      rgb: Math.random() < 0.7 ? colors[4] : colors[5],
    };
  }

  function drawPulses(time, step) {
    for (const pulse of pulses) {
      pulse.at += pulse.speed * step;
      const length = pulse.across ? width : height;
      if (pulse.at < -60 || pulse.at > length + 60) Object.assign(pulse, spawnPulse(false));
      const tailEnd = pulse.at - Math.sign(pulse.speed) * pulse.tail;
      const [x1, y1, x2, y2] = pulse.across ? [tailEnd, pulse.line, pulse.at, pulse.line] : [pulse.line, tailEnd, pulse.line, pulse.at];
      const gradient = context.createLinearGradient(x1, y1, x2, y2);
      gradient.addColorStop(0, `rgba(${pulse.rgb},0)`);
      gradient.addColorStop(1, `rgba(${pulse.rgb},0.85)`);
      context.globalAlpha = 1;
      context.strokeStyle = gradient;
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo(x2, y2);
      context.stroke();
      context.globalAlpha = 0.9;
      context.drawImage(pulse.sprite, x2 - 4, y2 - 4, 8, 8);
    }
  }

  function spawn(anywhere) {
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 10,
      size: 3 + Math.random() * 9,
      speed: 6 + Math.random() * 16,
      sway: 6 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.6 + Math.random() * 1.6,
      sprite: sprites[Math.random() < 0.45 ? 0 : 1 + Math.floor(Math.random() * 3)],
    };
  }

  function resize() {
    // Half resolution: the motes are soft, and a quarter of the pixels costs a quarter of the fill.
    width = Math.max(1, Math.round(innerWidth / 2));
    height = Math.max(1, Math.round(innerHeight / 2));
    canvas.width = width;
    canvas.height = height;
    const count = Math.min(48, Math.round((innerWidth * innerHeight) / 42_000)) >> (weak ? 1 : 0);
    while (motes.length < count) motes.push(spawn(true));
    motes.length = count;
    grid = (Number.parseFloat(getComputedStyle(root).fontSize) || 24) * 1.5;
    pulses = Array.from({ length: Math.max(6, Math.round(count / 2.5)) }, () => spawnPulse(true));
    context.lineWidth = 1;
  }

  function draw(time) {
    frame = requestAnimationFrame(draw);
    if (time - last < 32) return; // about 30 frames a second is plenty for drifting light
    const step = Math.min(0.1, (time - (last || time)) / 1000);
    last = time;
    context.clearRect(0, 0, width, height);
    if (root.dataset.theme === 'control') {
      drawPulses(time, step);
      return;
    }
    for (const mote of motes) {
      mote.y -= mote.speed * step;
      if (mote.y < -12) Object.assign(mote, spawn(false));
      const x = mote.x + Math.sin(time / 1000 / 2.2 + mote.phase) * mote.sway;
      context.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(time / 1000 * mote.twinkle + mote.phase));
      context.drawImage(mote.sprite, x - mote.size / 2, mote.y - mote.size / 2, mote.size, mote.size);
    }
  }

  return {
    resize,
    start() {
      if (frame) return;
      if (!width) resize();
      last = 0;
      frame = requestAnimationFrame(draw);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    clear() {
      context.clearRect(0, 0, width, height);
    },
    get running() { return Boolean(frame); },
    get count() { return motes.length; },
  };
}

export function createMotion({ root = document.documentElement, topBar } = {}) {
  const body = document.body;
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let level = 'full';
  let settings = { animations: 'full', reducedMotion: false };
  let routeKind = 'section';
  let booted = false;

  // Living background.
  const background = element('div', 'os-bg', { id: 'os-bg', 'aria-hidden': 'true' });
  const photoStage = element('div', 'os-bg-photos');
  const layers = [element('div', 'os-bg-photo'), element('div', 'os-bg-photo')];
  photoStage.append(...layers);
  const canvas = element('canvas', 'os-bg-particles');
  background.append(photoStage,
    element('div', 'os-bg-aurora aurora-1'), element('div', 'os-bg-aurora aurora-2'),
    canvas, element('div', 'os-bg-veil'));
  body.prepend(background);
  const particles = createParticles(canvas, root);
  let photoIndex = Math.floor(Math.random() * photos.length);
  let photoTimer;
  layers[0].dataset.art = photos[photoIndex];
  layers[0].dataset.active = '';

  function nextPhoto() {
    const [current, next] = layers[0].hasAttribute('data-active') ? layers : [layers[1], layers[0]];
    photoIndex = (photoIndex + 1) % photos.length;
    next.dataset.art = photos[photoIndex];
    next.dataset.active = '';
    current.removeAttribute('data-active');
  }

  // Focus ring that glides between controls, and the navigation highlight.
  const ring = element('div', 'focus-ring', { id: 'focus-ring', 'aria-hidden': 'true' });
  body.append(ring);
  const glider = element('span', 'nav-glider', { 'aria-hidden': 'true' });
  topBar?.querySelector('.primary-nav')?.prepend(glider);
  let trackUntil = 0;
  let trackFrame = 0;
  let ringTarget = null;

  function placeRing() {
    const target = document.activeElement;
    const usable = level !== 'off' && booted && target instanceof HTMLElement && target.matches('[data-focus]')
      && !target.closest('[hidden], [inert]') && !body.classList.contains('standby');
    const rect = usable ? target.getBoundingClientRect() : null;
    if (!rect || !rect.width || !rect.height) {
      ring.classList.remove('is-visible');
      ringTarget = null;
      return;
    }
    if (ringTarget !== target) {
      ringTarget = target;
      // Control theme: the HUD brackets close in on each new target.
      ring.classList.remove('is-locking');
      void ring.offsetWidth; // eslint-disable-line no-void
      ring.classList.add('is-locking');
      const radius = Number.parseFloat(getComputedStyle(target).borderTopLeftRadius) || 8;
      ring.style.borderRadius = `${Math.min(radius, rect.height / 2) + ringPadding}px`;
      ring.classList.toggle('is-field', target.matches('input, textarea'));
    }
    ring.style.width = `${rect.width + ringPadding * 2}px`;
    ring.style.height = `${rect.height + ringPadding * 2}px`;
    // Page coordinates, so the ring scrolls with the page instead of chasing it.
    ring.style.transform = `translate3d(${rect.left + scrollX - ringPadding}px, ${rect.top + scrollY - ringPadding}px, 0)`;
    if (!ring.classList.contains('is-visible')) {
      // Appear in place instead of flying in from the last position.
      ring.classList.add('no-glide');
      ring.classList.add('is-visible');
      void ring.offsetWidth; // eslint-disable-line no-void
      ring.classList.remove('no-glide');
    }
  }

  function trackRing() {
    trackUntil = performance.now() + trackFor;
    if (trackFrame) return;
    const loop = () => {
      placeRing();
      trackFrame = performance.now() < trackUntil ? requestAnimationFrame(loop) : 0;
    };
    trackFrame = requestAnimationFrame(loop);
  }

  function placeGlider() {
    const current = topBar?.querySelector('.nav-item[aria-current="page"]');
    if (!current) {
      glider.classList.remove('is-visible');
      return;
    }
    glider.style.width = `${current.offsetWidth}px`;
    glider.style.height = `${current.offsetHeight}px`;
    glider.style.transform = `translate3d(${current.offsetLeft}px, ${current.offsetTop}px, 0)`;
    glider.classList.add('is-visible');
  }

  // Parallax: the background drifts a little toward the focused control.
  function parallax() {
    const target = document.activeElement;
    if (level !== 'full' || !(target instanceof HTMLElement)) return;
    const rect = target.getBoundingClientRect();
    const x = ((rect.left + rect.width / 2) / innerWidth - 0.5) * 2;
    const y = ((rect.top + rect.height / 2) / innerHeight - 0.5) * 2;
    photoStage.style.setProperty('--px', Math.max(-1, Math.min(1, x)).toFixed(3));
    photoStage.style.setProperty('--py', Math.max(-1, Math.min(1, y)).toFixed(3));
  }

  // The robot eyes (the header logo and the home screen core) look toward the focused control at
  // every level. Only Full glides them there (control-theme.css); Reduced and Off just jump.
  let lookTarget = null;
  function look() {
    const target = document.activeElement;
    if (!(target instanceof HTMLElement) || !target.matches('[data-focus]')) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width) return;
    const x = ((rect.left + rect.width / 2) / innerWidth - 0.5) * 2;
    const y = ((rect.top + rect.height / 2) / innerHeight - 0.5) * 2;
    root.style.setProperty('--look-x', Math.max(-1, Math.min(1, x)).toFixed(3));
    root.style.setProperty('--look-y', Math.max(-1, Math.min(1, y)).toFixed(3));
    if (lookTarget === target) return;
    lookTarget = target;
    const readout = document.querySelector('[data-core-target]');
    if (readout) {
      const name = (target.getAttribute('aria-label') || target.querySelector('.card-title, strong')?.textContent
        || target.textContent || '').replace(/\s+/g, ' ').trim();
      readout.textContent = name ? `Target · ${name.length > 24 ? `${name.slice(0, 23)}…` : name}` : 'Standing by';
    }
  }

  // Weak hardware: when the first seconds of the background run below 30 frames a second, hold the
  // background still (data-fx="lite") and keep every other animation. ?fx=full turns the check off.
  let lite = false;
  let probed = false;
  function probe() {
    if (probed || new URLSearchParams(location.search).get('fx') === 'full') return;
    probed = true;
    let frames = 0;
    let start = 0;
    const count = (time) => {
      if (!animating()) {
        probed = false; // try again the next time the background runs
        return;
      }
      if (!start) start = time;
      frames += 1;
      if (time - start < 2500) requestAnimationFrame(count);
      else if ((frames / (time - start)) * 1000 < 30) {
        lite = true;
        root.dataset.fx = 'lite';
        syncPlayback();
      }
    };
    setTimeout(() => requestAnimationFrame(count), 600);
  }

  function animating() {
    return level === 'full' && booted && !document.hidden && !body.classList.contains('modal-open')
      && !body.classList.contains('standby') && !body.classList.contains('screensaver-on') && !body.classList.contains('app-expanded') && routeKind === 'section';
  }

  function syncPlayback() {
    const run = animating();
    background.toggleAttribute('data-paused', !run);
    if (run && !lite) {
      particles.start();
      probe();
    } else particles.stop();
    if (level !== 'full') particles.clear();
    clearInterval(photoTimer);
    photoTimer = run ? setInterval(nextPhoto, photoInterval) : 0;
  }

  function computeLevel() {
    let next = settings.animations ?? 'full';
    if (next === 'full' && (settings.reducedMotion || reduceQuery.matches)) next = 'reduced';
    return next;
  }

  function apply(nextSettings = settings) {
    settings = nextSettings;
    const next = computeLevel();
    const changed = next !== level || root.dataset.motion !== next;
    level = next;
    root.dataset.motion = level;
    root.toggleAttribute('data-reduced-motion', level !== 'full');
    if (changed) {
      syncPlayback();
      placeRing();
    }
    return level;
  }

  // Boot: a robotic power-on. The core's rings draw, the visor opens and the eye lights, the system
  // check lines report in, the Control TV logo is revealed, and the shell rises in.
  function boot({ onReveal } = {}) {
    const splash = document.getElementById('boot');
    return new Promise((resolve) => {
      const finish = () => {
        if (booted) return;
        booted = true;
        root.dataset.booted = '';
        splash?.remove();
        removeEventListener('keydown', skip, true);
        removeEventListener('pointerdown', skip, true);
        body.classList.remove('is-booting');
        syncPlayback();
        placeGlider();
        trackRing();
        requestAnimationFrame(look);
        resolve();
      };
      if (!splash || level === 'off') {
        finish();
        if (level !== 'off') onReveal?.();
        return;
      }
      body.classList.add('is-booting');
      const reveal = level === 'full' ? 2300 : 320;
      const fade = level === 'full' ? 520 : 220;
      let leaving = false;
      const leave = (delay) => {
        if (leaving) return;
        leaving = true;
        setTimeout(() => {
          splash.classList.add('is-leaving');
          body.classList.add('shell-intro');
          onReveal?.();
          setTimeout(() => body.classList.remove('shell-intro'), 1400);
          setTimeout(finish, fade);
        }, delay);
      };
      // Any key or press skips ahead. The key still reaches the interface.
      function skip() { leave(0); }
      addEventListener('keydown', skip, true);
      addEventListener('pointerdown', skip, true);
      splash.classList.add('is-playing');
      leave(reveal);
    });
  }

  // Page transitions with a staggered entrance for each block and each card in a row.
  let enterTimer;
  function enter(view, direction = 'forward') {
    if (!view) return;
    if (level === 'off') {
      lookTarget = null;
      requestAnimationFrame(look);
      return;
    }
    clearTimeout(enterTimer);
    view.classList.remove('view-enter');
    const blocks = [...view.children];
    if (blocks.length === 1 && blocks[0].children.length > 1) blocks.push(...blocks[0].children);
    blocks.slice(0, 14).forEach((node, index) => node.style.setProperty('--i', index));
    for (const row of view.querySelectorAll('[data-focus-row]')) {
      [...row.querySelectorAll(tiles)].slice(0, 10).forEach((card, index) => card.style.setProperty('--j', index));
    }
    view.dataset.enter = direction;
    void view.offsetWidth; // eslint-disable-line no-void -- restart the entrance animation
    view.classList.add('view-enter');
    enterTimer = setTimeout(() => view.classList.remove('view-enter'), 1400);
    lookTarget = null;
    requestAnimationFrame(look);
    trackRing();
    placeGlider();
  }

  // Clock digits roll when they change.
  function setClock(clock, text) {
    if (clock.textContent === text) return;
    const characters = [...text];
    const spans = [...clock.children];
    if (level === 'off' || spans.length !== characters.length) {
      clock.replaceChildren(...characters.map((character) => {
        const span = element('span', character === ':' ? 'clock-ch clock-colon' : 'clock-ch');
        span.textContent = character;
        return span;
      }));
      return;
    }
    characters.forEach((character, index) => {
      const span = spans[index];
      if (span.textContent === character) return;
      const next = element('span', `clock-ch${character === ':' ? ' clock-colon' : ' clock-tick'}`);
      next.textContent = character;
      span.replaceWith(next);
    });
  }

  function setRoute(kind) {
    routeKind = kind;
    syncPlayback();
  }

  addEventListener('focusin', () => {
    trackRing();
    parallax();
    look();
  });
  addEventListener('scroll', trackRing, { passive: true, capture: true });
  addEventListener('resize', () => {
    particles.resize();
    placeGlider();
    trackRing();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  reduceQuery.addEventListener?.('change', () => apply());
  new MutationObserver(() => {
    syncPlayback();
    trackRing();
  }).observe(body, { attributes: true, attributeFilter: ['class'] });

  return {
    apply,
    boot,
    enter,
    setClock,
    setRoute,
    placeGlider,
    trackRing,
    get level() { return level; },
    // For tests and diagnostics.
    debug: () => ({ level, booted, lite, particles: particles.count, running: particles.running }),
  };
}
