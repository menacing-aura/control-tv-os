import { actionButton } from '../../components/markup.js';
import { icon } from '../../scripts/icons.js';

const scenes = [
  { artwork: 'art-coast', title: 'Coastline', detail: 'Last light over the cliffs' },
  { artwork: 'art-desert', title: 'Dunes', detail: 'Shadows across the sand' },
  { artwork: 'art-night', title: 'Night sky', detail: 'A quiet city after dark' },
  { artwork: 'art-ridge', title: 'Ridge', detail: 'Morning above the valley' },
];
const interval = 12_000;
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

export function render() {
  return `<section class="ambient-app" aria-label="Ambient">
    <div class="ambient-stage" data-ambient-stage>
      ${scenes.map(({ artwork }, index) => `<span class="ambient-scene ${artwork}" data-ambient-scene="${index}"
        ${index === 0 ? 'data-active' : ''} aria-hidden="true"></span>`).join('')}
      <div class="ambient-overlay">
        <time class="ambient-time" data-ambient-time>${timeFormat.format(new Date())}</time>
        <p class="ambient-date" data-ambient-date>${dateFormat.format(new Date())}</p>
      </div>
      <p class="ambient-caption" data-ambient-caption role="status"><strong>${scenes[0].title}</strong> ${scenes[0].detail}</p>
    </div>
    <div class="action-row ambient-controls" data-focus-row>
      ${actionButton('ambient-step', '-1', 'Previous', 'chevron-left', false, 'data-remote="previous rewind"')}
      ${actionButton('ambient-toggle', 'toggle', 'Pause', 'pause', true, 'data-initial-focus data-remote="playPause"')}
      ${actionButton('ambient-step', '1', 'Next', 'chevron-right', false, 'data-remote="next fastForward"')}
      ${actionButton('ambient-expand', 'expand', 'Full screen', 'display', false, 'aria-pressed="false"')}
    </div>
  </section>`;
}

export function mount({ root, on }) {
  const toggle = root.querySelector('[data-action="ambient-toggle"]');
  const expand = root.querySelector('[data-action="ambient-expand"]');
  let index = 0;
  let playing = true;
  let timer;

  function show(next) {
    index = (next + scenes.length) % scenes.length;
    for (const scene of root.querySelectorAll('[data-ambient-scene]')) {
      scene.toggleAttribute('data-active', Number(scene.dataset.ambientScene) === index);
    }
    root.querySelector('[data-ambient-caption]').innerHTML = `<strong>${scenes[index].title}</strong> ${scenes[index].detail}`;
  }

  function schedule() {
    clearInterval(timer);
    if (playing) timer = setInterval(() => show(index + 1), interval);
  }

  function setLabel(button, title, glyph) {
    button.querySelector('span').textContent = title;
    button.querySelector('.icon').outerHTML = icon(glyph);
  }

  function setExpanded(value) {
    document.documentElement.classList.toggle('app-expanded', value);
    expand.setAttribute('aria-pressed', String(value));
    setLabel(expand, value ? 'Exit full screen' : 'Full screen', value ? 'close' : 'display');
    window.scrollTo(0, 0);
  }

  const clock = setInterval(() => {
    const now = new Date();
    root.querySelector('[data-ambient-time]').textContent = timeFormat.format(now);
    root.querySelector('[data-ambient-date]').textContent = dateFormat.format(now);
  }, 1000);

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'ambient-step') {
      show(index + Number(id));
      schedule();
    } else if (action === 'ambient-toggle') {
      playing = !playing;
      setLabel(toggle, playing ? 'Pause' : 'Play', playing ? 'pause' : 'play');
      schedule();
    } else if (action === 'ambient-expand') {
      setExpanded(!document.documentElement.classList.contains('app-expanded'));
    }
  });

  schedule();
  return {
    unmount() {
      clearInterval(timer);
      clearInterval(clock);
      document.documentElement.classList.remove('app-expanded');
    },
    back() {
      if (!document.documentElement.classList.contains('app-expanded')) return false;
      setExpanded(false);
      return true;
    },
  };
}
