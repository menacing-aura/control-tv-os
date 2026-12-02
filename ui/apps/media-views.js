import { actionButton, button, escapeHTML } from '../components/markup.js';
import { icon } from '../scripts/icons.js';
import { mediaCategories } from './media-catalog.js';

const mediaIcons = {
  add: '<path d="M12 5v14m-7-7h14"/>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="2.5"/>',
  favorite: '<path d="M20.6 8.8c0 4.1-8.6 9.4-8.6 9.4s-8.6-5.3-8.6-9.4a4.4 4.4 0 0 1 8.6-1.3 4.4 4.4 0 0 1 8.6 1.3Z"/>',
  fullscreen: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  shrink: '<path d="M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5"/>',
  rewind: '<path d="M17 5.5a8 8 0 1 1-12 7.8m0-8.3v5h5m-5 0 3-3"/>',
  forward: '<path d="M7 5.5a8 8 0 1 0 12 7.8m0-8.3v5h-5m5 0-3-3"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4zm13 1 4 4m0-4-4 4"/>',
};

export function playerIcon(name) {
  const drawing = mediaIcons[name];
  return drawing
    ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawing}</svg>`
    : icon(name);
}

function playerButton(action, id, title, glyph, style = '', attributes = '') {
  return button(action, id, `${playerIcon(glyph)}<span data-player-label>${title}</span>`,
    `action-button ${style}`, attributes);
}

function favoriteButton(item, selected, compact = false) {
  const text = selected ? 'Remove from Favorites' : 'Add to Favorites';
  const label = escapeHTML(item.title);
  const attributes = `aria-pressed="${selected}" aria-label="${compact ? `Favorite ${label}` : 'Favorite media'}"`;
  const body = compact ? playerIcon('favorite') : `${playerIcon('favorite')}<span data-favorite-label>${text}</span>`;
  return button('media-favorite', item.id, body, compact ? 'icon-button library-favorite' : 'action-button player-favorite', attributes);
}

function libraryCard(item, favorites) {
  const title = escapeHTML(item.title);
  const localPhoto = item.type === 'photo' && item.id.startsWith('local-');
  return `<article class="library-tile">
    ${button('media-play', item.id, `
      <span class="library-art ${item.artwork}">
        ${localPhoto ? `<img src="${escapeHTML(item.source)}" alt="" loading="lazy">` : ''}
        <span class="media-glyph">${icon(item.icon)}</span>
      </span>
      <span class="media-caption"><strong>${title}</strong><span>${item.meta}</span></span>`, 'media-card library-card')}
    ${favoriteButton(item, favorites.includes(item.id), true)}
  </article>`;
}

export function libraryView(category, items, favorites) {
  const tabs = mediaCategories.map(({ id, title }) => button(
    'media-category', id, title, 'media-tab', `aria-pressed="${id === category}" ${id === category ? 'data-initial-focus' : ''}`
  )).join('');
  const categoryTitle = mediaCategories.find(({ id }) => id === category).title;
  const emptyMessage = {
    recent: 'Media you open appears here.',
    favorites: 'Select the heart on any title to add it to Favorites.',
  }[category] ?? 'Add local media to this category.';

  const rows = [];
  for (let start = 0; start < items.length; start += 4) {
    rows.push(`<div class="library-grid" data-focus-row>
      ${items.slice(start, start + 4).map((item) => libraryCard(item, favorites)).join('')}
    </div>`);
  }

  return `<section class="media-library" aria-labelledby="library-title">
    <header class="library-heading">
      <span class="page-icon">${icon('media')}</span>
      <h1 id="library-title">Media Center</h1>
    </header>
    <div class="library-toolbar" data-focus-row>
      <nav class="library-tabs" aria-label="Media categories">${tabs}</nav>
      ${playerButton('media-picker', 'media', 'Add local media', 'add')}
    </div>
    <input type="file" data-media-file multiple accept="audio/*,video/*,image/*" hidden>
    <section class="content-block category-content" aria-labelledby="category-title">
      <div class="section-heading"><h2 id="category-title">${categoryTitle}</h2></div>
      ${rows.length ? rows.join('') : `<p class="library-empty">${emptyMessage}</p>`}
    </section>
  </section>`;
}

export function playerView(item, { settings, activity }) {
  if (!item) return `<section class="media-player"><h1>Media unavailable</h1>
    <div data-focus-row>${actionButton('media-back', 'back', 'Back', 'back', true)}</div>
  </section>`;

  const title = escapeHTML(item.title);
  const source = escapeHTML(item.source);
  const figure = {
    video: `<video data-media-element preload="metadata" playsinline
      ${item.poster ? `poster="${escapeHTML(item.poster)}"` : ''} aria-label="${title}"></video>`,
    audio: `<div class="player-album ${item.artwork}">${icon('music')}</div>
      <audio data-media-element preload="metadata" aria-label="${title}"></audio>`,
    photo: `<img data-media-photo src="${source}" alt="${title}">`,
  }[item.type];
  const transport = item.type !== 'photo' ? `
    <div class="player-timeline" data-focus-row>
      <span data-playback-position>0:00</span>
      <input type="range" aria-label="Playback progress" min="0" max="0" step="1" value="0"
        data-focus data-horizontal-native data-action="player-progress" data-id="progress">
      <span data-playback-duration>–:––</span>
    </div>
    <div class="player-transport" data-focus-row>
      <div class="player-transport-buttons">
        ${playerButton('player-seek', 'back', 'Back 10 seconds', 'rewind')}
        ${playerButton('player-toggle', 'toggle', 'Play', 'play', 'primary', 'data-initial-focus')}
        ${playerButton('player-seek', 'forward', 'Forward 10 seconds', 'forward')}
      </div>
      <div class="player-volume">
        ${playerButton('player-mute', 'mute', settings.muted ? 'Unmute' : 'Mute', settings.muted ? 'mute' : 'audio',
          '', `aria-pressed="${settings.muted}"`)}
        <label class="player-volume-slider"><span data-player-volume>${settings.volume}%</span>
          <input type="range" aria-label="Volume" min="0" max="100" step="5" value="${settings.volume}"
            data-focus data-horizontal-native data-action="player-volume" data-id="volume">
        </label>
      </div>
    </div>` : '';

  return `<section class="media-player" aria-labelledby="player-title">
    <header class="player-heading">
      <div class="player-title">
        <h1 id="player-title">${title}</h1>
        <p>${item.meta}</p>
      </div>
      <div class="action-row player-options" data-focus-row>
        ${actionButton('media-back', 'back', 'Back', 'back')}
        ${favoriteButton(item, activity.favorites.includes(item.id))}
        ${playerButton('player-fullscreen', 'fullscreen', 'Full screen', 'fullscreen', '', 'aria-pressed="false"')}
      </div>
    </header>
    <div class="player-stage player-${item.type}">
      ${figure}
      <p class="player-error" data-player-error role="status" hidden></p>
    </div>
    ${transport}
  </section>`;
}
