import { apps, continueItems, featured, inputs, quickControls, searchItems, sections, settingsCategories } from './catalog.js';
import { icon } from './icons.js';

function button(action, id, body, className, attributes = '') {
  return `<button type="button" class="${className}" data-focus data-action="${action}" data-id="${id}" ${attributes}>${body}</button>`;
}

function actionButton(action, id, title, glyph, primary = false) {
  return button(action, id, `${glyph ? icon(glyph) : ''}<span>${title}</span>`, `action-button${primary ? ' primary' : ''}`);
}

function iconButton(action, id, title, glyph, attributes = '') {
  return button(action, id, icon(glyph), 'icon-button', `aria-label="${title}" title="${title}" ${attributes}`);
}

export function renderHeader() {
  return `
    <div class="brand">
      <span class="brand-mark">${icon('brand')}</span>
      <span>Control <strong>OS</strong></span>
    </div>
    <nav class="primary-nav" aria-label="Main navigation">
      ${sections.map(({ id, title }) => button('section', id, title, 'nav-item')).join('')}
    </nav>
    <div class="toolbar">
      ${iconButton('search', 'search', 'Search', 'search')}
      ${iconButton('quick', 'quick', 'Quick controls', 'quick')}
      <div class="system-status">
        <span id="connection" class="connection" role="img">${icon('wifi')}</span>
        <time id="clock"></time>
      </div>
      ${iconButton('profile', 'profile', 'Profile', 'profile')}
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
          ${actionButton('content', featured.id, 'Open preview', 'play', true)}
          ${actionButton('details', featured.id, 'Details', 'info')}
        </div>
      </div>
    </section>`;
}

function mediaCard(item) {
  return button('content', item.id, `
    <span class="media-image ${item.artwork}">
      <span class="media-glyph">${icon(item.icon)}</span>
      <span class="progress" aria-hidden="true"><span style="width:${item.progress}%"></span></span>
    </span>
    <span class="media-caption"><strong>${item.title}</strong><span>${item.meta}</span></span>`, 'media-card');
}

function appCard(item) {
  return button('app', item.id, `
    <span class="app-icon">${icon(item.icon)}</span>
    <span class="card-title">${item.title}</span>
    <span class="card-meta">${item.meta}</span>`, `app-card tone-${item.tone}`);
}

function inputCard(item, selected) {
  return button('input', item.id, `
    <span class="input-icon">${icon(item.icon)}</span>
    <span><strong class="card-title">${item.title}</strong>
      <span class="card-meta">${selected ? 'Selected in preview' : item.meta}</span></span>
    ${icon(selected ? 'check' : 'chevron-right', 'card-end')}`, 'input-card', `aria-pressed="${selected}"`);
}

function quickCard(item, sleepLabel) {
  const summary = item.id === 'sleep' && sleepLabel ? sleepLabel : item.meta;
  return button('control', item.id, `
    ${icon(item.icon)}
    <span><strong class="card-title">${item.title}</strong><span class="card-meta">${summary}</span></span>`,
  'quick-card');
}

function settingCard(item) {
  return button('setting', item.id, `
    ${icon(item.icon, 'setting-icon')}
    <span><strong class="card-title">${item.title}</strong><span class="card-meta">${item.description}</span></span>
    ${icon('chevron-right', 'card-end')}`, 'setting-card');
}

function block(id, title, cards, classes, trailing = '') {
  return `
    <section class="content-block" aria-labelledby="${id}">
      <div class="section-heading"><h2 id="${id}">${title}</h2>${trailing}</div>
      <div class="card-row ${classes}" data-focus-row>${cards.join('')}</div>
    </section>`;
}

function pageHeading(section) {
  return `<div class="page-heading">
    <span class="page-icon">${icon(section.icon)}</span>
    <h1>${section.title}</h1>
    <p>${section.description}</p>
  </div>`;
}

export function renderPage(sectionId, { selectedInput, sleepLabel }) {
  const section = sections.find(({ id }) => id === sectionId);
  const recent = () => block('continue-title', 'Continue', continueItems.map(mediaCard), 'media-row');
  const launcher = () => block('apps-title', sectionId === 'apps' ? 'All apps' : 'Apps', apps.map(appCard), 'app-row');
  const sources = () => block('inputs-title', sectionId === 'inputs' ? 'Available sources' : 'Inputs',
    inputs.map((item) => inputCard(item, selectedInput === item.id)), 'input-row');

  const renderSection = {
    home: () => `${hero()}${recent()}${launcher()}${sources()}${block(
      'quick-title', 'Quick controls', quickControls.map((item) => quickCard(item, sleepLabel)), 'quick-row'
    )}`,
    apps: launcher,
    media: recent,
    inputs: sources,
    gaming: () => block('gaming-title', 'Game Hub', apps.filter(({ id }) => id === 'app-game-hub').map(appCard), 'app-row') + sources(),
    settings: () => `<div class="settings-grid" aria-label="Settings categories">
      ${[0, 3, 6, 9].map((start) => `<div class="card-row settings-row" data-focus-row>
        ${settingsCategories.slice(start, start + 3).map(settingCard).join('')}
      </div>`).join('')}
    </div>`,
  };

  return `${sectionId === 'home' ? '' : pageHeading(section)}${renderSection[sectionId]()}`;
}

function panel(title, body, { kind = '', glyph = '', width = '', headerTools = '' } = {}) {
  return `
    <section class="panel ${kind} ${width}" role="dialog" aria-modal="true" aria-labelledby="panel-title">
      <div class="panel-header" data-focus-row>
        <h2 id="panel-title">${glyph ? icon(glyph) : ''}${title}</h2>
        <div class="panel-header-tools">${headerTools}${iconButton('close', 'close', 'Close', 'close')}</div>
      </div>
      ${body}
    </section>`;
}

function actions(...buttons) {
  return `<div class="action-row panel-actions" data-focus-row>${buttons.join('')}</div>`;
}

export function searchResults(query) {
  const phrase = query.trim().toLocaleLowerCase();
  const matches = phrase
    ? searchItems.filter(({ title, description }) => `${title} ${description}`.toLocaleLowerCase().includes(phrase))
    : searchItems.slice(0, 4);
  const kinds = { content: 'Sample title', app: 'App', input: 'Input', setting: 'Setting' };

  if (!matches.length) return '<p class="empty-results" role="status">No matching titles, apps, inputs, or settings.</p>';

  return `<h3 class="results-heading">${phrase ? 'Results' : 'Suggestions'}</h3>
    ${matches.map((item) => `<div data-focus-row>${button(item.kind, item.id,
      `${icon(item.icon)} <span>${item.title}</span> <small>${kinds[item.kind]}</small> ${icon('chevron-right')}`,
      'search-result')}</div>`).join('')}`;
}

const keyboardRows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

function searchPanel() {
  const keyboard = keyboardRows.map((row) => `<div class="keyboard-row" data-focus-row>
    ${[...row].map((key) => button('search-key', key.toLowerCase(), key, 'keyboard-key')).join('')}
  </div>`).join('');

  return panel('Search', `
    <form id="search-form" class="search-field" role="search" data-focus-row>
      <div class="search-input-wrap">${icon('search')}
        <input type="search" id="search-query" aria-label="Search titles, apps, inputs, and settings"
          placeholder="Search titles, apps, inputs, and settings" aria-controls="search-results"
          autocomplete="off" spellcheck="false" data-focus>
      </div>
    </form>
    <div id="search-keyboard" class="search-keyboard" aria-label="On-screen keyboard" hidden>
      ${keyboard}
      <div class="keyboard-row" data-focus-row>
        ${button('search-key', 'space', 'Space', 'keyboard-key wide-key')}
        ${button('search-key', 'delete', 'Delete', 'keyboard-key wide-key')}
        ${button('keyboard', 'done', 'Done', 'keyboard-key wide-key')}
      </div>
    </div>
    <div id="search-results" class="search-results"></div>`, {
    kind: 'search-panel',
    headerTools: iconButton('keyboard', 'keyboard', 'On-screen keyboard', 'keyboard',
      'aria-expanded="false" aria-controls="search-keyboard"'),
  });
}

const settingNotes = {
  network: ({ online }) => `Browser connection: ${online ? 'online' : 'offline'}. Wireless network selection is available as a preview category.`,
  bluetooth: () => 'Device pairing is a preview option.',
  'display-sound': () => 'Picture and sound controls are preview options.',
  controllers: () => 'Use the arrow keys to move, Enter to select, and Escape or Backspace to go back.',
  'app-management': () => 'Explore the sample apps in the launcher.',
  storage: () => 'Storage preferences are a preview option.',
  accessibility: () => 'The preview follows your reduced-motion preference and highlights keyboard focus.',
  privacy: () => 'Searches and selections are handled locally in this page.',
  system: () => 'The clock follows your device time. Preview power and sleep controls are available in Quick controls.',
};

export function renderPanel(entry, state) {
  const { type, id } = entry;
  if (type === 'search') return searchPanel();
  if (type === 'quick') {
    return panel('Quick controls', `<div class="quick-panel-grid">
      ${[0, 2, 4].map((start) => `<div class="quick-panel-row" data-focus-row>
        ${quickControls.slice(start, start + 2).map((item) => quickCard(item, state.sleepLabel)).join('')}
      </div>`).join('')}
    </div>`, { kind: 'quick-panel', glyph: 'quick' });
  }
  if (type === 'profile') {
    return panel('Profile', '<div class="guest-profile"><strong>Guest</strong><p>Guest profile for the development preview.</p></div>',
      { glyph: 'profile' });
  }
  if (type === 'details' || type === 'content') {
    const item = id === featured.id ? featured : continueItems.find((record) => record.id === id);
    const details = type === 'details';
    const note = details ? (item === featured ? `${item.category} · ${item.meta}` : item.meta)
      : 'Sample title for the interface preview. Playback is unavailable.';
    return panel(item.title, `
      <div class="panel-art ${item.artwork}" aria-hidden="true"></div>
      <p class="panel-copy">${item.description}</p><p class="panel-note">${note}</p>
      ${actions(details
        ? actionButton('content', id, 'Open preview', 'play', true)
        : actionButton('close', 'done', 'Done', 'check', true))}`, { width: 'media-panel' });
  }
  if (type === 'app') {
    const item = apps.find((record) => record.id === id);
    const target = { 'app-media': 'media', 'app-game-hub': 'gaming' }[id];
    return panel(item.title, `<p class="panel-copy">${item.description}</p>
      <p class="panel-note">App launcher preview</p>
      ${actions(target
        ? actionButton('section', target, target === 'media' ? 'Open Live & Media' : 'Open Gaming', 'chevron-right', true)
        : actionButton('close', 'done', 'Done', 'check', true))}`, { glyph: item.icon });
  }
  if (type === 'input') {
    const item = inputs.find((record) => record.id === id);
    return panel(item.title, `<p class="panel-copy">${item.description}</p>
      <p class="panel-note">${state.selectedInput === id ? 'Selected in preview.' : 'Source selection is preview-only.'}</p>
      ${actions(actionButton('select-input', id, 'Select input', 'check', true),
        actionButton('close', 'cancel', 'Cancel'))}`, { glyph: item.icon });
  }
  if (type === 'setting') {
    const item = settingsCategories.find((record) => record.id === id);
    const copy = id === 'about'
      ? '<div class="about"><span class="brand-mark">' + icon('brand') + '</span><strong>Control OS</strong><p>Version 0.1 Development Preview</p></div>'
      : `<p class="panel-copy">${item.description}</p><p class="panel-note">${settingNotes[id](state)}</p>`;
    return panel(item.title, copy + actions(actionButton('close', 'done', 'Done', 'check', true)), { glyph: item.icon });
  }
  if (type === 'sleep') {
    const choices = [15, 30, 60].map((minutes) => actionButton('set-sleep', minutes, `${minutes} min`, 'clock'));
    if (state.sleepLabel) choices.push(actionButton('set-sleep', 'off', 'Turn off'));
    return panel('Sleep timer', `<p class="panel-copy">The preview enters standby when the timer ends.</p>
      <p class="panel-note" data-sleep-note>${state.sleepLabel ? `${state.sleepLabel}.` : ''}</p>${actions(...choices)}`,
    { glyph: 'clock', width: 'wide-panel' });
  }
  if (type === 'power') {
    return panel('Power', `<p class="panel-copy">Power controls affect this preview only.</p>
      ${actions(actionButton('standby', 'standby', 'Stand by', 'power', true),
        actionButton('restart', 'restart', 'Restart preview'), actionButton('close', 'cancel', 'Cancel'))}`,
    { glyph: 'power', width: 'wide-panel' });
  }
  if (type === 'standby') {
    return `<section class="panel standby-panel" role="dialog" aria-modal="true" aria-labelledby="panel-title">
      <span class="brand-mark">${icon('brand')}</span>
      <h2 id="panel-title">Standby</h2><p>Press Enter or Back to wake the preview.</p>
      ${actions(actionButton('close', 'wake', 'Wake', 'power', true))}
    </section>`;
  }

  const item = quickControls.find((record) => record.id === id);
  return panel(item.title, `<p class="panel-copy">${item.description}</p>
    <p class="panel-note">This panel is a preview of the TV controls.</p>
    ${actions(actionButton('close', 'done', 'Done', 'check', true))}`, { glyph: item.icon });
}
