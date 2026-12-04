// 0.8.5 system panels: File Manager, Network shares, Game Mode, Accessibility Center, and Developer Mode.
import { escapeHTML } from './markup.js';
import { field, hubButton, hubCard, note, row, stat, sys, unavailable } from '../core/hub.js';
import { bridgeEndpoint } from '../core/launcher.js';
import { applyA11y, captionChoices, readA11y, readerEngines, readerRates, saveA11y, speakWith, textScales } from '../core/a11y.js';
import { deadzones, readPadSettings, savePadSettings } from '../core/gamepad.js';
import { overlayModes } from '../core/devtools.js';

const deviceOnly = (what) => unavailable(`${what} works on a Control Room TV OS device. This preview runs in a web browser, so it cannot reach the TV's drives or network.`);
const checking = note('Checking this TV…');
const bytes = (value) => {
  if (!Number.isFinite(value)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) { size /= 1000; unit += 1; }
  return `${size >= 10 || unit === 0 ? Math.round(size) : size.toFixed(1)} ${units[unit]}`;
};
const choice = (feature, op, value, title, current, glyph = '') => hubButton(feature, op, value, title, value === current ? 'check' : glyph, false,
  `aria-pressed="${value === current}"`);
const onOff = (value) => (value ? 'On' : 'Off');
// A path travels inside a hub action value ("feature:op:arg"), and ':' is allowed in it.
const playable = new Set(['video', 'audio', 'image']);
const kindGlyph = { folder: 'cyan', video: 'violet', audio: 'lime', image: 'amber', usb: 'amber', share: 'sky', downloads: 'lime', apk: 'rose' };

// ---------- File Manager ----------
async function openFolder(ctx, path) {
  const result = await sys('files', null, { query: `path=${encodeURIComponent(path)}`, timeout: 20000 });
  if (!result.ok) { ctx.set({ message: result.error ?? 'That folder is not available.' }); return; }
  ctx.set({ listing: result, selected: null, renaming: null, confirm: null, message: '' });
}

export const files = {
  id: 'files',
  title: 'File Manager',
  glyph: 'folder',
  width: 'hub-panel-wide',
  description: 'USB drives, Downloads, your media, and network storage.',
  async load(ctx) {
    if (!ctx.onDevice) return;
    const [places, devState] = await Promise.all([sys('files'), sys('dev')]);
    ctx.set({ places: places.ok ? places.places : [], dev: devState.enabled === true });
    if (ctx.data.goto) { const path = ctx.data.goto; ctx.set({ goto: null }); await openFolder(ctx, path); }
    else if (ctx.data.listing) await openFolder(ctx, ctx.data.listing.path);
  },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('The File Manager');
    const { places, listing, selected, renaming, confirm, clip, message, making } = ctx.data;
    if (!places) return checking;
    const top = message ? note(message) : '';
    if (!listing) {
      return `${top}<p class="panel-copy">Your media folders, Downloads, USB drives, and connected network shares. Videos, music, and pictures open on the TV.</p>
        ${row(...places.map((place) => hubCard('files', 'open', place.path, place.name,
          { usb: 'USB drive', share: 'Network share', downloads: 'Downloads' }[place.kind] ?? 'Folder', kindGlyph[place.kind])),
          hubCard('files', 'shares', '', 'Network shares…', 'Connect to a NAS or computer', 'sky'))}
        ${places.filter((place) => place.kind === 'usb').map((place) => row(hubButton('files', 'eject', place.path, `Eject ${place.name}`, 'power'))).join('')}
        ${clip ? note(`${clip.op === 'copy' ? 'Copying' : 'Moving'} ${clip.name}: open a folder and choose Paste here.`) : ''}`;
    }
    const entries = listing.entries.slice(0, 200);
    const selectedEntry = entries.find((entry) => entry.path === selected);
    const actionsFor = (entry) => [
      ...(playable.has(entry.kind) ? [hubButton('files', 'play', entry.path, entry.kind === 'image' ? 'Show' : 'Play', 'play', true)] : []),
      hubButton('files', 'rename-ask', entry.path, 'Rename', 'notes'),
      hubButton('files', 'clip', `copy|${entry.path}`, 'Copy', 'tiles'),
      hubButton('files', 'clip', `move|${entry.path}`, 'Move', 'back'),
      ...(ctx.data.dev && (entry.folder || /\.zip$/i.test(entry.name)) ? [hubButton('files', 'devapp', entry.path, 'Install as dev app', 'terminal')] : []),
      confirm === entry.path ? hubButton('files', 'trash', entry.path, 'Move to Trash', 'trash', true) : hubButton('files', 'confirm', entry.path, 'Delete', 'trash'),
    ];
    return `${top}<p class="hub-label">${escapeHTML(listing.path)}</p>
      ${row(...(listing.parent ? [hubButton('files', 'open', listing.parent, 'Up', 'back')] : []), hubButton('files', 'places', '', 'Places', 'home'),
        hubButton('files', 'make-ask', '', 'New folder', 'folder'),
        ...(clip ? [hubButton('files', 'paste', listing.path, `Paste ${clip.name}`, 'download', true), hubButton('files', 'unclip', '', 'Cancel paste', 'close')] : []))}
      ${making ? `${field('folder-name', 'Folder name', 'New folder')}${row(hubButton('files', 'make', listing.path, 'Create folder', 'check', true))}` : ''}
      ${entries.length ? entries.map((entry) => `${row(hubCard('files', entry.folder ? 'open' : 'select', entry.path, entry.name,
        entry.folder ? 'Folder' : `${entry.kind === 'file' ? 'File' : entry.kind[0].toUpperCase() + entry.kind.slice(1)} · ${bytes(entry.size)}`,
        kindGlyph[entry.kind] ?? '', entry.path === selected),
        ...(entry.folder ? [hubButton('files', 'select', entry.path, 'Options', 'settings')] : []))}
        ${entry.path === selected && selectedEntry ? row(...actionsFor(entry)) : ''}
        ${renaming === entry.path ? `${field('new-name', 'New name', entry.name)}${row(hubButton('files', 'rename', entry.path, 'Save name', 'check', true))}` : ''}`).join('')
        : note('This folder is empty.')}
      ${listing.total > entries.length ? note(`Showing ${entries.length} of ${listing.total} items.`) : ''}`;
  },
  actions: {
    async open(path, ctx) { await openFolder(ctx, path); },
    places(_, ctx) { ctx.set({ listing: null, selected: null, message: '' }); },
    shares(_, ctx) { ctx.host.openHub?.('shares'); },
    select(path, ctx) { ctx.set({ selected: ctx.data.selected === path ? null : path, confirm: null, renaming: null }); },
    play(path, ctx) {
      const entry = ctx.data.listing?.entries.find((item) => item.path === path);
      if (entry) ctx.host.openFile({ path: entry.path, name: entry.name, kind: entry.kind });
    },
    'rename-ask'(path, ctx) { ctx.set({ renaming: path }); },
    async rename(path, ctx) {
      const result = await sys('files', { action: 'rename', path, name: ctx.field('new-name').trim() });
      ctx.set({ message: result.ok ? 'Renamed.' : result.error });
      if (result.ok) await openFolder(ctx, ctx.data.listing.path);
    },
    'make-ask'(_, ctx) { ctx.set({ making: !ctx.data.making }); },
    async make(path, ctx) {
      const result = await sys('files', { action: 'mkdir', path, name: ctx.field('folder-name').trim() });
      ctx.set({ making: false, message: result.ok ? 'Folder created.' : result.error });
      if (result.ok) await openFolder(ctx, path);
    },
    clip(value, ctx) {
      const [op, ...rest] = value.split('|');
      const path = rest.join('|');
      ctx.set({ clip: { op, path, name: path.split('/').pop() }, selected: null, message: `Open the folder to ${op} it to, then choose Paste.` });
    },
    unclip(_, ctx) { ctx.set({ clip: null, message: '' }); },
    async paste(folder, ctx) {
      const { clip } = ctx.data;
      ctx.set({ message: `${clip.op === 'copy' ? 'Copying' : 'Moving'}…` });
      ctx.refresh();
      const result = await sys('files', { action: clip.op, path: clip.path, to: folder }, { timeout: 600000 });
      ctx.set({ clip: result.ok ? null : clip, message: result.ok ? 'Done.' : result.error });
      await openFolder(ctx, folder);
      if (!result.ok) ctx.set({ message: result.error });
    },
    confirm(path, ctx) { ctx.set({ confirm: path }); },
    async trash(path, ctx) {
      const result = await sys('files', { action: 'trash', path }, { timeout: 120000 });
      ctx.set({ message: result.ok ? 'Moved to the Trash. Storage Manager empties it.' : result.error });
      if (result.ok) await openFolder(ctx, ctx.data.listing.path);
    },
    async eject(path, ctx) {
      const result = await sys('files', { action: 'eject', path }, { timeout: 40000 });
      const places = await sys('files');
      ctx.set({ message: result.ok ? 'Safe to unplug.' : result.error, places: places.ok ? places.places : ctx.data.places });
    },
    async devapp(path, ctx) {
      const result = await sys('dev', { action: 'install', path }, { timeout: 120000 });
      ctx.set({ message: result.ok ? `Installed as a dev app. Open it from Developer Mode.` : result.error });
    },
  },
};

// ---------- Network shares ----------
export const shares = {
  id: 'shares',
  title: 'Network shares',
  glyph: 'globe',
  width: 'hub-panel-wide',
  description: 'Connect to Windows, Mac, and NAS shares (SMB and NFS).',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('shares', null, { timeout: 30000 }) : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('Network shares');
    const { state, message, busy, url, browse, remember = true } = ctx.data;
    if (!state) return note('Looking for shares on your network…');
    if (!state.available) return unavailable(state.reason);
    return `${message ? note(message) : ''}${busy ? note(busy) : ''}
      <p class="panel-copy">Play videos, music, and pictures from a computer or NAS on your network. A connected share shows up in the File Manager, Search, and Photos.</p>
      <h3 class="hub-heading">Connected</h3>
      ${state.mounted.length ? state.mounted.map((share) => row(hubCard('shares', 'browse-files', share.path ?? '', share.name, share.url, 'sky', true),
        hubButton('shares', 'unmount', share.url, 'Disconnect', 'close'))).join('') : note('No shares connected.')}
      ${state.saved.length ? `<h3 class="hub-heading">Saved on this TV</h3>
        ${state.saved.map((share) => row(hubCard('shares', 'connect-saved', share.url, share.name,
          `${share.user ? `${share.user}${share.hasPassword ? ' · password saved' : ''}` : 'Guest'}${share.auto ? ' · reconnects at start' : ''}`, 'sky'),
          hubButton('shares', 'forget', share.url, 'Forget', 'trash'))).join('')}` : ''}
      <h3 class="hub-heading">On your network</h3>
      ${state.discovered === null ? note('Install avahi-utils to find shares automatically. You can still type an address below.')
        : state.discovered.length ? row(...state.discovered.map((item) => hubCard('shares', item.kind === 'smb' ? 'browse' : 'use', item.url, item.name,
          `${item.kind.toUpperCase()} · ${item.host}`, 'sky'))) : note('Nothing announced itself. Type the address of the computer or NAS below.')}
      ${browse ? `<h3 class="hub-heading">Shares on ${escapeHTML(browse.server)}</h3>
        ${browse.shares.length ? row(...browse.shares.map((item) => hubCard('shares', 'use', item.url, item.name, item.url, 'sky'))) : note('No shares listed. Type the share name below.')}` : ''}
      <h3 class="hub-heading">Connect</h3>
      ${field('url', 'smb://nas/media  or  nfs://nas/export', url ?? '')}
      ${row(hubButton('shares', 'browse', '', 'List shares on this server', 'search'))}
      ${field('user', 'User name (leave empty for guest)', '')}${field('domain', 'Domain or workgroup (usually empty)', '')}
      ${field('password', 'Password', '', 'type="password"')}
      ${row(hubButton('shares', 'remember', '', `Remember on this TV: ${onOff(remember)}`, remember ? 'check' : 'lock', false, `aria-pressed="${remember}"`),
        hubButton('shares', 'connect', '', 'Connect', 'check', true))}
      ${note('Saved passwords stay on this TV only: they are never put in backups or Cloud Sync.')}`;
  },
  actions: {
    use(url, ctx) { ctx.set({ url }); const input = ctx.root()?.querySelector('[data-hub-field="url"]'); if (input) input.value = url; },
    remember(_, ctx) { ctx.set({ remember: !(ctx.data.remember ?? true) }); },
    async browse(value, ctx) {
      const url = value || ctx.field('url').trim();
      if (!url) { ctx.set({ message: 'Type a server address first, like smb://nas' }); return; }
      ctx.set({ busy: 'Asking the server for its shares…', url });
      ctx.refresh();
      const result = await sys('shares', { action: 'browse', url }, { timeout: 60000 });
      ctx.set({ busy: '', browse: result.ok ? { server: url, shares: result.shares } : null, message: result.ok ? '' : result.error });
    },
    async connect(_, ctx) {
      const url = ctx.field('url').trim();
      ctx.set({ busy: 'Connecting…', url });
      ctx.refresh();
      const result = await sys('shares', { action: 'mount', url, user: ctx.field('user').trim(), domain: ctx.field('domain').trim(),
        password: ctx.field('password'), save: ctx.data.remember ?? true }, { timeout: 60000 });
      const state = await sys('shares', null, { timeout: 30000 });
      ctx.set({ busy: '', state, message: result.ok ? 'Connected. Choose it above to browse.' : result.error });
      const input = ctx.root()?.querySelector('[data-hub-field="password"]');
      if (input) input.value = '';
    },
    async 'connect-saved'(url, ctx) {
      const saved = ctx.data.state.saved.find((item) => item.url === url);
      ctx.set({ busy: 'Connecting…' });
      ctx.refresh();
      const result = await sys('shares', { action: 'mount', url, user: saved?.user ?? '', domain: saved?.domain ?? '' }, { timeout: 60000 });
      ctx.set({ busy: '', state: await sys('shares', null, { timeout: 30000 }), message: result.ok ? 'Connected.' : result.error });
    },
    async unmount(url, ctx) {
      const result = await sys('shares', { action: 'unmount', url }, { timeout: 40000 });
      ctx.set({ state: await sys('shares', null, { timeout: 30000 }), message: result.ok ? 'Disconnected.' : result.error });
    },
    async forget(url, ctx) {
      await sys('shares', { action: 'forget', url });
      ctx.set({ state: await sys('shares', null, { timeout: 30000 }), message: 'Forgotten, password included.' });
    },
    'browse-files'(path, ctx) {
      if (!path) { ctx.set({ message: 'This share has no local folder; install gvfs-fuse to browse it.' }); return; }
      ctx.host.openFiles?.(path);
    },
  },
};

// ---------- Game Mode ----------
export const gameModeKey = 'control-os.game-mode';

export const gameMode = {
  id: 'game',
  title: 'Game Mode',
  glyph: 'gamepad',
  description: 'Lowest latency, controller navigation, and an FPS overlay.',
  async load(ctx) {
    ctx.set({ state: ctx.onDevice ? await sys('game') : null });
    // Live controller test while the panel is open.
    const timer = setInterval(() => {
      const box = ctx.root()?.querySelector('[data-pad-test]');
      if (!box) { clearInterval(timer); return; }
      const pads = ctx.host.pads?.() ?? [];
      box.textContent = pads.length ? pads.map((pad) => `${pad.name}${pad.standard ? '' : ' (non-standard layout)'}: ${pad.held.join(', ') || 'press a button'}`).join('\n')
        : 'No controller yet. Connect one by USB or Bluetooth, then press any button.';
    }, 150);
  },
  render(ctx) {
    const { state, message } = ctx.data;
    const on = globalThis.localStorage?.getItem(gameModeKey) === 'on';
    const pad = readPadSettings();
    const overlay = ctx.host.overlayMode?.() ?? 'off';
    const device = !ctx.onDevice ? note('In this browser preview Game Mode lightens the interface; the screen settings below need a Control Room TV OS device.')
      : !state ? checking : !state.available ? unavailable(state.reason) : `<dl class="hub-stats">
        ${stat('Screen', state.screen ? `${state.screen.output} · ${state.screen.mode}` : 'Unknown')}
        ${stat('Refresh rate', state.screen ? `${Number(state.screen.rate)} Hz (best ${Number(state.screen.best)} Hz)` : '—')}
        ${stat('Compositor', state.compositors.length ? state.compositors.join(', ') : 'None')}</dl>`;
    return `${message ? note(message) : ''}
      <p class="panel-copy">Game Mode keeps the screen awake, switches to the fastest refresh rate your TV offers, pauses compositor effects that add a
        frame of delay, and turns off the interface's heavier effects. Also turn on your TV's own Game or PC picture mode.</p>
      ${row(hubButton('game', 'toggle', '', `Game Mode: ${onOff(on)}`, on ? 'check' : 'gamepad', true, `aria-pressed="${on}" data-initial-focus`))}
      ${device}
      <h3 class="hub-heading">Performance overlay (G)</h3>
      ${row(...['off', 'fps'].map((mode) => choice('game', 'overlay', mode, overlayModes[mode], overlay)))}
      <h3 class="hub-heading">Controllers</h3>
      ${row(hubButton('game', 'pad', 'enabled', `Navigate with a controller: ${onOff(pad.enabled)}`, 'gamepad', false, `aria-pressed="${pad.enabled}"`),
        hubButton('game', 'pad', 'swapAB', `Swap A and B: ${onOff(pad.swapAB)}`, 'refresh', false, `aria-pressed="${pad.swapAB}"`))}
      <p class="hub-label">Stick sensitivity</p>
      ${row(...Object.entries(deadzones).map(([value, title]) => choice('game', 'deadzone', value, title, String(pad.deadzone))))}
      <pre class="hub-notes" data-pad-test aria-live="polite">No controller yet. Connect one by USB or Bluetooth, then press any button.</pre>
      ${note('A selects · B goes back · X info · Y search · View recent apps · Menu options · Guide Home · LB/RB jump a page')}`;
  },
  actions: {
    async toggle(_, ctx) {
      const on = globalThis.localStorage?.getItem(gameModeKey) !== 'on';
      const result = await ctx.host.setGameMode(on);
      ctx.set({ message: result?.done?.length ? result.done.join(' · ') : result?.error ?? (on ? 'Game Mode on.' : 'Game Mode off.'),
        state: ctx.onDevice ? await sys('game') : null });
    },
    overlay(mode, ctx) { ctx.host.setOverlay?.(mode); },
    pad(key) { savePadSettings({ [key]: !readPadSettings()[key] }); },
    deadzone(value) { savePadSettings({ deadzone: Number(value) }); },
  },
};

// ---------- Accessibility Center ----------
const filterNames = { none: 'Off', grayscale: 'Grayscale', protan: 'Red-weak', deutan: 'Green-weak', tritan: 'Blue-weak' };

export const accessibilityCenter = {
  id: 'accessibility-center',
  title: 'Accessibility Center',
  glyph: 'accessibility',
  width: 'hub-panel-wide',
  description: 'Captions, text size, screen reader, contrast, and color filters in one place.',
  async load(ctx) { ctx.set({ voice: ctx.onDevice ? await sys('speech') : null }); },
  render(ctx) {
    const values = readA11y();
    const a = ctx.host.a11y;
    const settings = a.settings();
    const extras = a.extras();
    const { voice, message } = ctx.data;
    const toggle = (op, key, title, on) => hubButton('accessibility-center', op, key, `${title}: ${onOff(on)}`, on ? 'check' : 'accessibility', false, `aria-pressed="${on}"`);
    const capRow = (key, label) => `<p class="hub-label">${label}</p>
      ${row(...Object.entries(captionChoices[key]).map(([value, title]) => choice('accessibility-center', 'caption', `${key}|${value}`, title, `${key}|${values.captions[key]}`)))}`;
    return `${message ? note(message) : ''}
      <h3 class="hub-heading">Text and contrast</h3>
      <p class="hub-label">Text size</p>
      ${row(...textScales.map((scale) => choice('accessibility-center', 'scale', String(scale), `${scale}%`, String(values.textScale))))}
      ${row(toggle('setting', 'highContrast', 'High contrast', settings.highContrast), toggle('extra', 'boldFocus', 'Bold focus ring', extras.boldFocus),
        toggle('setting', 'reducedMotion', 'Reduced motion', settings.reducedMotion))}
      <p class="hub-label">Color filter</p>
      ${row(...Object.entries(filterNames).map(([value, title]) => choice('accessibility-center', 'filter', value, title, extras.colorFilter)))}
      <h3 class="hub-heading">Screen reader</h3>
      ${row(toggle('extra', 'speak', 'Read focused items aloud', extras.speak), hubButton('accessibility-center', 'test', '', 'Test voice', 'audio'))}
      <p class="hub-label">Voice</p>
      ${row(...Object.entries(readerEngines).map(([value, title]) => choice('accessibility-center', 'reader', value, title, values.reader)))}
      <p class="hub-label">Speaking rate</p>
      ${row(...readerRates.map((rate, index) => choice('accessibility-center', 'rate', String(rate), ['Slow', 'Normal', 'Fast', 'Fastest'][index], String(values.rate))))}
      ${ctx.onDevice && voice && !voice.available ? note('The eSpeak voice needs espeak-ng; the built-in voice is used where the browser has one.') : ''}
      <h3 class="hub-heading">Captions</h3>
      ${row(toggle('captions', 'show', 'Show captions when a video has them', values.showCaptions))}
      <p class="panel-copy"><span class="caption-sample">Captions look like this.</span></p>
      ${capRow('size', 'Size')}${capRow('color', 'Text color')}${capRow('background', 'Background')}${capRow('font', 'Font')}${capRow('edge', 'Edge')}
      ${note('Videos you open from the File Manager or Search show captions from a subtitle file with the same name next to them (.vtt or .srt).')}`;
  },
  actions: {
    scale(value, ctx) { applyA11y(saveA11y({ textScale: Number(value) })); ctx.host.a11y.changed?.(); },
    setting(key, ctx) { ctx.host.a11y.toggle(key); },
    extra(key, ctx) { ctx.host.a11y.setExtra(key, !ctx.host.a11y.extras()[key]); },
    filter(value, ctx) { ctx.host.a11y.setExtra('colorFilter', value); },
    reader(value) { saveA11y({ reader: value }); },
    rate(value) { saveA11y({ rate: Number(value) }); },
    captions() { saveA11y({ showCaptions: !readA11y().showCaptions }); },
    caption(value) {
      const [key, choiceValue] = value.split('|');
      applyA11y(saveA11y({ captions: { [key]: choiceValue } }));
    },
    test(_, ctx) {
      const used = speakWith('The screen reader is on. Focused items are read aloud.', { sys, onDevice: ctx.onDevice });
      ctx.set({ message: used === 'espeak' ? 'Speaking with eSpeak.' : used === 'browser' ? 'Speaking with the built-in voice.' : 'No voice is available on this device.' });
    },
  },
};

// ---------- Developer Mode ----------
const uptime = (seconds) => (Number.isFinite(seconds) ? `${Math.floor(seconds / 86400)}d ${Math.floor((seconds % 86400) / 3600)}h ${Math.floor((seconds % 3600) / 60)}m` : '—');

export const developer = {
  id: 'developer',
  title: 'Developer Mode',
  glyph: 'terminal',
  width: 'hub-panel-wide',
  description: 'Debug overlay, logs, performance stats, and sideloaded web apps.',
  async load(ctx) {
    if (!ctx.onDevice) return;
    ctx.set({ state: await sys('dev') });
    const timer = setInterval(async () => {
      if (!ctx.root()) { clearInterval(timer); return; }
      if (!ctx.data.state?.enabled) return;
      const state = await sys('dev');
      if (!ctx.root() || !state.ok) return;
      ctx.set({ state });
      const box = ctx.root().querySelector('[data-dev-stats]');
      if (box) box.innerHTML = statsMarkup(state.stats);
    }, 2000);
  },
  render(ctx) {
    const overlay = ctx.host.overlayMode?.() ?? 'off';
    const overlayRow = `<h3 class="hub-heading">Overlay (G shows or hides it)</h3>
      ${row(...Object.entries(overlayModes).map(([mode, title]) => choice('developer', 'overlay', mode, title, overlay)))}`;
    if (!ctx.onDevice) return `${overlayRow}${deviceOnly('Logs, performance stats, and dev apps')}`;
    const { state, message, log, path } = ctx.data;
    if (!state) return checking;
    if (!state.enabled) {
      return `${message ? note(message) : ''}<p class="panel-copy">For people building apps for this TV: a debug overlay, session logs, performance stats, and
        sideloading your own web apps. Dev apps run sandboxed and cannot change TV settings.</p>
        ${row(hubButton('developer', 'enable', '', 'Turn on Developer Mode', 'terminal', true, 'data-initial-focus'))}${overlayRow}`;
    }
    return `${message ? note(message) : ''}
      ${row(hubButton('developer', 'disable', '', 'Developer Mode: On', 'check', false, 'aria-pressed="true"'))}
      ${overlayRow}
      <h3 class="hub-heading">Performance</h3>
      <dl class="hub-stats" data-dev-stats>${statsMarkup(state.stats)}</dl>
      <h3 class="hub-heading">Dev apps</h3>
      ${state.apps.length ? state.apps.map((app) => row(hubCard('developer', 'open', app.id, app.name, app.description || `/dev/${app.id}/`, 'lime'),
        hubButton('developer', 'remove', app.id, 'Remove', 'trash'))).join('') : note('No dev apps yet.')}
      ${field('path', 'Folder or .zip with an index.html, e.g. /home/you/Downloads/my-app', path ?? '')}
      ${row(hubButton('developer', 'install', '', 'Install', 'download', true), hubButton('developer', 'sample', '', 'Create example app', 'sparkle'),
        hubButton('developer', 'files', '', 'Choose in File Manager', 'folder'))}
      <h3 class="hub-heading">Session logs</h3>
      ${state.logs.length ? row(...state.logs.map((item) => hubCard('developer', 'log', item.name, item.name, `${bytes(item.size)} · ${new Date(item.modified * 1000).toLocaleString()}`, 'amber', log?.name === item.name))) : note('No logs yet.')}
      ${log ? `<p class="hub-label">${escapeHTML(log.name)}, newest first</p><pre class="hub-notes hub-log" tabindex="0" data-focus>${escapeHTML([...log.lines].reverse().join('\n'))}</pre>` : ''}`;
  },
  actions: {
    overlay(mode, ctx) { ctx.host.setOverlay?.(mode); },
    async enable(_, ctx) { await sys('dev', { action: 'enable' }); ctx.set({ state: await sys('dev'), message: 'Developer Mode is on.' }); },
    async disable(_, ctx) { await sys('dev', { action: 'disable' }); ctx.set({ state: await sys('dev'), message: 'Developer Mode is off. Dev apps stay installed but cannot open.' }); },
    async log(name, ctx) {
      if (ctx.data.log?.name === name) { ctx.set({ log: null }); return; }
      const result = await sys('dev', null, { query: `log=${encodeURIComponent(name)}` });
      ctx.set({ log: result.ok ? result : null, message: result.ok ? '' : result.error });
    },
    async install(_, ctx) {
      const path = ctx.field('path').trim();
      const result = await sys('dev', { action: 'install', path }, { timeout: 120000 });
      ctx.set({ path, message: result.ok ? `Installed ${result.id}.` : result.error, state: await sys('dev') });
    },
    async sample(_, ctx) {
      const result = await sys('dev', { action: 'sample' });
      ctx.set({ message: result.ok ? `Created ${result.id}. Its files are in ~/.local/share/control-os/devapps/${result.id}.` : result.error, state: await sys('dev') });
    },
    async remove(id, ctx) { const result = await sys('dev', { action: 'remove', id }); ctx.set({ message: result.ok ? 'Removed.' : result.error, state: await sys('dev') }); },
    async open(id, ctx) {
      const url = bridgeEndpoint(globalThis.location, `/dev/${encodeURIComponent(id)}/`);
      if (!url) return;
      const result = await ctx.host.openWeb?.(url);
      if (result === 'invalid') ctx.set({ message: 'The app did not open.' });
    },
    files(_, ctx) { ctx.host.openHub?.('files'); },
  },
};

function statsMarkup(stats) {
  if (!stats) return '';
  const used = stats.memoryTotal && stats.memoryAvailable ? stats.memoryTotal - stats.memoryAvailable : null;
  return [stat('CPU', stats.cpu === null ? 'measuring…' : `${stats.cpu}% of ${stats.cores} cores`),
    stat('Load', stats.load ? stats.load.join(' · ') : '—'),
    stat('Memory', used === null ? '—' : `${bytes(used)} of ${bytes(stats.memoryTotal)}`),
    stat('Swap used', bytes(stats.swapUsed)),
    stat('Temperature', stats.temperature === null ? '—' : `${stats.temperature} °C`),
    stat('Uptime', uptime(stats.uptime)),
    stat('System service', bytes(stats.bridgeMemory))].join('');
}

export const features085 = [files, shares, gameMode, accessibilityCenter, developer];
