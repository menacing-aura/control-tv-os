import { actionButton, button, escapeHTML } from '../../components/markup.js';

const cities = [
  { name: 'New York', zone: 'America/New_York' },
  { name: 'Los Angeles', zone: 'America/Los_Angeles' },
  { name: 'London', zone: 'Europe/London' },
  { name: 'Paris', zone: 'Europe/Paris' },
  { name: 'Tokyo', zone: 'Asia/Tokyo' },
  { name: 'Sydney', zone: 'Australia/Sydney' },
];
const tabs = [
  { id: 'world', title: 'World clock' },
  { id: 'stopwatch', title: 'Stopwatch' },
  { id: 'timer', title: 'Timer' },
];
const presets = [1, 5, 10, 15];

// Stopwatch and timer keep running while you visit other screens.
const watch = { started: 0, elapsed: 0, running: false, laps: [] };
const timer = { length: 5 * 60_000, remaining: 5 * 60_000, deadline: 0, running: false, alarm: 0 };
let tab = 'world';

function duration(ms, tenths = false) {
  const total = Math.max(0, ms);
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor(total / 60_000) % 60;
  const seconds = Math.floor(total / 1000) % 60;
  const pad = (value) => String(value).padStart(2, '0');
  const clock = `${hours ? `${hours}:${pad(minutes)}` : pad(minutes)}:${pad(seconds)}`;
  return tenths ? `${clock}.${Math.floor(total / 100) % 10}` : clock;
}

function watchTime() {
  return watch.elapsed + (watch.running ? Date.now() - watch.started : 0);
}

function timerTime() {
  return timer.running ? Math.max(0, timer.deadline - Date.now()) : timer.remaining;
}

function cityTime(zone) {
  const now = new Date();
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(now);
  const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: zone }).format(now);
  return { time, day };
}

function worldView() {
  const now = new Date();
  const local = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(now);
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  const rows = [0, 3].map((start) => `<div class="card-row clock-cities">
    ${cities.slice(start, start + 3).map(({ name, zone }) => {
      const { time, day } = cityTime(zone);
      return `<div class="clock-city"><span class="card-meta">${escapeHTML(name)}</span>
        <strong class="clock-city-time" data-clock-zone="${zone}">${time}</strong>
        <span class="card-meta" data-clock-day="${zone}">${day}</span></div>`;
    }).join('')}
  </div>`).join('');
  return `<div class="clock-face">
      <p class="clock-big" data-clock-local>${local}</p>
      <p class="panel-note" data-clock-date>${date}</p>
    </div>
    <div class="shelf-grid">${rows}</div>`;
}

function stopwatchView() {
  return `<div class="clock-face"><p class="clock-big" data-watch>${duration(watchTime(), true)}</p></div>
    <div class="action-row" data-focus-row>
      ${actionButton('watch-toggle', 'toggle', watch.running ? 'Pause' : 'Start', watch.running ? 'pause' : 'play', true, 'data-clock-primary')}
      ${actionButton('watch-lap', 'lap', 'Lap', 'clock')}
      ${actionButton('watch-reset', 'reset', 'Reset', 'refresh')}
    </div>
    <ol class="clock-laps" data-watch-laps>${lapList()}</ol>`;
}

function lapList() {
  return watch.laps.map((lap, index) => `<li><span>Lap ${watch.laps.length - index}</span><span>${duration(lap, true)}</span></li>`).join('');
}

function timerView() {
  return `<div class="clock-face"><p class="clock-big" data-timer>${duration(timerTime())}</p>
      <p class="panel-note" data-timer-note>${timer.running ? 'Timer running' : 'Choose a length, then press Start.'}</p></div>
    <div class="action-row" data-focus-row>
      ${presets.map((minutes) => actionButton('timer-preset', minutes, `${minutes} min`, '', false,
        `aria-pressed="${timer.length === minutes * 60_000}"`)).join('')}
      ${actionButton('timer-adjust', '-60', '−1 min', '', false, 'aria-label="Subtract one minute"')}
      ${actionButton('timer-adjust', '60', '+1 min', '', false, 'aria-label="Add one minute"')}
    </div>
    <div class="action-row" data-focus-row>
      ${actionButton('timer-toggle', 'toggle', timer.running ? 'Pause' : 'Start', timer.running ? 'pause' : 'play', true, 'data-clock-primary')}
      ${actionButton('timer-reset', 'reset', 'Reset', 'refresh')}
    </div>`;
}

function body() {
  return { world: worldView, stopwatch: stopwatchView, timer: timerView }[tab]();
}

export function render() {
  return `<section class="utility-panel store-panel clock-app" aria-label="Clock and timers">
    <div class="library-tabs" data-focus-row>
      ${tabs.map(({ id, title }) => button('clock-tab', id, title, 'media-tab',
        `aria-pressed="${id === tab}" ${id === tab ? 'data-initial-focus' : ''}`)).join('')}
    </div>
    <div class="clock-body" data-clock-body>${body()}</div>
  </section>`;
}

export function mount({ root, on, focus, notify }) {
  const container = root.querySelector('[data-clock-body]');

  function scheduleAlarm() {
    clearTimeout(timer.alarm);
    if (!timer.running) return;
    timer.alarm = setTimeout(() => {
      timer.running = false;
      timer.remaining = timer.length;
      notify('Timer finished', { detail: duration(timer.length), icon: 'clock', key: 'store-timer', timeout: 8000 });
      if (container.isConnected && tab === 'timer') redraw('[data-clock-primary]');
    }, timer.deadline - Date.now());
  }

  function redraw(selector) {
    container.innerHTML = body();
    if (selector) focus(container.querySelector(selector));
  }

  function refresh() {
    if (tab === 'world') {
      const now = new Date();
      container.querySelector('[data-clock-local]').textContent = new Intl.DateTimeFormat(undefined,
        { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(now);
      for (const { zone } of cities) {
        const { time, day } = cityTime(zone);
        container.querySelector(`[data-clock-zone="${zone}"]`).textContent = time;
        container.querySelector(`[data-clock-day="${zone}"]`).textContent = day;
      }
    } else if (tab === 'stopwatch') {
      container.querySelector('[data-watch]').textContent = duration(watchTime(), true);
    } else {
      container.querySelector('[data-timer]').textContent = duration(timerTime());
    }
  }

  const interval = setInterval(refresh, 100);

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    const focusSame = `[data-action="${action}"][data-id="${CSS.escape(id)}"]`;
    if (action === 'clock-tab') {
      tab = id;
      for (const item of root.querySelectorAll('[data-action="clock-tab"]')) {
        item.setAttribute('aria-pressed', String(item.dataset.id === id));
      }
      redraw();
    } else if (action === 'watch-toggle') {
      if (watch.running) watch.elapsed = watchTime();
      else watch.started = Date.now();
      watch.running = !watch.running;
      redraw(focusSame);
    } else if (action === 'watch-lap') {
      if (!watchTime()) return;
      watch.laps = [watchTime(), ...watch.laps].slice(0, 5);
      container.querySelector('[data-watch-laps]').innerHTML = lapList();
    } else if (action === 'watch-reset') {
      Object.assign(watch, { started: 0, elapsed: 0, running: false, laps: [] });
      redraw(focusSame);
    } else if (action === 'timer-preset' || action === 'timer-adjust') {
      if (timer.running) return;
      const next = action === 'timer-preset' ? Number(id) * 60_000 : timer.remaining + Number(id) * 1000;
      timer.length = Math.max(60_000, Math.min(99 * 60_000, next));
      timer.remaining = timer.length;
      redraw(focusSame);
    } else if (action === 'timer-toggle') {
      if (timer.running) timer.remaining = timerTime();
      else timer.deadline = Date.now() + timer.remaining;
      timer.running = !timer.running;
      scheduleAlarm();
      redraw(focusSame);
    } else if (action === 'timer-reset') {
      timer.running = false;
      timer.remaining = timer.length;
      scheduleAlarm();
      redraw(focusSame);
    }
  });

  return { unmount: () => clearInterval(interval) };
}
