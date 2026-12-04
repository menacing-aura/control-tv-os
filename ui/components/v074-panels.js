// Control Room TV OS — © 2026 Conake Studios. All rights reserved.
// 0.7.4 panels and Home widgets: Home screen and Power saving settings, the new Accessibility,
// Remote, Sound, and Screensaver options, Kids screen time, and the Today and Most used rows.
import { getApp } from '../core/app-registry.js';
import { kidsLimits, kidsMinutesLeft, layoutNames, weatherCities } from '../core/extras.js';
import { icon } from '../scripts/icons.js';
import { actionButton, actions, button, escapeHTML, panel } from './markup.js';
import { prefChoice, prefToggle } from './v07-panels.js';

const p = (key) => `extras.${key}`;

function group(title, ...buttons) {
  return `<section class="system-option-group" aria-label="${escapeHTML(title)}"><h3>${escapeHTML(title)}</h3>${actions(...buttons)}</section>`;
}

function chunked(title, buttons, size = 4) {
  const rows = [];
  for (let index = 0; index < buttons.length; index += size) rows.push(actions(...buttons.slice(index, index + size)));
  return `<section class="system-option-group" aria-label="${escapeHTML(title)}"><h3>${escapeHTML(title)}</h3>${rows.join('')}</section>`;
}

function done() {
  return actions(actionButton('close', 'done', 'Done', 'check'));
}

export function startupLabel(state) {
  const id = state.prefs?.extras.startupApp;
  return id ? getApp(id)?.name ?? 'Not installed' : 'Home (no app)';
}

export function kidsTimeLabel(time) {
  if (!time?.limit) return 'No daily limit.';
  const left = kidsMinutesLeft(time);
  return `${time.limit} min a day${time.bonus ? ` + ${time.bonus} extra today` : ''} · ${time.used} used · ${left} left today.`;
}

// Labels kept current by syncSystemPanel (data-system-value).
export function extraLabels(state) {
  const extras = state.prefs?.extras;
  if (!extras) return {};
  return {
    'startup-app': startupLabel(state),
    'kids-time-status': kidsTimeLabel(state.kidsTime),
    'weather-status': extras.weather ? `${weatherCities.find(({ id }) => id === extras.weatherCity)?.name} · ${extras.weatherUnit === 'f' ? '°F' : '°C'}` : 'Off',
  };
}

// Settings › Home screen.
export function homeScreenPanel(state) {
  const kids = state.profile === 'kids';
  return panel('Home screen', `
    <p class="panel-copy">Choose what Home shows. Weather comes from open-meteo.com for the city you pick and refreshes every 30 minutes; it needs an internet connection.</p>
    ${group('Widgets', prefToggle(state, p('weather'), 'Weather on Home', 'weather'), prefToggle(state, p('mostUsed'), 'Most used row', 'apps'),
      prefToggle(state, p('networkBadge'), 'Offline badge & alerts', 'wifi'), prefToggle(state, p('clock24'), '24-hour clock', 'clock'))}
    ${chunked('Weather city', weatherCities.map(({ id, name }) => prefChoice(state, p('weatherCity'), id, name)), 3)}
    ${group('Temperature', prefChoice(state, p('weatherUnit'), 'f', '°F'), prefChoice(state, p('weatherUnit'), 'c', '°C'))}
    ${kids ? '' : `<section class="system-option-group" aria-label="Open at start"><h3>Open at start</h3>
      ${actions(actionButton('startup-cycle', 'next', 'Change', 'refresh'), actionButton('startup-cycle', 'none', 'Home only', 'home'))}
      <p class="panel-note">Control Room TV OS opens <strong data-system-value="startup-app">${escapeHTML(startupLabel(state))}</strong> after it starts. Change steps through your installed apps.</p></section>`}
    ${done()}`, { glyph: 'home', kind: 'system-panel', width: 'guide-panel' });
}

// Settings › Power saving.
export function powerSavingPanel(state) {
  return panel('Power saving', `
    <p class="panel-copy">With no remote presses, Control Room TV OS can dim the picture and later go to standby, like a TV's power saving. Any button wakes the picture. Nothing dims while a title plays in the player.</p>
    ${group('Dim after', ...['off', '1', '3', '5'].map((value) => prefChoice(state, p('idleDim'), value, value === 'off' ? 'Off' : `${value} min`)))}
    ${group('Standby after', ...['off', '1', '2', '4'].map((value) => prefChoice(state, p('autoStandby'), value, value === 'off' ? 'Off' : `${value} h`)))}
    <p class="panel-note">A notification warns one minute before automatic standby.</p>
    ${done()}`, { glyph: 'power', kind: 'system-panel', width: 'wide-panel' });
}

// Extra groups placed inside existing panels.
export function accessibilityExtras(state) {
  return `${group('Screen reader', prefToggle(state, p('speak'), 'Speak focused items', 'audio'), prefToggle(state, p('boldFocus'), 'Bold focus ring', 'accessibility'))}
    ${group('Color filter', ...[['none', 'Off'], ['grayscale', 'Grayscale'], ['protan', 'Red-weak'], ['deutan', 'Green-weak'], ['tritan', 'Blue-weak']]
      .map(([value, title]) => prefChoice(state, p('colorFilter'), value, title)))}`;
}

export function remoteExtras(state) {
  return `${group('Buttons', prefToggle(state, p('numberKeys'), 'Number keys open Favorites', 'remote'), prefToggle(state, p('sounds'), 'Button sounds', 'audio'))}
    ${group('Keyboard layout', ...Object.entries(layoutNames).map(([value, title]) => prefChoice(state, p('kbLayout'), value, title)))}
    <p class="panel-note">With number keys on, 1–9 on Home open the first nine Favorites; 0 still starts a search. The keyboard layout applies to Control Room TV OS keyboards (Search, App Store, Browser, Notes).</p>`;
}

export function soundExtras(state) {
  const kids = state.profile === 'kids';
  return `${group('Night light', ...[['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]
      .map(([value, title]) => prefChoice(state, p('nightLight'), value, title)))}
    ${kids ? '' : group('Volume limit', ...['100', '80', '60', '40'].map((value) => prefChoice(state, p('volumeLimit'), value, value === '100' ? 'None' : `${value}%`)))}
    ${group('Per-app volume', prefToggle(state, p('appVolume'), 'Remember volume per app', 'audio'))}`;
}

export function saverExtras(state) {
  return group('Style', prefChoice(state, p('saverStyle'), 'robot', 'Robot core'), prefChoice(state, p('saverStyle'), 'photos', 'Photo slideshow'),
    prefChoice(state, p('saverStyle'), 'clock', 'Clock only'))
    + group('More styles', prefChoice(state, p('saverStyle'), 'anime', 'Anime art'), prefChoice(state, p('saverStyle'), 'ambient', 'Ambient scene'),
      prefChoice(state, p('saverStyle'), 'weather', 'Weather'), prefChoice(state, p('saverStyle'), 'my-photos', 'Your photos'));
}

// Inside Parental controls (after the PIN): Kids screen time and the Kids volume limit.
export function kidsTimeGroup(state) {
  const time = state.kidsTime;
  const kidsLimit = state.kidsVolumeLimit ?? '100';
  return `<section class="system-option-group" aria-label="Kids screen time"><h3>Kids screen time</h3>
      ${actions(...kidsLimits.map((minutes) => actionButton('kids-limit', String(minutes), minutes ? `${minutes} min` : 'No limit', '', false,
        `aria-pressed="${time?.limit === minutes}"`)))}
      <p class="panel-note" data-system-value="kids-time-status">${escapeHTML(kidsTimeLabel(time))}</p></section>
    <section class="system-option-group" aria-label="Kids volume limit"><h3>Kids volume limit</h3>
      ${actions(...['100', '80', '60', '40'].map((value) => actionButton('kids-volume', value, value === '100' ? 'None' : `${value}%`, '', false,
        `aria-pressed="${kidsLimit === value}"`)))}</section>`;
}

export function kidsTimeUpPanel() {
  return panel("Time's up for today", `
    <p class="panel-copy">The Kids profile has used today's screen time. A parent can add 30 minutes or switch profiles with the PIN.</p>
    ${actions(actionButton('kids-extend', '30', 'Add 30 minutes', 'clock', true, 'data-initial-focus'),
      actionButton('profile-select', 'main', 'Main Profile', 'profile'))}`,
  { glyph: 'kids', kind: 'system-panel kids-timeup' });
}

// ---------- Home widgets ----------

function weatherCard(weather, extras) {
  if (!weather) {
    return button('weather-refresh', 'home', `${icon('weather')}
      <span><strong class="card-title">Weather</strong><span class="card-meta" data-weather-meta>${escapeHTML(
        weatherCities.find(({ id }) => id === extras.weatherCity)?.name ?? '')} · Loading…</span></span>`, 'quick-card weather-card', 'data-weather-card');
  }
  return button('weather-refresh', 'home', `${icon(weather.glyph)}
    <span><strong class="card-title">${escapeHTML(weather.temp)} · ${escapeHTML(weather.label)}</strong>
      <span class="card-meta" data-weather-meta>${escapeHTML(weather.city)}${weather.range ? ` · ${escapeHTML(weather.range)}` : ''}${weather.error ? ' · offline' : ''}</span></span>`,
  'quick-card weather-card', `data-weather-card aria-label="${escapeHTML(`Weather in ${weather.city}: ${weather.temp}, ${weather.label}`)}"`);
}

export function todayRow(state) {
  const extras = state.prefs?.extras;
  if (!extras) return '';
  const cards = [];
  if (extras.weather) cards.push(weatherCard(state.weather?.cityId === extras.weatherCity && state.weather?.unit === extras.weatherUnit ? state.weather : null, extras));
  if (state.kidsTime?.limit && state.profile === 'kids') {
    cards.push(`<div class="quick-card kids-time-card" data-focus tabindex="-1">${icon('clock')}<span><strong class="card-title">Screen time</strong>
      <span class="card-meta">${kidsMinutesLeft(state.kidsTime)} min left today</span></span></div>`);
  }
  if (!cards.length) return '';
  return `<section class="content-block today-block" aria-labelledby="today-title">
      <div class="section-heading"><h2 id="today-title">Today</h2></div>
      <div class="card-row today-row" data-focus-row>${cards.join('')}</div>
    </section>`;
}

export function mostUsedRow(state, apps) {
  if (!state.prefs?.extras.mostUsed || !apps.length) return '';
  return `<section class="content-block" aria-labelledby="most-used-title">
      <div class="section-heading"><h2 id="most-used-title">Most used</h2></div>
      <div class="shelf-grid"><div class="card-row app-row" data-focus-row>${apps.map((app) => button('app', app.id, `
        <span class="app-icon">${icon(app.icon)}</span><span class="card-title">${escapeHTML(app.name)}</span>`,
        `app-card tone-${app.tone ?? 'cyan'}`)).join('')}</div></div>
    </section>`;
}
