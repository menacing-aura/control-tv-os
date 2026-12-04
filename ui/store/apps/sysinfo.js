import { button, escapeHTML } from '../../components/markup.js';
import { listApps } from '../../core/app-registry.js';
import { currentKeymap } from '../../core/keymap.js';
import { hasBridge } from '../../core/launcher.js';

// System Info: what the device reports about itself, plus a remote tester that shows the key name,
// code, and Control Room TV OS action for every button pressed. TV makers use it to check a new remote.
const tabs = [
  { id: 'overview', title: 'Control Room TV OS' },
  { id: 'display', title: 'Display' },
  { id: 'device', title: 'Device' },
  { id: 'remote', title: 'Remote test' },
];
const idleLimit = 20_000;
const backWindow = 1500;
let tab = 'overview';

function version() {
  const el = document.querySelector('.version');
  return el?.dataset.version || el?.textContent.match(/\d+\.\d+\.\d+/)?.[0] || 'Unknown';
}

function browserName() {
  const brands = navigator.userAgentData?.brands?.filter(({ brand }) => !/not.?a.?brand/i.test(brand)) ?? [];
  const named = brands.find(({ brand }) => !/^Chromium$/i.test(brand)) ?? brands[0];
  if (named) return `${named.brand} ${named.version}`;
  const match = navigator.userAgent.match(/(Firefox|Edg|Chrome|Version)\/(\d+)/);
  if (!match) return 'Unknown';
  return `${{ Edg: 'Edge', Version: 'Safari' }[match[1]] ?? match[1]} ${match[2]}`;
}

function platform() {
  return navigator.userAgentData?.platform || navigator.platform || 'Unknown';
}

function facts(rows) {
  return `<dl class="sysinfo-facts">${rows.map(([term, value, key]) => `<div><dt>${escapeHTML(term)}</dt>
    <dd${key ? ` data-sysinfo="${key}"` : ''}>${escapeHTML(value)}</dd></div>`).join('')}</dl>`;
}

function overview() {
  const keymap = currentKeymap();
  const installed = listApps().filter((app) => app.store).length;
  return facts([
    ['Version', version()],
    ['Running as', hasBridge() ? 'Control Room TV OS device session' : 'Browser preview'],
    ['Apps', `${listApps().length} (${installed} from App Store)`],
    ['Keymap', keymap.custom ? `${keymap.name || 'Custom'} · ${keymap.source}` : 'Default'],
    ['Session time', '—', 'uptime'],
    ['Language', navigator.language || 'Unknown'],
  ]);
}

function display() {
  const { width, height, colorDepth } = screen;
  const ratio = window.devicePixelRatio || 1;
  const hdr = matchMedia('(dynamic-range: high)').matches ? 'Yes' : 'No';
  const gamut = ['rec2020', 'p3', 'srgb'].find((value) => matchMedia(`(color-gamut: ${value})`).matches) ?? 'Unknown';
  return facts([
    ['Screen', `${Math.round(width * ratio)} × ${Math.round(height * ratio)} pixels`],
    ['Interface size', `${innerWidth} × ${innerHeight} at ${ratio}× scale`],
    ['Refresh rate', 'Measuring…', 'refresh'],
    ['Color depth', `${colorDepth}-bit`],
    ['HDR', hdr],
    ['Color gamut', gamut === 'p3' ? 'Display P3' : gamut === 'rec2020' ? 'Rec. 2020' : gamut === 'srgb' ? 'sRGB' : gamut],
  ]);
}

function device() {
  return facts([
    ['Browser engine', browserName()],
    ['Platform', platform()],
    ['Processor threads', navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : 'Not reported'],
    ['Memory', navigator.deviceMemory ? `About ${navigator.deviceMemory} GB` : 'Not reported'],
    ['Storage for Control Room TV OS', 'Checking…', 'storage'],
    ['Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown'],
  ]);
}

function remoteTest() {
  return `<div class="sysinfo-remote">
    ${button('sysinfo-test', 'pad', `<span class="sysinfo-pad-title" data-test-title>Press Enter to start</span>
      <span class="sysinfo-pad-key" data-test-key>—</span>
      <span class="sysinfo-pad-action" data-test-action>Every button you press shows up here.</span>`,
    'sysinfo-pad', 'aria-label="Remote test. Press Enter to start." data-initial-focus')}
    <div class="sysinfo-log-wrap">
      <h3>Pressed</h3>
      <ol class="sysinfo-log" data-test-log><li class="sysinfo-empty">Nothing yet.</li></ol>
      <p class="panel-note">While the test runs, buttons do nothing else. Press Back twice quickly, or wait ${idleLimit / 1000} seconds, to stop.</p>
    </div>
  </div>`;
}

function body() {
  return { overview, display, device, remote: remoteTest }[tab]();
}

export function render() {
  return `<section class="utility-panel store-panel sysinfo-app" aria-label="System Info">
    <div class="library-tabs" data-focus-row>
      ${tabs.map(({ id, title }) => button('sysinfo-tab', id, title, 'media-tab',
        `aria-pressed="${id === tab}" ${id === tab ? 'data-initial-focus' : ''}`)).join('')}
    </div>
    <div class="sysinfo-body" data-sysinfo-body>${body()}</div>
  </section>`;
}

function describe(event) {
  const action = currentKeymap().actionFor(event);
  const entry = action && currentKeymap().list().find(({ id }) => id === action);
  return {
    key: event.key === ' ' ? 'Space' : event.key,
    code: event.code || '—',
    keyCode: event.keyCode || 0,
    action: entry ? entry.label : 'No Control Room TV OS action',
  };
}

export function mount({ root, on, focus }) {
  const container = root.querySelector('[data-sysinfo-body]');
  const started = performance.now();
  let testing = false;
  let idle;
  let lastBack = 0;
  let frame;

  function fill() {
    const uptime = container.querySelector('[data-sysinfo="uptime"]');
    if (uptime) {
      const minutes = Math.floor((performance.now() - started) / 60_000);
      const total = Math.floor(performance.now() / 60_000);
      uptime.textContent = `${total} min since start${minutes ? ` · ${minutes} min in System Info` : ''}`;
    }
    const refresh = container.querySelector('[data-sysinfo="refresh"]');
    if (refresh) measureRefresh(refresh);
    const storage = container.querySelector('[data-sysinfo="storage"]');
    if (storage) {
      if (!navigator.storage?.estimate) storage.textContent = 'Not reported';
      else void navigator.storage.estimate().then(({ usage = 0, quota = 0 }) => {
        const mb = (bytes) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(0.1, bytes / 1e6).toFixed(1)} MB`;
        if (storage.isConnected) storage.textContent = quota ? `${mb(usage)} used of ${mb(quota)} available` : 'Not reported';
      }).catch(() => { storage.textContent = 'Not reported'; });
    }
  }

  // Counts animation frames for half a second.
  function measureRefresh(target) {
    cancelAnimationFrame(frame);
    const times = [];
    const step = (time) => {
      times.push(time);
      if (time - times[0] < 500 && target.isConnected) frame = requestAnimationFrame(step);
      else if (target.isConnected && times.length > 2) {
        const rate = ((times.length - 1) * 1000) / (times.at(-1) - times[0]);
        const common = [24, 30, 50, 60, 75, 90, 100, 120, 144, 165, 240].reduce((a, b) => Math.abs(b - rate) < Math.abs(a - rate) ? b : a);
        target.textContent = `About ${Math.abs(common - rate) < 4 ? common : Math.round(rate)} Hz`;
      }
    };
    frame = requestAnimationFrame(step);
  }

  function redraw() {
    stopTest();
    container.innerHTML = body();
    fill();
  }

  function pad() {
    return container.querySelector('[data-action="sysinfo-test"]');
  }

  function setPad(title, key, action) {
    const element = pad();
    if (!element) return;
    element.querySelector('[data-test-title]').textContent = title;
    element.querySelector('[data-test-key]').textContent = key;
    element.querySelector('[data-test-action]').textContent = action;
  }

  function startTest() {
    testing = true;
    lastBack = 0;
    pad()?.classList.add('is-testing');
    pad()?.setAttribute('aria-label', 'Remote test running. Press any button. Press Back twice to stop.');
    setPad('Listening… press any button', '—', 'Press Back twice quickly to stop.');
    container.querySelector('[data-test-log]').innerHTML = '';
    armIdle();
  }

  function stopTest(title = 'Press Enter to start') {
    if (!testing) return;
    testing = false;
    clearTimeout(idle);
    const element = pad();
    if (!element) return;
    element.classList.remove('is-testing');
    element.setAttribute('aria-label', 'Remote test. Press Enter to start.');
    element.querySelector('[data-test-title]').textContent = title;
  }

  function armIdle() {
    clearTimeout(idle);
    idle = setTimeout(() => stopTest('Stopped after 20 seconds · Press Enter to start again'), idleLimit);
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    if (target.dataset.action === 'sysinfo-tab') {
      tab = target.dataset.id;
      for (const item of root.querySelectorAll('[data-action="sysinfo-tab"]')) {
        item.setAttribute('aria-pressed', String(item.dataset.id === tab));
      }
      redraw();
    } else if (target.dataset.action === 'sysinfo-test' && !testing) {
      startTest();
    }
  });

  // While the test runs, every key is caught here first and does nothing else.
  on(window, 'keydown', (event) => {
    if (!testing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const info = describe(event);
    setPad('Listening… press any button', info.key, info.action);
    const log = container.querySelector('[data-test-log]');
    const row = document.createElement('li');
    row.innerHTML = `<kbd>${escapeHTML(info.key)}</kbd><span>${escapeHTML(info.code)} · ${info.keyCode}</span><strong>${escapeHTML(info.action)}</strong>`;
    log.prepend(row);
    while (log.children.length > 6) log.lastElementChild.remove();
    armIdle();
    if (currentKeymap().actionFor(event) === 'back' && !event.repeat) {
      const now = performance.now();
      if (now - lastBack < backWindow) {
        stopTest('Test stopped · Press Enter to start again');
        focus(pad());
      }
      lastBack = now;
    }
  }, { capture: true });
  on(window, 'keyup', (event) => {
    if (testing) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true });

  const timer = setInterval(() => {
    const uptime = container.querySelector('[data-sysinfo="uptime"]');
    if (uptime) fill();
  }, 30_000);
  fill();

  return {
    unmount() {
      testing = false;
      clearTimeout(idle);
      clearInterval(timer);
      cancelAnimationFrame(frame);
    },
    pause: () => stopTest(),
    back() {
      if (!testing) return false;
      stopTest();
      return true;
    },
  };
}
