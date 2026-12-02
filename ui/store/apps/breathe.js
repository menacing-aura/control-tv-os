import { actionButton } from '../../components/markup.js';
import { icon } from '../../scripts/icons.js';

const phases = [
  { label: 'Breathe in', seconds: 4, scale: 1 },
  { label: 'Hold', seconds: 4, scale: 1 },
  { label: 'Breathe out', seconds: 6, scale: 0.55 },
];
const lengths = [1, 3, 5];

function clock(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function render({ data }) {
  const minutes = lengths.includes(data.minutes) ? data.minutes : 1;
  return `<section class="utility-panel store-panel breathe-app" aria-label="Breathe">
    <div class="breathe-stage">
      <span class="breathe-circle" data-breathe-circle aria-hidden="true"></span>
      <div class="breathe-copy" role="status">
        <strong data-breathe-phase>Ready</strong>
        <span data-breathe-time>${clock(minutes * 60_000)}</span>
      </div>
    </div>
    <div class="action-row" data-focus-row>
      ${lengths.map((length) => actionButton('breathe-length', length, `${length} min`, '', false,
        `aria-pressed="${length === minutes}"`)).join('')}
      ${actionButton('breathe-toggle', 'toggle', 'Start', 'play', true, 'data-initial-focus')}
    </div>
    <p class="panel-note">Follow the circle. In for 4, hold for 4, out for 6.</p>
  </section>`;
}

export function mount({ root, on, load, save, notify }) {
  const circle = root.querySelector('[data-breathe-circle]');
  const phaseLabel = root.querySelector('[data-breathe-phase]');
  const timeLabel = root.querySelector('[data-breathe-time]');
  const toggle = root.querySelector('[data-action="breathe-toggle"]');
  let minutes = lengths.includes(load().minutes) ? load().minutes : 1;
  let session;

  function setToggle(running) {
    toggle.querySelector('span').textContent = running ? 'Stop' : 'Start';
    toggle.querySelector('.icon').outerHTML = icon(running ? 'close' : 'play');
  }

  function stop(finished = false) {
    if (!session) return;
    clearInterval(session.timer);
    clearTimeout(session.phaseTimer);
    session = null;
    setToggle(false);
    circle.style.transitionDuration = '1.2s';
    circle.style.transform = 'scale(0.55)';
    phaseLabel.textContent = finished ? 'Well done' : 'Ready';
    timeLabel.textContent = clock(minutes * 60_000);
    if (finished) notify('Breathing session complete', { detail: `${minutes} min`, icon: 'breathe', key: 'breathe' });
  }

  function runPhase(index) {
    if (!session) return;
    const phase = phases[index % phases.length];
    phaseLabel.textContent = phase.label;
    circle.style.transitionDuration = `${phase.seconds}s`;
    circle.style.transform = `scale(${phase.scale})`;
    session.phaseTimer = setTimeout(() => runPhase(index + 1), phase.seconds * 1000);
  }

  function start() {
    session = { end: Date.now() + minutes * 60_000 };
    setToggle(true);
    session.timer = setInterval(() => {
      const left = session.end - Date.now();
      timeLabel.textContent = clock(left);
      if (left <= 0) stop(true);
    }, 250);
    runPhase(0);
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    if (target.dataset.action === 'breathe-toggle') {
      if (session) stop();
      else start();
    } else if (target.dataset.action === 'breathe-length') {
      minutes = Number(target.dataset.id);
      save({ minutes });
      for (const item of root.querySelectorAll('[data-action="breathe-length"]')) {
        item.setAttribute('aria-pressed', String(Number(item.dataset.id) === minutes));
      }
      if (session) stop();
      timeLabel.textContent = clock(minutes * 60_000);
    }
  });

  circle.style.transform = 'scale(0.55)';
  return { unmount: () => stop(), pause: () => stop() };
}
