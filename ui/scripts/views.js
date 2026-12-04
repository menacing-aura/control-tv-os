import { wifiAvailable } from '../components/wifi-panel.js';
import { getApp, isInstalled, listApps } from '../core/app-registry.js';
import { storeApps } from '../store/catalog.js';
import { actionButton, actions, button, escapeHTML, iconButton, panel } from '../components/markup.js';
import { featured, inputs, kidsSettings, quickControls, sections, settingsCategories } from './catalog.js';
import { folderTile, miniPlayer } from '../components/v07-panels.js';
import { mostUsedRow, todayRow } from '../components/v074-panels.js';
import { layoutKeyboardRows, mostUsedIds } from '../core/extras.js';
import { sorts } from '../core/prefs.js';
import { icon } from './icons.js';
import { logoLockup } from './brand.js';
import { isNineTen } from '../core/easter-eggs.js';

export function renderHeader() {
  return `
    <div class="brand" role="img" aria-label="Control Room TV OS by Conake Studio">${logoLockup()}</div>
    <nav class="primary-nav" aria-label="Main navigation">
      ${sections.map(({ id, title }) => button('section', id, title, 'nav-item')).join('')}
    </nav>
    <div class="toolbar">
      ${iconButton('search', 'search', 'Search', 'search')}
      ${button('notifications', 'center', `${icon('bell')}<span class="notif-badge" id="notif-badge" hidden></span>`, 'icon-button bell-button', 'aria-label="Notifications" title="Notifications (N)"')}
      ${iconButton('quick', 'quick', 'Quick settings', 'quick')}
      <div class="system-status">
        <span id="connection" class="status-icon" role="img">${icon('wifi')}</span>
        <span id="bluetooth-status" class="status-icon" role="img">${icon('bluetooth')}</span>
        <span id="audio-status" class="status-icon" role="img">${icon('audio')}</span>
        <time id="clock"></time>
      </div>
      ${button('profile', 'profile', `${icon('profile')}<span id="profile-name">Main Profile</span>`, 'profile-button')}
    </div>`;
}


// The Control theme's robot core: a visor whose eye follows the focused control (--look-x and
// --look-y, set by ui/core/motion.js) and a readout naming what it has locked on to.
export function robotCore() {
  return `<div class="robot-core" aria-hidden="true">
    <svg viewBox="0 0 200 200" fill="none">
      <defs><linearGradient id="core-eye-gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38e1ff"/><stop offset="1" stop-color="#1d63f0"/></linearGradient></defs>
      <circle class="core-ring core-ring-a" cx="100" cy="100" r="94" stroke="#38e1ff" stroke-opacity=".7" stroke-width="1.5" stroke-dasharray="70 14 10 14"/>
      <circle class="core-ring core-ring-b" cx="100" cy="100" r="83" stroke="#38e1ff" stroke-opacity=".28" stroke-width="7" stroke-dasharray="1.2 6.4"/>
      <path d="M100 2v10M100 188v10M2 100h10M188 100h10" stroke="#38e1ff" stroke-opacity=".6" stroke-width="2"/>
      <path class="core-housing" d="M72 46h56l26 26v56l-26 26H72l-26-26V72z" fill="#08101b" fill-opacity=".92" stroke="#dfe8f5" stroke-opacity=".55" stroke-width="2.5"/>
      <path d="M87 46 76 28M113 46l11-18" stroke="url(#core-eye-gradient)" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="75.5" cy="27" r="3.5" fill="#38e1ff"/><circle cx="124.5" cy="27" r="3.5" fill="#1d63f0"/>
      <rect x="56" y="86" width="88" height="28" rx="6" fill="#02070d" stroke="url(#core-eye-gradient)" stroke-width="2"/>
      <g class="core-eye"><rect x="82" y="91" width="36" height="18" rx="9" fill="#38e1ff" opacity=".28"/><rect class="core-pupil" x="88" y="94.5" width="24" height="11" rx="5.5" fill="url(#core-eye-gradient)"/><rect x="92" y="96.5" width="6" height="3" rx="1.5" fill="#e9fbff"/></g>
      <path d="M82 134h36" stroke="#dfe8f5" stroke-opacity=".4" stroke-width="2.5" stroke-dasharray="5 4"/>
    </svg>
    <p class="core-readout"><span>Core online</span><strong data-core-target>Standing by</strong></p>
  </div>`;
}

function hero() {
  return `
    <section class="hero ${featured.artwork}" aria-labelledby="featured-title">
      <div class="hero-content">
        <p class="hero-label"><span></span> Featured</p>
        <h1 id="featured-title">${featured.title}</h1>
        <p class="hero-meta">${featured.category}<span aria-hidden="true">·</span>${featured.meta}</p>
        <p class="hero-description">${featured.description}</p>
        <div class="action-row" data-focus-row>
          ${actionButton('media-play', featured.id, 'Play', 'play', true)}
          ${actionButton('details', featured.id, 'Details', 'info')}
        </div>
      </div>
      ${robotCore()}
    </section>`;
}

function mediaCard(item) {
  const progress = Number.isFinite(item.progress) ? Math.max(0, Math.min(100, item.progress)) : null;
  const photo = item.type === 'image' || item.type === 'photo';
  return button('media-play', item.id, `
    <span class="media-image ${escapeHTML(item.artwork || '')}">
      <span class="media-glyph">${icon(photo ? 'photos' : item.icon || 'play')}</span>
      ${progress === null ? '' : `<span class="progress" aria-hidden="true"><span style="width:${progress}%"></span></span>`}
    </span>
    <span class="media-caption"><strong>${escapeHTML(item.title)}</strong><span>${escapeHTML(item.meta)}</span></span>`, 'media-card');
}

function appCard(item) {
  return button('app', item.id, `
    <span class="app-icon">${icon(item.icon)}</span>
    <span class="card-title">${item.name}</span>
    <span class="card-meta">${item.meta}</span>`, `app-card tone-${item.tone}`);
}

function inputCard(item, selected) {
  return button('input', item.id, `
    <span class="input-icon">${icon(item.icon)}</span>
    <span><strong class="card-title">${item.title}</strong>
      <span class="card-meta" data-source-label>${selected ? 'Selected in preview' : item.meta}</span></span>
    <span class="card-end" data-source-icon>${icon(selected ? 'check' : 'chevron-right')}</span>`, 'input-card', `aria-pressed="${selected}"`);
}

function quickLabel(item, { settings, sleepLabel }) {
  return ({
    wifi: wifiAvailable() ? 'Networks' : settings.wifiEnabled ? 'On · simulation' : 'Off · simulation',
    bluetooth: settings.bluetoothEnabled ? 'On · simulation' : 'Off · simulation',
    audio: settings.muted ? 'Muted' : `${settings.volume}%`,
    display: settings.displayMode === 'cinema' ? 'Cinema' : 'Standard',
    sleep: sleepLabel,
  }[item.id]) || item.meta;
}

function quickCard(item, state) {
  return button('control', item.id, `
    ${icon(item.icon)}
    <span><strong class="card-title">${item.title}</strong><span class="card-meta" data-quick-label>${quickLabel(item, state)}</span></span>`,
  'quick-card');
}

export function syncHomeControls(root, state) {
  for (const input of inputs) {
    const card = root.querySelector(`[data-action="input"][data-id="${input.id}"]`);
    if (!card) continue;
    const selected = String(state.selectedInput === input.id);
    if (card.getAttribute('aria-pressed') !== selected) {
      card.setAttribute('aria-pressed', selected);
      card.querySelector('[data-source-label]').textContent = selected === 'true' ? 'Selected in preview' : input.meta;
      card.querySelector('[data-source-icon]').innerHTML = icon(selected === 'true' ? 'check' : 'chevron-right');
    }
  }
  for (const control of quickControls) {
    const label = root.querySelector(`[data-action="control"][data-id="${control.id}"] [data-quick-label]`);
    if (!label) continue;
    const text = quickLabel(control, state);
    if (label.textContent !== text) label.textContent = text;
  }
}

function settingCard(item) {
  return button('setting', item.id, `
    ${icon(item.icon, 'setting-icon')}
    <span><strong class="card-title">${item.title}</strong><span class="card-meta">${item.description}</span></span>
    ${icon('chevron-right', 'card-end')}`, 'setting-card');
}

function block(id, title, cards, classes) {
  return `
    <section class="content-block" aria-labelledby="${id}">
      <div class="section-heading"><h2 id="${id}">${title}</h2></div>
      <div class="card-row ${classes}" data-focus-row>${cards.join('')}</div>
    </section>`;
}

// App rows hold seven cards each so arrow keys move between visible rows.
let rowSize = 7;
function appBlock(id, title, list) {
  const rows = [];
  for (let start = 0; start < list.length; start += rowSize) {
    rows.push(`<div class="card-row app-row" data-focus-row>${list.slice(start, start + rowSize).map(appCard).join('')}</div>`);
  }
  return `
    <section class="content-block" aria-labelledby="${id}">
      <div class="section-heading"><h2 id="${id}">${title}</h2></div>
      <div class="shelf-grid">${rows.join('')}</div>
    </section>`;
}

// A pinned or recent entry is an installed app or a media title; anything else is skipped.
export function tileFor(id, media) {
  const app = getApp(id);
  if (app) return { kind: 'app', item: app };
  const item = media.getItem(id);
  return item ? { kind: 'media', item } : null;
}

// Continue mixes the titles in progress and the apps opened most recently, alternating, six at most.
function continueTiles(recentMedia, recentApps) {
  const tiles = [];
  for (let index = 0; tiles.length < 6 && (index < recentMedia.length || index < recentApps.length); index += 1) {
    if (recentMedia[index]) tiles.push({ kind: 'media', item: recentMedia[index] });
    if (recentApps[index] && tiles.length < 6) tiles.push({ kind: 'app', item: recentApps[index] });
  }
  return tiles;
}

function mixedBlock(id, title, tiles) {
  const rows = [];
  for (let start = 0; start < tiles.length; start += 6) {
    rows.push(`<div class="card-row mixed-row" data-focus-row>${tiles.slice(start, start + 6)
      .map(({ kind, item }) => (kind === 'app' ? appCard(item) : mediaCard(item))).join('')}</div>`);
  }
  return `
    <section class="content-block" aria-labelledby="${id}">
      <div class="section-heading"><h2 id="${id}">${title}</h2>${id === 'favorites-title'
        ? '<p class="section-hint">Menu on a tile: open, unpin, or move it</p>' : ''}</div>
      <div class="shelf-grid">${rows.join('')}</div>
    </section>`;
}

export function pageHeading({ title, icon: glyph, description }) {
  return `<div class="page-heading">
    <span class="page-icon">${icon(glyph)}</span>
    <h1>${escapeHTML(title)}</h1>
    ${description ? `<p>${escapeHTML(description)}</p>` : ''}
  </div>`;
}

function emptyRow(message, action, id, title, glyph) {
  return `<div class="empty-shelf"><p>${message}</p>${actionButton(action, id, title, glyph)}</div>`;
}

// 0.7.0 Apps tab: a sort row, folders first, then every app not in a folder.
export function sortApps(apps, state) {
  const { sort, usage } = state.prefs ?? { sort: 'az', usage: {} };
  const byName = (a, b) => a.name.localeCompare(b.name);
  if (sort === 'recent') {
    const order = state.activity.recentApps;
    const rank = (id) => (order.includes(id) ? order.indexOf(id) : Infinity);
    return [...apps].sort((a, b) => rank(a.id) - rank(b.id) || byName(a, b));
  }
  if (sort === 'most') return [...apps].sort((a, b) => (usage[b.id] ?? 0) - (usage[a.id] ?? 0) || byName(a, b));
  return [...apps].sort(byName);
}

function appsTab(apps, state) {
  const prefs = state.prefs;
  if (!prefs) return appBlock('apps-title', 'All apps', apps);
  const kids = state.profile === 'kids';
  const filed = new Set(prefs.folders.flatMap((folder) => folder.apps));
  const loose = sortApps(apps.filter(({ id }) => !filed.has(id)), state);
  const controls = `<div class="apps-toolbar" data-focus-row role="toolbar" aria-label="Sort and folders">
    <span class="apps-toolbar-label">${icon('sort')}Sort</span>
    ${Object.entries(sorts).map(([id, label]) => button('apps-sort', id, `<span>${label}</span>`, 'action-button sort-choice',
      `aria-pressed="${prefs.sort === id}"`)).join('')}
    ${kids ? '' : button('folder-new', 'new', `${icon('folder')}<span>New folder</span>`, 'action-button',
      prefs.folders.length >= 6 ? 'disabled aria-disabled="true"' : '')}
    ${kids ? '' : '<span class="apps-toolbar-hint">Menu on an app: move to a folder</span>'}
  </div>`;
  const folders = prefs.folders.length && !kids ? `<section class="content-block" aria-labelledby="folders-title">
      <div class="section-heading"><h2 id="folders-title">Folders</h2><p class="section-hint">${prefs.folders.length} of 6</p></div>
      <div class="card-row app-row folder-shelf" data-focus-row>${prefs.folders.map(folderTile).join('')}</div>
    </section>` : '';
  return `${controls}${folders}${appBlock('apps-title', kids ? 'Your apps' : `All apps · ${sorts[prefs.sort]}`, loose)}`;
}

export function renderPage(sectionId, state, media) {
  const section = sections.find(({ id }) => id === sectionId);
  const apps = listApps();
  // Kids tiles are bigger, so four to a row.
  rowSize = state.profile === 'kids' ? 4 : 7;
  const recentApps = state.activity.recentApps.map(getApp).filter(Boolean);
  const launcher = () => (sectionId === 'apps' ? appsTab(apps, state) : appBlock('apps-title', 'Installed apps', apps));
  const sources = () => block('inputs-title', sectionId === 'inputs' ? 'Available sources' : 'Inputs',
    inputs.map((input) => inputCard(input, state.selectedInput === input.id)), 'input-row');

  if (sectionId === 'home') {
    const recent = media.getContinue();
    const shelf = media.searchItems().filter(({ id, artwork }) => artwork && !id.startsWith('local-')).slice(0, 4);
    const pinned = state.activity.pinned.map((id) => tileFor(id, media)).filter(Boolean);
    const continued = continueTiles(recent, recentApps);
    const recommendations = [
      button('quick', 'quick', `${icon('quick')}<strong>Control Center</strong>`, 'feature-card'),
      button('search', 'search', `${icon('search')}<strong>Search</strong>`, 'feature-card'),
      button('profile', 'profile', `${icon('profile')}<strong>Profiles</strong>`, 'feature-card'),
    ];
    // The Now playing card sits after the hero in focus order (Down from Play), drawn in the corner.
    const used = mostUsedIds(state.prefs?.usage, state.activity.pinned).map(getApp).filter(Boolean).slice(0, rowSize === 4 ? 4 : 6);
    return `${hero()}${miniPlayer(state.nowPlaying)}
      ${todayRow(state)}
      ${pinned.length ? mixedBlock('favorites-title', 'Favorites', pinned)
        : block('favorites-title', 'Favorites',
          [emptyRow('Press Menu on any app or title, then choose Pin to Home, to keep it here.', 'section', 'apps', 'Open Apps', 'pin')], '')}
      ${continued.length ? mixedBlock('continue-title', 'Continue', continued)
        : block('continue-title', 'Continue',
          [emptyRow('Titles you watch and apps you open will appear here.', 'app', 'app-media', 'Browse Media', 'media')], '')}
      ${mostUsedRow(state, used)}
      ${shelf.length && !recent.length ? block('featured-media-title', 'Explore Media', shelf.map(mediaCard), 'media-row') : ''}
      ${launcher()}${sources()}
      ${block('recommended-title', 'Recommended Control Room TV OS features', recommendations, 'feature-row')}
      <section class="content-block" aria-labelledby="quick-title">
        <div class="section-heading"><h2 id="quick-title">Quick controls</h2></div>
        <div class="shelf-grid">
          ${[0, 4].map((start) => `<div class="card-row home-quick-row" data-focus-row>
            ${quickControls.slice(start, start + 4).map((item) => quickCard(item, state)).join('')}
          </div>`).join('')}
        </div>
      </section>`;
  }

  const renderSection = {
    apps: launcher,
    inputs: sources,
    gaming: () => {
      const games = apps.filter(({ category, store }) => store && category === 'gaming');
      return block('gaming-title', 'Game Hub', apps.filter(({ entry }) => entry === 'games').map(appCard), 'app-row')
        + (games.length ? appBlock('installed-games-title', 'Installed games', games) : '') + sources();
    },
    settings: () => {
      const list = visibleSettings(state);
      const starts = Array.from({ length: Math.ceil(list.length / 3) }, (_, index) => index * 3);
      return `<div class="settings-grid" aria-label="Settings categories">
      ${starts.map((start) => `<div class="card-row settings-row" data-focus-row>
        ${list.slice(start, start + 3).map(settingCard).join('')}
      </div>`).join('')}
    </div>`;
    },
  };

  return `${pageHeading(section)}${renderSection[sectionId]()}`;
}

const searchGroups = [
  { kind: 'app', title: 'Apps' },
  { kind: 'media-play', title: 'Media' },
  { kind: 'store-detail', title: 'App Store' },
  { kind: 'setting', title: 'Settings' },
  { kind: 'input', title: 'Inputs' },
];

// Results are grouped by type, a few per group, so the column stays short enough to read from the couch.
// With easter eggs on, "9+10" gets a 21 card above the results. Selecting it flashes 21 on Home.
function nineTenCard() {
  return `<div class="search-egg" data-focus-row>${button('easter-21', '21',
    '<strong>21</strong><span>(nineteen, actually)</span><small>9 + 10</small>', 'search-egg-card', 'aria-label="9 plus 10 is 21, nineteen actually"')}</div>`;
}

export function searchResults(query, mediaItems, { eggs = true, kids = false } = {}) {
  const phrase = query.trim().toLocaleLowerCase();
  if (eggs && isNineTen(phrase)) {
    return `<p class="search-summary" role="status">1 result for “${escapeHTML(query.trim())}”</p>${nineTenCard()}`;
  }
  const searchItems = [
    ...mediaItems,
    ...listApps().map((app) => ({ ...app, title: app.name, kind: 'app' })),
    ...(kids ? [] : storeApps.filter(({ id }) => !isInstalled(id)).map((app) => ({ ...app, title: app.name, kind: 'store-detail' }))),
    ...inputs.map((item) => ({ ...item, kind: 'input' })),
    ...settingsCategories.filter(({ id }) => !kids || kidsSettings.includes(id)).map((item) => ({ ...item, kind: 'setting' })),
  ];
  // Short queries match the start of a word in the name, aliases (Max for HBO Max), or category;
  // from three letters on, descriptions count too.
  const matchesPhrase = ({ title, description, keywords, meta }) => {
    const names = `${title} ${keywords ?? ''} ${meta ?? ''}`.toLocaleLowerCase();
    if (names.split(/[\s·+&/-]+/).some((word) => word.startsWith(phrase)) || names.includes(` ${phrase}`) || names.startsWith(phrase)) return true;
    return phrase.length >= 3 && `${names} ${description ?? ''}`.toLocaleLowerCase().includes(phrase);
  };
  const rank = (item) => (item.title.toLocaleLowerCase().startsWith(phrase) ? 0
    : (item.keywords ?? '').toLocaleLowerCase().split(' ').some((word) => word.startsWith(phrase)) ? 1 : 2);
  const matches = phrase
    ? searchItems.filter(matchesPhrase).sort((a, b) => rank(a) - rank(b))
    : [];
  const suggestions = !phrase;
  const list = suggestions
    ? [...listApps().slice(0, 3).map((app) => ({ ...app, title: app.name, kind: 'app' })), ...mediaItems.filter(({ artwork }) => artwork).slice(0, 3)]
    : matches;

  if (!list.length) return '<p class="empty-results" role="status">No matching titles, apps, inputs, or settings.</p>';

  const limit = suggestions ? 3 : 5;
  const groups = searchGroups.map((group) => {
    const items = list.filter(({ kind }) => kind === group.kind);
    if (!items.length) return '';
    return `<section class="search-group" aria-label="${group.title}">
      <h3 class="results-heading">${group.title}<small>${items.length > limit ? `${limit} of ${items.length}` : items.length}</small></h3>
      ${items.slice(0, limit).map((item) => `<div data-focus-row>${button(item.kind, item.id,
        `${icon(item.icon)} <span>${escapeHTML(item.title)}</span> <small>${escapeHTML(item.meta ?? '')}</small> ${icon('chevron-right')}`,
        'search-result')}</div>`).join('')}
    </section>`;
  }).join('');
  return `<p class="search-summary" role="status">${suggestions ? 'Suggestions' : `${list.length} result${list.length === 1 ? '' : 's'} for “${escapeHTML(query.trim())}”`}</p>${groups}`;
}

// 0.7.4: Settings › Remote › Keyboard layout swaps the letter rows of every Control Room TV OS keyboard.
let keyboardLayout = 'qwerty';
export function setKeyboardLayout(layout) {
  keyboardLayout = layout;
}

export function renderKeyboard(action, doneAction, rows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']) {
  const keys = layoutKeyboardRows(rows, keyboardLayout).map((row) => `<div class="keyboard-row" data-focus-row>
    ${[...row].map((key) => button(action, key.toLowerCase(), escapeHTML(key), 'keyboard-key')).join('')}
  </div>`).join('');

  return `${keys}
    <div class="keyboard-row" data-focus-row>
      ${button(action, 'space', 'Space', 'keyboard-key wide-key')}
      ${button(action, 'delete', 'Delete', 'keyboard-key wide-key')}
      ${button(doneAction, 'done', 'Done', 'keyboard-key wide-key')}
    </div>`;
}

// Two columns: the on-screen keyboard on the left, results grouped by type on the right.
// Left and Right at the column edges move between them (ui/scripts/app.js, searchColumns).
function searchPanel() {
  return panel('Search', `
    <div class="search-columns">
      <div class="search-keys" data-search-column="keys">
        <form id="search-form" class="search-field" role="search" data-focus-row>
          <div class="search-input-wrap">${icon('search')}
            <input type="search" id="search-query" aria-label="Search titles, apps, inputs, and settings"
              placeholder="Titles, apps, settings" aria-controls="search-results"
              autocomplete="off" spellcheck="false" data-focus data-empty-back>
          </div>
        </form>
        <div id="search-keyboard" class="search-keyboard" aria-label="On-screen keyboard">
          ${renderKeyboard('search-key', 'search-done')}
        </div>
        <p class="panel-note search-help">Type with the remote or a keyboard. Right moves to results; 0–9 type numbers.</p>
      </div>
      <div id="search-results" class="search-results" data-search-column="results" aria-live="polite"></div>
    </div>`, {
    kind: 'search-panel search-two-column',
  });
}

export function pinButton(id, pinned) {
  return actionButton('pin-toggle', id, pinned ? 'Unpin from Home' : 'Pin to Home', 'pin', false, `aria-pressed="${pinned}"`);
}

export function renderContentPanel(entry, media) {
  if (entry.type === 'search') return searchPanel();
  const item = media.getItem(entry.id);
  return panel(item.title, `
    <div class="panel-art ${escapeHTML(item.artwork || '')}" aria-hidden="true"></div>
    <p class="panel-copy">${escapeHTML(item.description)}</p>
    <p class="panel-note">${escapeHTML(item.meta)}</p>
    ${actions(actionButton('media-play', item.id, 'Open in Media', item.icon, true),
      pinButton(item.id, entry.pinned))}`, { width: 'media-panel' });
}

export function visibleSettings(state) {
  return state?.profile === 'kids' ? settingsCategories.filter(({ id }) => kidsSettings.includes(id)) : settingsCategories;
}

export function renderSettingsMenu(state) {
  const list = visibleSettings(state);
  const starts = Array.from({ length: Math.ceil(list.length / 2) }, (_, index) => index * 2);
  const rows = starts.map((start) => `<div class="card-row settings-panel-row" data-focus-row>
    ${list.slice(start, start + 2).map(settingCard).join('')}
  </div>`).join('');
  return panel('Settings', `<div class="settings-grid">${rows}</div>`, { glyph: 'settings', width: 'wide-panel' });
}
