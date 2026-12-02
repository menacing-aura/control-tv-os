import { actionButton, escapeHTML } from '../../components/markup.js';
import { launchService } from '../../core/launcher.js';
import { icon } from '../../scripts/icons.js';

// Streaming services refuse to load inside another page, so this app is a launch screen.
// It opens the real service as soon as it mounts and offers Back and Open again.

const copy = {
  opening: (name) => ({ label: 'Opening', title: `Opening ${name}…`, note: 'Starting the service. This takes a moment.' }),
  native: (name) => ({ label: 'Open', title: `${name} is on screen`, note: `Close ${name} to come back to Control OS.` }),
  window: (name) => ({ label: 'Open', title: `${name} opened in a new window`, note: 'Return here when you’re done, or select Open again to bring it back.' }),
  blocked: (name) => ({ label: 'Pop-up blocked', title: `${name} couldn’t open`, note: `The browser blocked the new window. Select Open to try again, or allow pop-ups for Control OS.` }),
};

export function render({ app }) {
  const name = escapeHTML(app.name);
  return `<section class="utility-panel store-panel streaming-app tone-${app.tone}" data-stream-state="opening"
      aria-label="${name}" aria-busy="true">
    <div class="streaming-stage ${app.artwork ?? 'art-night'}">
      <span class="streaming-tile" aria-hidden="true">${icon(app.icon)}</span>
      <div class="streaming-copy" role="status">
        <p class="hero-label"><span></span> <b data-stream-label>Opening</b></p>
        <h2 class="streaming-title" data-stream-title>Opening ${name}…</h2>
        <p class="panel-note" data-stream-note>Starting the service. This takes a moment.</p>
        <span class="streaming-progress" aria-hidden="true"><span></span></span>
      </div>
    </div>
    <div class="action-row" data-focus-row>
      ${actionButton('close', 'streaming-back', 'Back', 'back', false, 'data-initial-focus data-stream-back')}
      ${actionButton('streaming-open', app.id, 'Open again', 'chevron-right', true, 'data-stream-open')}
    </div>
    <p class="panel-note streaming-fineprint">Opens ${escapeHTML(app.launch.label)} · Uses your own ${name} account · Needs an internet connection</p>
  </section>`;
}

export function mount({ app, root, on, notify, focus, signal }) {
  const panel = root.querySelector('.streaming-app');
  const label = panel.querySelector('[data-stream-label]');
  const title = panel.querySelector('[data-stream-title]');
  const note = panel.querySelector('[data-stream-note]');
  const back = panel.querySelector('[data-stream-back]');
  const open = panel.querySelector('[data-stream-open]');

  function show(state) {
    const text = copy[state](app.name);
    panel.dataset.streamState = state;
    panel.setAttribute('aria-busy', String(state === 'opening'));
    label.textContent = text.label;
    title.textContent = text.title;
    note.textContent = text.note;
    open.querySelector('span').textContent = state === 'blocked' ? 'Open' : 'Open again';
    open.disabled = state === 'opening';
    if (state === 'blocked') {
      focus(open);
      notify('Pop-up blocked', { detail: `Select Open to start ${app.name}.`, icon: 'close', key: `launch-${app.id}` });
    } else if (state === 'opening' && document.activeElement === open) focus(back);
  }

  function start() {
    show('opening');
    void launchService(app, { signal }).then((result) => {
      if (!signal.aborted && copy[result]) show(result);
    });
  }

  // Each press is a fresh user gesture, so the browser allows the new window again.
  on(open, 'click', start);
  start();
}
