// Control Room TV OS — © 2026 Conake Studios. All rights reserved.
// Panels added in 0.7.0: Notification center, Quick settings, app folders, Kids apps,
// Bedtime mode, and What's New.
import { getApp, listApps } from '../core/app-registry.js';
import { accents, backgrounds, folderNames, kidsBlocked, maxFolders } from '../core/prefs.js';
import { icon } from '../scripts/icons.js';
import { actionButton, actions, button, escapeHTML, panel } from './markup.js';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function pressedPref(state, path, value) {
  return `data-system-pressed="pref.${path}:${value}" aria-pressed="${String(resolve(state.prefs, path)) === String(value)}"`;
}

export function resolve(object, path) {
  return path.split('.').reduce((value, key) => value?.[key], object);
}

export function prefChoice(state, path, value, title, glyph = '') {
  return actionButton('pref-choice', `${path}:${value}`, title, glyph, false, pressedPref(state, path, value));
}

export function prefToggle(state, path, title, glyph = '') {
  return actionButton('pref-toggle', path, title, glyph, false, pressedPref(state, path, true));
}

function group(title, ...buttons) {
  return `<section class="system-option-group" aria-label="${escapeHTML(title)}"><h3>${escapeHTML(title)}</h3>${actions(...buttons)}</section>`;
}

export function accentGroup(state) {
  return `<section class="system-option-group accent-group" aria-label="Accent color"><h3>Accent color</h3>
    <div class="action-row panel-actions accent-row" data-focus-row>${Object.entries(accents).map(([id, { label, color }]) =>
      button('pref-choice', `accent:${id}`, `<i class="accent-swatch" style="--swatch:${color}" aria-hidden="true"></i><span>${label}</span>`,
        'action-button accent-choice', pressedPref(state, 'accent', id))).join('')}</div>
  </section>`;
}

export function backgroundGroup(state) {
  return group('Home background',
    ...Object.entries(backgrounds).map(([id, label]) => prefChoice(state, 'background', id, label)),
    prefToggle(state, 'rotateBackground', 'Rotate daily', 'refresh'));
}

export function brightnessGroup(state) {
  const level = state.prefs.brightness;
  return `<div class="system-level brightness-level">
    <strong>Brightness</strong>
    <span class="volume-readout" data-system-value="brightness">${level}%</span>
    <meter min="30" max="100" value="${level}" aria-label="Brightness" data-pref-meter="brightness"></meter>
  </div>
  ${actions(actionButton('adjust-brightness', '-10', 'Dimmer', '', false, 'aria-label="Brightness down"'),
    actionButton('adjust-brightness', '10', 'Brighter', '', false, 'aria-label="Brightness up"'))}
  <p class="panel-note">Brightness dims the Control Room TV OS picture only; the TV backlight is not changed in this preview.</p>`;
}

// ---------- Notification center ----------

export function notificationCenter(entries) {
  const list = entries.length
    ? `<ol class="notif-list" aria-label="Recent notifications">${entries.map((entry) => `<li class="notif-item" data-focus tabindex="-1" data-focus-row>
        <span class="notif-icon">${icon(entry.icon)}</span>
        <span class="notif-copy"><strong>${escapeHTML(entry.title)}</strong>${entry.detail ? `<span>${escapeHTML(entry.detail)}</span>` : ''}</span>
        <time class="notif-time">${timeFormat.format(entry.at)}</time>
      </li>`).join('')}</ol>`
    : '<p class="notif-empty">No notifications yet. Toasts you see appear here, the last 30.</p>';
  return panel('Notifications', `
    <p class="panel-note notif-count">${entries.length ? `${entries.length} of the last 30` : 'All caught up'}</p>
    ${list}
    ${actions(actionButton('notif-clear', 'all', 'Clear all', 'trash', false, entries.length ? '' : 'disabled aria-disabled="true"'),
      actionButton('close', 'done', 'Done', 'check', true, 'data-initial-focus'))}`,
  { glyph: 'bell', kind: 'system-panel quick-panel side-panel notif-panel' });
}

// ---------- Quick settings (Q / Menu on Home) ----------

const quickControls = [
  { id: 'wifi', title: 'Wi-Fi', icon: 'wifi' },
  { id: 'bluetooth', title: 'Bluetooth', icon: 'bluetooth' },
  { id: 'audio', title: 'Audio', icon: 'audio' },
  { id: 'display', title: 'Display', icon: 'display' },
  { id: 'sleep', title: 'Sleep timer', icon: 'clock' },
  { id: 'inputs', title: 'Inputs', icon: 'input' },
  { id: 'settings', title: 'Settings', icon: 'settings' },
  { id: 'power', title: 'Power', icon: 'power' },
];

function quickToggle(id, title, glyph, valueKey, attributes = '') {
  return button('quick-cycle', id, `${icon(glyph)}
    <span><strong class="card-title">${title}</strong><span class="card-meta" data-system-value="${valueKey}"></span></span>`,
  'quick-card quick-toggle', attributes);
}

export function quickPanel(state, values) {
  const fill = (html) => html.replace(/data-system-value="([^"]+)"><\/span>/g, (_, key) => `data-system-value="${key}">${escapeHTML(values[key] ?? '')}</span>`);
  const rows = (items) => {
    const out = [];
    for (let index = 0; index < items.length; index += 2) out.push(`<div class="quick-panel-row" data-focus-row>${items.slice(index, index + 2).join('')}</div>`);
    return out.join('');
  };
  const toggles = [
    quickToggle('animations', 'Animations', 'accessibility', 'quick-animations', 'data-initial-focus'),
    quickToggle('sleep', 'Sleep timer', 'clock', 'quick-sleep'),
    quickToggle('accent', 'Accent', 'palette', 'quick-accent'),
    quickToggle('easterEggs', 'Easter eggs', 'robot', 'quick-eggs'),
    quickToggle('network', 'Network info', 'wifi', 'quick-network'),
    quickToggle('bedtime', 'Bedtime mode', 'moon', 'quick-bedtime'),
  ];
  const kids = state.profile === 'kids';
  // Sleep timer is a toggle above, so the Control Center part skips it.
  const controls = quickControls.filter(({ id }) => id !== 'sleep' && (!kids || !['settings', 'inputs'].includes(id))).map(({ id, title, icon: glyph }) => button(
    'control', id, `${icon(glyph)}
      <span><strong class="card-title">${title}</strong><span class="card-meta" data-system-value="control-${id}">${escapeHTML(values[`control-${id}`] ?? '')}</span></span>`,
    'quick-card'));
  return panel('Quick settings', `
    <p class="panel-note quick-hint">Select cycles a setting. Back closes.</p>
    <div class="quick-panel-grid">${fill(rows(toggles))}</div>
    <h3 class="quick-subhead">Control Center</h3>
    <div class="quick-panel-grid">${rows(controls)}</div>`,
  { glyph: 'quick', kind: 'system-panel quick-panel side-panel quick-side' });
}

// ---------- Apps: folders ----------

export function folderTile(folder) {
  const names = folder.apps.map(getApp).filter(Boolean);
  return button('folder-open', folder.id, `
    <span class="folder-glyphs" aria-hidden="true">${names.slice(0, 4).map((app) => `<i>${icon(app.icon)}</i>`).join('')
      || `<i>${icon('folder')}</i>`}</span>
    <span class="card-title">${escapeHTML(folder.name)}</span>
    <span class="card-meta">${names.length} app${names.length === 1 ? '' : 's'}</span>`, 'app-card folder-card');
}

export function folderPanel(folder) {
  if (!folder) return panel('Folder', actions(actionButton('close', 'done', 'Done', 'check', true)), { glyph: 'folder' });
  const apps = folder.apps.map(getApp).filter(Boolean);
  const rows = [];
  for (let index = 0; index < apps.length; index += 4) {
    rows.push(`<div class="card-row folder-row" data-focus-row>${apps.slice(index, index + 4).map((app) => button('app', app.id, `
      <span class="app-icon">${icon(app.icon)}</span><span class="card-title">${escapeHTML(app.name)}</span>`,
    `app-card tone-${app.tone ?? 'blue'}`)).join('')}</div>`);
  }
  return panel(folder.name, `
    ${apps.length ? `<div class="folder-grid">${rows.join('')}</div>`
      : '<p class="panel-copy">This folder is empty. Press Menu on an app in Apps, then choose Move to folder.</p>'}
    <p class="panel-note">Menu on an app here moves it out or to another folder.</p>
    ${actions(actionButton('folder-delete', folder.id, 'Delete folder', 'trash'), actionButton('close', 'done', 'Done', 'check', true))}`,
  { glyph: 'folder', width: 'guide-panel', kind: 'folder-panel' });
}

export function newFolderPanel(prefs) {
  const used = new Set(prefs.folders.map(({ name }) => name));
  const full = prefs.folders.length >= maxFolders;
  const rows = [];
  for (let index = 0; index < folderNames.length; index += 4) {
    rows.push(actions(...folderNames.slice(index, index + 4).map((name, offset) => actionButton('folder-create', name, name, 'folder',
      false, `${used.has(name) || full ? 'disabled aria-disabled="true"' : ''} ${index + offset === 0 ? 'data-initial-focus' : ''}`))));
  }
  return panel('New folder', `
    <p class="panel-copy">${full ? `You have ${maxFolders} folders, the most there can be. Delete one to make another.` : 'Pick a name. Then press Menu on any app and choose Move to folder.'}</p>
    ${rows.join('')}
    <p class="panel-note">${prefs.folders.length} of ${maxFolders} folders used.</p>`,
  { glyph: 'folder', width: 'wide-panel' });
}

export function moveToFolderPanel(id, prefs) {
  const app = getApp(id);
  const current = prefs.folders.find(({ apps }) => apps.includes(id));
  const buttons = prefs.folders.map((folder) => actionButton('folder-move', `${folder.id}:${id}`, folder.name, 'folder', false,
    `aria-pressed="${current?.id === folder.id}"`));
  return panel(`Move ${app?.name ?? 'app'}`, `
    <p class="panel-copy">${prefs.folders.length ? 'Choose a folder. An app lives in one folder at a time.' : 'There are no folders yet.'}</p>
    ${buttons.length ? actions(...buttons.slice(0, 3)) : ''}${buttons.length > 3 ? actions(...buttons.slice(3)) : ''}
    ${actions(
      actionButton('folder-move', `none:${id}`, 'No folder', 'close', false, `aria-pressed="${!current}"`),
      actionButton('folder-new', 'new', 'New folder', 'folder', false, prefs.folders.length >= maxFolders ? 'disabled aria-disabled="true"' : ''),
    )}`, { glyph: 'folder', width: 'wide-panel' });
}

// ---------- Kids profile: which apps a parent allows ----------

export function kidsAppsPanel(allowed, allApps = listApps()) {
  const apps = allApps.filter(({ id }) => !kidsBlocked.includes(id) && id !== 'app-settings');
  const rows = [];
  for (let index = 0; index < apps.length; index += 4) {
    rows.push(`<div class="action-row parental-apps" data-focus-row>${apps.slice(index, index + 4).map((app, offset) =>
      actionButton('kids-toggle', app.id, app.name, app.icon, false,
        `aria-pressed="${allowed.includes(app.id)}" ${index + offset === 0 ? 'data-initial-focus' : ''}`)).join('')}</div>`);
  }
  return panel('Kids apps', `
    <p class="panel-copy">Ticked apps show on the Kids profile, with bigger tiles. The App Store, Terminal, Browser, and Files never show there, and Settings keeps only the basics.</p>
    <div class="parental-grid">${rows.join('')}</div>
    <p class="panel-note">${allowed.length} app${allowed.length === 1 ? '' : 's'} ticked. Changes save right away.</p>
    ${actions(actionButton('close', 'done', 'Done', 'check', true))}`,
  { glyph: 'kids', width: 'guide-panel', kind: 'parental-panel kids-panel' });
}

// ---------- Bedtime mode ----------

export function bedtimePanel(state) {
  const bed = state.prefs.bedtime;
  const row = (label, key, value) => `<div class="bedtime-time" data-focus-row>
    <strong>${label}</strong>
    ${actionButton('bedtime-shift', `${key}:-1`, '−30 min', '', false, `aria-label="${label} 30 minutes earlier"`)}
    <span class="bedtime-value" data-system-value="bedtime-${key}">${value}</span>
    ${actionButton('bedtime-shift', `${key}:1`, '+30 min', '', false, `aria-label="${label} 30 minutes later"`)}
  </div>`;
  return panel('Bedtime mode', `
    <p class="panel-copy">During the window the screen dims and colors warm. Optionally a 60-minute sleep timer starts when it begins. Uses this device's local time.</p>
    ${actions(prefToggle(state, 'bedtime.enabled', 'Bedtime mode', 'moon').replace('data-focus', 'data-focus data-initial-focus'),
      prefToggle(state, 'bedtime.autoSleep', 'Auto sleep timer', 'clock'))}
    <div class="bedtime-schedule">${row('Starts', 'start', bed.start)}${row('Ends', 'end', bed.end)}</div>
    <p class="panel-note" data-system-value="bedtime-status"></p>
    ${actions(actionButton('close', 'done', 'Done', 'check', true))}`,
  { glyph: 'moon', width: 'wide-panel', kind: 'system-panel bedtime-panel' });
}

// ---------- What's New ----------

// 0.7.5 fixes come first, then 0.7.4 (nine launchers and twenty TV features); 0.7.0–0.7.3 follow as a
// row of chips. A new version opens this screen once after the update (ui/scripts/app.js).
export const whatsNew = Object.freeze({
  version: '0.8.5',
  // 0.8: each update adds five system features; the newest release is listed first.
  releases: [
    { version: '0.8.5', items: [["File Manager", "USB drives, Downloads, and your media, with copy, move, and delete."], ["Network shares", "Play from a NAS or computer on your network."], ["Game Mode", "Lowest latency, controllers, and an FPS overlay."], ["Accessibility Center", "Captions, text size, voice, and contrast in one place."], ["Developer Mode", "Logs, stats, and your own web apps."]] },
    { version: '0.8.4', items: [["Guest Mode, upgraded", "Timed sessions that wipe guest sign-ins."], ["Cloud Sync", "Your TVs in step, through your own folder or WebDAV."], ["Backup & Restore", "Your whole setup, saved and brought back."], ["System updates", "Check, install, read what's new, and roll back."], ["Storage Manager", "See what uses space and clean up."]] },
    { version: '0.8.3', items: [["Sleep timer", "Now 2 hours too, and Add 15 min."], ["Screensavers", "Anime art, ambient scenes, weather, your photos."], ["Ambient Mode", "A calm scene with the time and weather."], ["Ratings & hours", "Rating limits and Kids viewing hours."], ["People", "Everyone gets their own apps and picks."]] },
    { version: '0.8.2', items: [["HDMI devices", "See what is plugged in, with a notice when it changes."], ["HDMI-CEC", "TV power, switching, and volume over HDMI."], ["Picture-in-Picture", "W keeps a video playing in a corner."], ["Split screen", "Two videos side by side."], ["Recent apps", "Hold Home, or press R."]] },
    { version: '0.8.1', items: [["Phone keyboard", "Type on your phone, it appears on the TV."], ["Casting", "Send videos and music from phone apps."], ["Screen Mirroring", "Show an iPhone, iPad, or Mac screen."], ["Wi-Fi manager", "Saved networks, details, and a troubleshooter."], ["Bluetooth", "Pair controllers, headphones, and speakers."]] },
    { version: '0.8.0', items: [["App Store, upgraded", "Categories, Updates, Android, and age ratings."], ["Android apps", "Install .apk files where this TV supports them."], ["Universal Search", "Files on the TV and the web join the results."], ["Voice Assistant", "Say \u201copen YouTube\u201d or \u201cvolume 30\u201d."], ["Phone remote", "Your phone becomes a remote. Settings \u203a Phone remote."]] },],
  fixesVersion: '0.7.5',
  fixes: [
    ['No more browser pop-ups when joining Wi-Fi', 'No "Save password?", Translate, sign-in, or "Restore pages?" bubbles over Control Room TV OS.'],
  ],
  latestVersion: '0.7.4',
  latest: {
    apps: [['Vimeo', 'Creator films'], ['Sling TV', 'Live channels'], ['Philo', 'Live entertainment'],
      ['Xumo Play', 'Free live TV'], ['NBC News NOW', 'Live news · free'], ['TuneIn', 'Live radio'],
      ['TED', 'Talks · Learning'], ['Khan Academy', 'Free lessons'], ['CuriosityStream', 'Documentaries']],
    features: [
      ['Weather on Home', 'Today row, your city, °F or °C.'],
      ['Most used row', 'Your top apps on Home.'],
      ['24-hour clock', 'Top bar and screensaver.'],
      ['Open at start', 'Pick an app to open after start.'],
      ['Offline badge', 'Plus alerts when the connection drops.'],
      ['Number keys', '1–9 on Home open Favorites.'],
      ['Button sounds', 'A soft tick on focus and OK.'],
      ['Keyboard layouts', 'QWERTY, AZERTY, QWERTZ, ABC.'],
      ['Spoken focus', 'Hear the focused item read aloud.'],
      ['Color filters', 'Grayscale and color-weak correction.'],
      ['Bold focus ring', 'A thick outline you can see across the room.'],
      ['Night light', 'Warm the picture any time.'],
      ['Volume limit', 'A cap per profile, Kids included.'],
      ['Per-app volume', 'Each app remembers its level.'],
      ['Screensaver styles', 'Robot core, photos, or clock.'],
      ['Idle dim', 'Dims after a few idle minutes.'],
      ['Auto standby', 'Standby after idle hours, with a warning.'],
      ['Kids screen time', 'A daily limit; the PIN adds time.'],
      ['App info', 'DRM check, times and last opened.'],
      ['New shelf', 'This update\'s apps, badged New.'],
    ],
  },
  apps: [
    ['RetroCrush', 'Launcher (0.7.3)'], ['Pandora', 'Launcher (0.7.3)'], ['PBS KIDS', 'Launcher (0.7.3)'], ['On-screen keyboard', 'Web pages (0.7.3)'],
    ['Hulu', 'Launcher (0.7.2)'], ['Conake', 'Launcher (0.7.1)'], ['Remote cursor', 'Web pages (0.7.1)'],
    ['YouTube Music', 'Launcher'], ['Kick', 'Launcher'], ['SoundCloud', 'Launcher'],
    ['Block Drop', 'Game'], ['Mech Pong', 'Game'], ['World Clock', 'Utility'], ['Sudoku', 'Game'],
  ],
  features: [
    ['Mini player', 'A Now playing card on Home with Resume.'],
    ['Notification center', 'The bell, or N on Home: the last 30 notifications.'],
    ['Accent colors', 'Six accents in Settings › Display & Sound.'],
    ['Kids profile', 'Only the apps a parent ticks, with bigger tiles.'],
    ['Robot HUD', 'A new volume and brightness readout.'],
    ['Home backgrounds', 'Robot Grid, Circuit, Starfield, Plain dark, or rotate daily.'],
    ['Quick settings', 'Q on Home opens a side panel of toggles.'],
    ['App folders & sorting', 'Sort A–Z, recent, or most used; up to 6 folders.'],
    ['Bedtime mode', 'Dims and warms the screen on a schedule.'],
    ["What's New", 'This screen. Reopen it from About.'],
  ],
});

export function whatsNewPanel() {
  const { latest } = whatsNew;
  return panel(`What's new in ${whatsNew.version}`, `
    ${whatsNew.releases.map(({ version, items }) => `<section class="whatsnew-fixes whatsnew-release" aria-label="New in ${version}">
      <h3>New in ${version}</h3>
      <ul class="whatsnew-apps">${items.map(([name, text]) => `<li><strong>${escapeHTML(name)}</strong><span>${escapeHTML(text)}</span></li>`).join('')}</ul>
    </section>`).join('')}
    <section class="whatsnew-fixes" aria-label="Fixed in ${whatsNew.fixesVersion}">
      <ul class="whatsnew-apps">${whatsNew.fixes.map(([name, text]) => `<li><strong>${escapeHTML(name)}</strong><span>${escapeHTML(text)}</span></li>`).join('')}</ul>
    </section>
    <div class="whatsnew-cols whatsnew-latest">
      <section aria-label="New in ${whatsNew.latestVersion}: apps"><h3>New in ${whatsNew.latestVersion}: 9 apps · 60 in all</h3>
        <ul class="whatsnew-apps">${latest.apps.map(([name, kind]) => `<li><strong>${escapeHTML(name)}</strong><span>${escapeHTML(kind)}</span></li>`).join('')}</ul>
      </section>
      <section aria-label="New in ${whatsNew.latestVersion}: features"><h3>20 new TV features</h3>
        <ol class="whatsnew-features whatsnew-features-grid">${latest.features.map(([name, text]) => `<li><strong>${escapeHTML(name)}</strong><span>${escapeHTML(text)}</span></li>`).join('')}</ol>
      </section>
    </div>
    <section class="whatsnew-earlier" aria-label="Earlier in 0.7">
      <h3>Earlier in 0.7</h3>
      <ul class="whatsnew-chips">${[...whatsNew.apps.map(([name]) => name), ...whatsNew.features.map(([name]) => name)]
        .map((name) => `<li>${escapeHTML(name)}</li>`).join('')}</ul>
    </section>
    ${actions(actionButton('close', 'done', 'Got it', 'check', true, 'data-initial-focus'))}`,
  { glyph: 'sparkle', width: 'guide-panel', kind: 'whatsnew-panel' });
}

// ---------- Mini player ----------

export function miniPlayer(now) {
  if (!now) return '';
  return `<aside class="mini-player" aria-label="Now playing" data-focus-row>
    <span class="mini-eq" aria-hidden="true"><i></i><i></i><i></i></span>
    <span class="mini-copy"><small>Now playing</small><strong>${escapeHTML(now.title)}</strong><span>${escapeHTML(now.note)}</span></span>
    ${button('mini-resume', now.id, `${icon('play')}<span>Resume</span>`, 'action-button primary mini-resume')}
    ${button('mini-dismiss', 'dismiss', icon('close'), 'icon-button mini-dismiss', 'aria-label="Dismiss Now playing" title="Dismiss"')}
  </aside>`;
}
