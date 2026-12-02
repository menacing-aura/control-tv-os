import { actionButton, button, escapeHTML, iconButton } from '../components/markup.js';
import { icon } from '../scripts/icons.js';
import { pageHeading, renderKeyboard } from '../scripts/views.js';

const targetOrder = [4, 8, 2, 6, 1, 7, 0, 5, 3];

function browserPage({ address = '', keyboardOpen = false }) {
  return `
    <form id="browser-form" class="utility-panel">
      <label for="browser-address">Web address</label>
      <div class="search-input-wrap" data-focus-row>${icon('globe')}
        <input id="browser-address" name="address" type="text" inputmode="url" placeholder="example.com"
          autocomplete="off" spellcheck="false" value="${escapeHTML(address)}" required data-focus data-empty-back>
      </div>
      <div class="action-row" data-focus-row>
        <button type="submit" class="action-button primary" data-focus>${icon('chevron-right')}<span>Open address</span></button>
        ${iconButton('browser-keyboard', 'toggle', 'On-screen keyboard', 'keyboard',
          `aria-expanded="${keyboardOpen}" aria-controls="browser-keyboard"`)}
      </div>
      <div id="browser-keyboard" class="search-keyboard" aria-label="On-screen keyboard" ${keyboardOpen ? '' : 'hidden'}>
        ${renderKeyboard('browser-key', 'browser-keyboard', ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM', '.:/-_%?&=@#'])}
      </div>
      <p id="browser-message" class="panel-note" role="status">Addresses open in a new browser tab.</p>
    </form>`;
}

function filesPage() {
  return `<section class="utility-panel" aria-labelledby="local-files">
    <h2 id="local-files">Local media files</h2>
    <p class="panel-copy">Choose video, audio, or image files to add to Media for this session.</p>
    <input type="file" data-media-file accept="video/*,audio/*,image/*" multiple hidden>
    <div class="action-row" data-focus-row>
      ${actionButton('media-picker', 'files', 'Choose files', 'folder', true)}
      ${actionButton('app', 'app-media', 'Open Media', 'media')}
    </div>
  </section>`;
}

function gamesPage({ score = 0 }) {
  const rows = [0, 3, 6].map((start) => `<div class="practice-row" data-focus-row>
    ${[start, start + 1, start + 2].map((tile) => {
      const lit = tile === targetOrder[score % targetOrder.length];
      return button('practice', tile, '<span aria-hidden="true"></span>', 'practice-tile',
        `data-lit="${lit}" aria-label="Tile ${tile + 1}${lit ? ', lit' : ''}"`);
    }).join('')}
  </div>`).join('');
  return `<section class="utility-panel" aria-labelledby="remote-practice">
    <h2 id="remote-practice">Remote practice</h2>
    <p class="panel-copy">Move to the lit tile and press Enter.</p>
    <div class="practice-grid">${rows}</div>
    <p id="practice-score" role="status">Score ${score}</p>
    <div class="action-row" data-focus-row>
      ${actionButton('practice', 'reset', 'Reset score', 'remote')}
      ${actionButton('control', 'inputs', 'Choose a source', 'input')}
    </div>
  </section>`;
}

export function renderUtility(app, route) {
  const body = { browser: browserPage, files: filesPage, games: gamesPage }[app.entry];
  return pageHeading({ title: app.name, description: app.description, icon: app.icon }) + body(route);
}

export function updatePractice(root, route, id) {
  if (id === 'reset') route.score = 0;
  else if (Number(id) === targetOrder[(route.score || 0) % targetOrder.length]) route.score = (route.score || 0) + 1;
  else return;

  for (const tile of root.querySelectorAll('.practice-tile')) {
    const number = Number(tile.dataset.id);
    const lit = number === targetOrder[route.score % targetOrder.length];
    tile.dataset.lit = String(lit);
    tile.setAttribute('aria-label', `Tile ${number + 1}${lit ? ', lit' : ''}`);
  }
  root.querySelector('#practice-score').textContent = `Score ${route.score}`;
}

export function submitAddress(form) {
  const input = form.elements.address;
  const message = form.querySelector('#browser-message');
  const text = input.value.trim();
  try {
    const url = new URL(/^[a-z][\w+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new TypeError('Invalid address');
    window.open(url.href, '_blank', 'noopener,noreferrer');
    message.textContent = 'Addresses open in a new browser tab.';
  } catch {
    message.textContent = 'Enter a valid HTTP or HTTPS address.';
  }
}

export function appendKey(input, id) {
  if (id === 'delete') input.value = [...input.value].slice(0, -1).join('');
  else input.value += id === 'space' ? ' ' : id;
}
