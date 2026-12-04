import { builtInApps } from '../core/app-registry.js';
import { actionButton, actions, button, escapeHTML, panel } from '../components/markup.js';
import { icon } from '../scripts/icons.js';
import { pinButton, renderKeyboard } from '../scripts/views.js';
import { getStoreApp, ratingOf, ratings, storeApps, storeCategories, storeCategoryPages, streamingRows } from './catalog.js';
import { newAppsVersion } from '../core/extras.js';

const pages = [
  { id: 'discover', title: 'Discover' },
  { id: 'categories', title: 'Categories' },
  { id: 'installed', title: 'My Apps' },
  { id: 'updates', title: 'Updates' },
  { id: 'android', title: 'Android' },
  { id: 'search', title: 'Search' },
];

// 0.8.0: store apps ship with Control Room TV OS, so an app's update arrives with a system update. The store
// remembers which version of each app this TV last opened and lists the ones that changed since.
export function updatesFor(state) {
  return state.installed.map(getStoreApp).filter((app) => app && (state.versions?.[app.id] ?? '1.0') !== app.version);
}

// 0.7.4 App info: whether this device plays Widevine DRM, and how often and when each app was opened.
const info = { widevine: null, usage: {}, opened: {} };
export function setStoreInfo(values) {
  Object.assign(info, values);
}
const openedFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const categoryTitle = (id) => storeCategories.find((item) => item.id === id)?.title ?? 'System';

export function storeRecord(id) {
  return getStoreApp(id) ?? builtInApps.find((app) => app.id === id);
}

export function statusLabel(app, state) {
  if (app.system) return 'Included';
  if (state.downloads.has(app.id)) return `Installing ${state.downloads.get(app.id)}%`;
  return state.installed.includes(app.id) ? 'Installed' : 'Get';
}

function storeCard(app, state) {
  const status = statusLabel(app, state);
  return button('store-detail', app.id, `
    <span class="app-icon">${icon(app.icon)}</span>
    <span class="card-title">${escapeHTML(app.name)}</span>
    <span class="card-meta">${escapeHTML(app.meta)}</span>
    ${app.added === newAppsVersion ? '<span class="store-new-badge">New</span>' : ''}
    <span class="store-badge" data-store-status="${app.id}" data-state="${status === 'Get' ? 'get' : 'owned'}">${escapeHTML(status)}</span>`,
  `app-card store-card tone-${app.tone}`, `aria-label="${escapeHTML(`${app.name} · ${status}`)}"`);
}

function cardRows(list, state, size = 4) {
  const rows = [];
  for (let start = 0; start < list.length; start += size) {
    rows.push(`<div class="card-row store-row" data-focus-row>
      ${list.slice(start, start + size).map((app) => storeCard(app, state)).join('')}
    </div>`);
  }
  return rows.join('');
}

function shelf(id, title, list, state) {
  return `<section class="content-block" aria-labelledby="${id}">
    <div class="section-heading"><h2 id="${id}">${escapeHTML(title)}</h2></div>
    <div class="shelf-grid">${cardRows(list, state)}</div>
  </section>`;
}

// The buttons for an app change in place while it installs, so they share one container.
export function installControls(app, state, { initial = false, details = false } = {}) {
  const focus = initial ? 'data-initial-focus' : '';
  let body;
  if (app.system) {
    body = actionButton('store-open', app.id, 'Open', 'chevron-right', true, focus)
      + (details ? '<span class="store-note">System app · Cannot be uninstalled</span>' : '');
  } else if (state.downloads.has(app.id)) {
    const progress = state.downloads.get(app.id);
    body = `<div class="store-progress" role="progressbar" aria-label="Installing ${escapeHTML(app.name)}"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}">
        <span class="store-progress-label"><span>Installing</span><span data-store-percent>${progress}%</span></span>
        <span class="store-progress-track"><span data-store-fill style="width:${progress}%"></span></span>
      </div>
      ${actionButton('store-cancel', app.id, 'Cancel', 'close', false, focus)}`;
  } else if (state.installed.includes(app.id)) {
    const updated = (state.versions?.[app.id] ?? '1.0') !== app.version;
    body = actionButton('store-open', app.id, updated ? `Open · updated to ${app.version}` : 'Open', 'chevron-right', true, focus)
      + (details ? actionButton('store-uninstall', app.id, 'Uninstall', 'trash') : '');
  } else {
    body = actionButton('store-install', app.id, details ? `Install · ${app.size}` : 'Install', 'download', true, focus);
  }
  if (details && (app.system || state.installed.includes(app.id)) && app.id !== 'app-store' && app.id !== 'app-settings') {
    body += pinButton(app.id, Boolean(state.pinned?.includes(app.id)));
  }
  if (!details) body += actionButton('store-detail', app.id, 'Details', 'info');
  return `<div class="action-row store-actions" data-focus-row data-store-actions="${app.id}"
    data-store-details="${details}">${body}</div>`;
}

function toolbar(page) {
  const tabs = pages.map(({ id, title }) => button('store-page', id, title, 'media-tab',
    `aria-pressed="${id === page}" ${id === page && page !== 'search' ? 'data-initial-focus' : ''}`)).join('');
  return `<header class="library-heading">
      <span class="page-icon store-page-icon">${icon('store')}</span>
      <h1 id="store-title">App Store</h1>
    </header>
    <div class="library-toolbar" data-focus-row>
      <nav class="library-tabs" aria-label="App Store sections">${tabs}</nav>
      <span class="store-count">${storeApps.length} apps available</span>
    </div>`;
}

function discover(state) {
  const featured = storeApps.find((app) => app.featured) ?? storeApps[0];
  return `<section class="hero store-hero ${featured.artwork}" aria-labelledby="store-featured-title">
      <div class="hero-content">
        <p class="hero-label"><span></span> Featured app</p>
        <h1 id="store-featured-title">${escapeHTML(featured.name)}</h1>
        <p class="hero-meta">${featured.streaming
          ? `${escapeHTML(featured.meta.split(' · ')[0])}<span aria-hidden="true">·</span>Free app<span aria-hidden="true">·</span>Needs internet`
          : `${categoryTitle(featured.category)}<span aria-hidden="true">·</span>${escapeHTML(featured.size)}<span aria-hidden="true">·</span>Free`}</p>
        <p class="hero-description">${escapeHTML(featured.description)}</p>
        ${installControls(featured, state)}
      </div>
      <span class="store-hero-halo tone-${featured.tone}" aria-hidden="true"></span>
      <span class="store-hero-icon tone-${featured.tone}" aria-hidden="true">${icon(featured.icon)}</span>
    </section>
    ${shelf('store-new-title', `New in ${newAppsVersion}`, storeApps.filter((app) => app.added === newAppsVersion), state)}
    ${streamingRows.map(({ id, title }) => shelf(id === 'video' ? 'store-streaming-title' : `store-streaming-${id}-title`, title,
      storeApps.filter((app) => app.streaming && app.row === id), state)).join('')}
    ${storeCategories.map(({ id, title }) => shelf(`store-${id}-title`, title,
      storeApps.filter((app) => app.category === id && !app.streaming), state)).join('')}`;
}

function categories(state, selected) {
  const current = storeCategoryPages.find(({ id }) => id === selected) ?? storeCategoryPages[0];
  const chips = storeCategoryPages.map(({ id, title, match }) => button('store-page', `categories:${id}`,
    `${escapeHTML(title)} <small>${storeApps.filter(match).length}</small>`, 'media-tab store-chip',
    `aria-pressed="${id === current.id}" ${id === current.id ? 'data-initial-focus' : ''}`));
  const rows = [];
  for (let start = 0; start < chips.length; start += 6) rows.push(`<div class="library-tabs store-chips" data-focus-row>${chips.slice(start, start + 6).join('')}</div>`);
  return `${rows.join('')}${shelf('store-category-title', current.title, storeApps.filter(current.match), state)}`;
}

function updates(state) {
  const list = updatesFor(state);
  return `<section class="content-block" aria-labelledby="store-updates-title">
      <div class="section-heading"><h2 id="store-updates-title">Updates</h2></div>
      <div class="empty-shelf" data-focus-row><p>${list.length
        ? `${list.length} installed app${list.length === 1 ? ' was' : 's were'} updated with the latest Control Room TV OS update. Open an app to start using its new version.`
        : 'All your apps are up to date. Apps update together with Control Room TV OS: Settings › System updates checks for new versions.'}</p>
        ${actionButton('hub-open', 'updates', 'System updates', 'download', !list.length)}</div>
    </section>
    ${list.length ? shelf('store-updated-title', 'Updated apps', list, state) : ''}`;
}

function androidPage() {
  return `<section class="content-block" aria-labelledby="store-android-title">
      <div class="section-heading"><h2 id="store-android-title">Android apps</h2></div>
      <div class="empty-shelf" data-focus-row><p>Android apps (.apk) can run next to Control Room TV OS apps through a compatibility layer when this TV supports it.
        Control Room TV OS checks your hardware, lists installed Android apps, and installs .apk files from Downloads or a USB drive.</p>
        ${actionButton('hub-open', 'android', 'Open Android apps', 'apps', true, 'data-initial-focus')}</div>
    </section>`;
}

function installed(state) {
  const owned = state.installed.map(getStoreApp).filter(Boolean);
  const downloading = storeApps.filter((app) => state.downloads.has(app.id) && !owned.includes(app));
  const list = [...owned, ...downloading];
  return `${list.length ? shelf('store-owned-title', 'Installed from App Store', list, state)
    : `<section class="content-block" aria-labelledby="store-owned-title">
        <div class="section-heading"><h2 id="store-owned-title">Installed from App Store</h2></div>
        <div class="empty-shelf" data-focus-row><p>${state.guest
          ? 'Apps you install in Guest Mode are removed when Guest Mode ends.'
          : 'Apps you install appear here and in the launcher.'}</p>
          ${actionButton('store-page', 'discover', 'Discover apps', 'store')}</div>
      </section>`}
    ${shelf('store-system-title', 'Included with Control Room TV OS', builtInApps, state)}`;
}

export function storeSearchResults(query, state) {
  const phrase = query.trim().toLocaleLowerCase();
  const matches = phrase
    ? storeApps.filter(({ name, description, meta, category, keywords }) =>
      `${name} ${keywords ?? ''} ${description} ${meta} ${categoryTitle(category)}`.toLocaleLowerCase().includes(phrase))
    : storeApps;
  if (!matches.length) return '<p class="empty-results" role="status">No matching apps.</p>';
  return `<h2 class="results-heading">${phrase ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}` : 'All apps'}</h2>
    <div class="shelf-grid">${cardRows(matches, state)}</div>`;
}

function search(state, { query = '', keyboardOpen = false }) {
  return `<form id="store-search-form" class="store-search" role="search">
      <div class="search-field store-search-field" data-focus-row>
        <div class="search-input-wrap">${icon('search')}
          <input type="search" id="store-query" aria-label="Search the App Store" placeholder="Search apps"
            aria-controls="store-results" autocomplete="off" spellcheck="false" value="${escapeHTML(query)}"
            data-focus data-empty-back data-initial-focus>
        </div>
        ${button('store-keyboard', 'toggle', icon('keyboard'), 'icon-button',
          `aria-label="On-screen keyboard" title="On-screen keyboard" aria-expanded="${keyboardOpen}" aria-controls="store-keyboard"`)}
      </div>
      <div id="store-keyboard" class="search-keyboard store-keyboard" aria-label="On-screen keyboard" ${keyboardOpen ? '' : 'hidden'}>
        ${renderKeyboard('store-key', 'store-keyboard')}
      </div>
    </form>
    <section id="store-results" class="store-results" aria-live="polite">${storeSearchResults(query, state)}</section>`;
}

function facts(app, state) {
  const rows = [
    ['Version', app.version],
    ['Size', app.system ? 'Included' : app.size],
    ['Category', categoryTitle(app.category)],
    ['Rating', ratings[ratingOf(app)]],
    ...(app.launch ? [['Opens', app.launch.label]] : []),
    ...(app.streaming ? [['DRM', app.drm ? `Widevine · ${info.widevine === null ? 'checking this device' : info.widevine ? 'available here' : 'not found here'}` : 'Not needed']] : []),
    ['Opened', info.usage[app.id] ? `${info.usage[app.id]} time${info.usage[app.id] === 1 ? '' : 's'}${info.opened[app.id] ? ` · last ${openedFormat.format(info.opened[app.id])}` : ''}` : 'Never'],
    ['Developer', app.developer ?? 'Control Room TV OS'],
    ['Status', statusLabel(app, state) === 'Get' ? 'Not installed' : statusLabel(app, state)],
  ];
  return `<dl class="store-facts${rows.length > 5 ? ' store-facts-wide' : ''}">${rows.map(([term, value]) => `<div><dt>${term}</dt>
    <dd${term === 'Status' ? ` data-store-fact="${app.id}"` : ''}>${escapeHTML(value)}</dd></div>`).join('')}</dl>`;
}

function detail(app, state) {
  if (!app) return `<p class="library-empty">This app is no longer available.</p>
    <div class="action-row" data-focus-row>${actionButton('store-page', 'discover', 'Discover apps', 'store', true)}</div>`;
  const related = app.system ? [] : storeApps.filter((item) => item.category === app.category && item.id !== app.id);
  return `<section class="store-detail" aria-labelledby="store-detail-title">
      <div class="store-detail-art ${app.artwork ?? 'art-night'} tone-${app.tone}" aria-hidden="true">
        <span class="store-detail-icon">${icon(app.icon)}</span>
      </div>
      <div class="store-detail-copy">
        <p class="hero-label"><span></span> ${categoryTitle(app.category)}</p>
        <h1 id="store-detail-title">${escapeHTML(app.name)}</h1>
        <p class="store-developer">${escapeHTML(app.developer ?? 'Control Room TV OS')}${app.system ? ' · Built-in' : ' · Free'}</p>
        <p class="store-description">${escapeHTML(app.details ?? app.description)}</p>
        ${installControls(app, state, { initial: true, details: true })}
        ${facts(app, state)}
      </div>
    </section>
    ${related.length ? shelf('store-related-title', `More in ${categoryTitle(app.category)}`, related, state) : ''}`;
}

export function storeView(route, state) {
  const [page, id] = (route.category ?? 'discover').split(':');
  const known = pages.some((item) => item.id === page) || page === 'detail';
  const current = known ? page : 'discover';
  const body = {
    discover: () => discover(state),
    installed: () => installed(state),
    categories: () => categories(state, id),
    updates: () => updates(state),
    android: androidPage,
    search: () => search(state, route),
    detail: () => detail(storeRecord(id), state),
  }[current]();
  return `<section class="media-library app-store" aria-labelledby="store-title">
    ${toolbar(current === 'detail' ? '' : current)}
    <div class="store-body">${body}</div>
  </section>`;
}

export function uninstallPanel(id) {
  const app = getStoreApp(id);
  if (!app) return panel('App Store', actions(actionButton('close', 'done', 'Done', 'check', true)), { glyph: 'store' });
  return panel(`Uninstall ${app.name}?`, `
    <p class="panel-copy">${escapeHTML(app.name)} and its saved data will be removed from this profile.</p>
    ${actions(actionButton('store-uninstall-confirm', id, 'Uninstall', 'trash', true),
      actionButton('close', 'cancel', 'Cancel'))}`, { glyph: 'trash' });
}
