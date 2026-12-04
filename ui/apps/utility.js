import { actionButton, button, escapeHTML, iconButton } from '../components/markup.js';
import { hasBridge, openWebPage } from '../core/launcher.js';
import { icon } from '../scripts/icons.js';
import { pageHeading, renderKeyboard } from '../scripts/views.js';

const targetOrder = [4, 8, 2, 6, 1, 7, 0, 5, 3];

// Quick-launch tiles. Marks are original lettering, not the services' logos.
export const bookmarks = [
  { id: 'google', name: 'Google', url: 'https://www.google.com/', mark: 'G', hue: 'sky' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/', mark: '▶', hue: 'ember' },
  { id: 'wikipedia', name: 'Wikipedia', url: 'https://www.wikipedia.org/', mark: 'W', hue: 'silver' },
  { id: 'duckduckgo', name: 'DuckDuckGo', url: 'https://duckduckgo.com/', mark: 'D', hue: 'sunset' },
  { id: 'github', name: 'GitHub', url: 'https://github.com/', mark: '</>', hue: 'violet' },
  { id: 'reddit', name: 'Reddit', url: 'https://www.reddit.com/', mark: 'R', hue: 'flame' },
  { id: 'twitch', name: 'Twitch', url: 'https://www.twitch.tv/', mark: 'T', hue: 'grape' },
  { id: 'open-meteo', name: 'Open-Meteo', url: 'https://open-meteo.com/', mark: '☀', hue: 'lime' },
];

function bookmarkTile(item) {
  const host = new URL(item.url).hostname.replace(/^www\./, '');
  return button('browse-bookmark', item.id, `
    <span class="bookmark-mark hue-${item.hue}" aria-hidden="true">${escapeHTML(item.mark)}</span>
    <span class="bookmark-copy"><strong class="card-title">${escapeHTML(item.name)}</strong>
      <span class="card-meta">${escapeHTML(host)}</span></span>`, 'bookmark-tile', `aria-label="Open ${escapeHTML(item.name)}"`);
}

function browserNote() {
  return hasBridge()
    ? 'Pages open full screen in their own browser window. Press Alt+F4 there to come back.'
    : 'Addresses open in a new browser tab.';
}

function browserPage({ address = '', keyboardOpen = false }) {
  const rows = [0, 4].map((start) => `<div class="card-row bookmark-row" data-focus-row>
    ${bookmarks.slice(start, start + 4).map(bookmarkTile).join('')}</div>`).join('');
  return `<div class="browser-layout">
    <form id="browser-form" class="utility-panel browser-panel">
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
      <p id="browser-message" class="panel-note" role="status">${browserNote()}</p>
    </form>
    <section class="content-block bookmarks" aria-labelledby="bookmarks-title">
      <div class="section-heading"><h2 id="bookmarks-title">Quick launch</h2></div>
      <div class="shelf-grid">${rows}</div>
    </section>
  </div>`;
}

function filesPage() {
  return `<section class="utility-panel" aria-labelledby="local-files">
    <h2 id="local-files">Local media files</h2>
    <p class="panel-copy">Choose video, audio, or image files to add to Media for this session.</p>
    <input type="file" data-media-file accept="video/*,audio/*,image/*" multiple hidden>
    <div class="action-row" data-focus-row>
      ${actionButton('media-picker', 'files', 'Choose files', 'folder', true)}
      ${actionButton('app', 'app-media', 'Open Media', 'media')}
      ${actionButton('hub-open', 'files', 'File Manager: drives and shares', 'folder')}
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

async function openAddress(text, message, notify, label) {
  const result = await openWebPage(text);
  if (result === 'invalid') {
    if (message?.isConnected) message.textContent = 'Enter a valid HTTP or HTTPS address.';
    return result;
  }
  if (message?.isConnected) message.textContent = browserNote();
  notify?.(result === 'native' ? `Opening ${label}` : `${label} opened in a new tab`, {
    detail: result === 'native' ? 'Full-screen browser' : 'Browser preview', icon: 'globe', key: 'browser',
  });
  return result;
}

export function submitAddress(form, notify) {
  const text = form.elements.address.value.trim();
  let label = text;
  try { label = new URL(/^https?:/i.test(text) ? text : `https://${text}`).hostname.replace(/^www\./, ''); } catch { /* shown as typed */ }
  return openAddress(text, form.querySelector('#browser-message'), notify, label);
}

export function openBookmark(id, root, notify) {
  const item = bookmarks.find((bookmark) => bookmark.id === id);
  if (!item) return Promise.resolve('invalid');
  return openAddress(item.url, root.querySelector('#browser-message'), notify, item.name);
}

export function appendKey(input, id) {
  if (id === 'delete') input.value = [...input.value].slice(0, -1).join('');
  else input.value += id === 'space' ? ' ' : id;
}
