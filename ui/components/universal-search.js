// 0.8.0 Universal Search: below the apps, titles, App Store, settings, and inputs that Search already finds,
// it adds files on this TV (Videos, Music, Pictures, Downloads, USB drives, mounted network shares;
// GET /sys/search on a Control Room TV OS device) and a "Search the web" row that opens DuckDuckGo with the remote cursor.
import { button, escapeHTML } from './markup.js';
import { icon } from '../scripts/icons.js';
import { onDevice, sys } from '../core/hub.js';

const kindIcon = { video: 'media', audio: 'music', image: 'photos', folder: 'folder', apk: 'apps', file: 'folder' };
const kindLabel = { video: 'Video', audio: 'Music', image: 'Picture', folder: 'Folder', apk: 'Android app', file: 'File' };

export function fileResults(files) {
  if (!files.length) return '';
  return `<section class="search-group" aria-label="Files">
    <h3 class="results-heading">Files on this TV<small>${files.length > 5 ? `5 of ${files.length}` : files.length}</small></h3>
    ${files.slice(0, 5).map((file) => `<div data-focus-row>${button('search-file', file.path,
      `${icon(kindIcon[file.kind] ?? 'folder')} <span>${escapeHTML(file.name)}</span> <small>${escapeHTML(kindLabel[file.kind] ?? 'File')}</small> ${icon('chevron-right')}`,
      'search-result')}</div>`).join('')}
  </section>`;
}

export function webResult(query) {
  const phrase = query.trim();
  if (!phrase) return '';
  return `<section class="search-group" aria-label="Web">
    <h3 class="results-heading">Web</h3>
    <div data-focus-row>${button('search-web', phrase, `${icon('globe')} <span>Search the web for “${escapeHTML(phrase)}”</span> <small>DuckDuckGo</small> ${icon('chevron-right')}`, 'search-result')}</div>
  </section>`;
}

function createSearchExtras() {
  const known = new Map();
  let timer = null;
  let token = 0;
  return {
    update(results, query, { kids = false } = {}) {
      clearTimeout(timer);
      const phrase = query.trim();
      const mine = ++token;
      let extra = results.querySelector('.search-extra');
      if (!phrase) { extra?.remove(); return; }
      if (!extra) {
        extra = document.createElement('div');
        extra.className = 'search-extra';
        results.append(extra);
      }
      results.querySelector('.empty-results')?.setAttribute('hidden', '');
      extra.innerHTML = kids ? '' : webResult(phrase);
      if (kids || phrase.length < 2 || !onDevice()) return;
      timer = setTimeout(async () => {
        const answer = await sys('search', null, { query: `q=${encodeURIComponent(phrase)}`, timeout: 6000 });
        if (mine !== token || !extra.isConnected || !answer.ok) return;
        for (const file of answer.results) known.set(file.path, file);
        extra.innerHTML = fileResults(answer.results) + webResult(phrase);
      }, 250);
    },
    file: (path) => known.get(path) ?? null,
  };
}

export const searchExtras = createSearchExtras();
