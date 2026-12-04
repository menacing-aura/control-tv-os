// 0.8.4 system panels: Guest Mode, Cloud Sync, Backup & Restore, System updates, and Storage.
import { escapeHTML } from './markup.js';
import { field, hubButton, hubCard, note, row, stat, sys, unavailable } from '../core/hub.js';
import { mergeSync, metaKey, restoreSnapshot, snapshot } from '../core/sync.js';

const deviceOnly = (what) => unavailable(`${what} works on a Control Room TV OS device. This preview runs in a web browser, so it cannot reach the TV's storage.`);
const checking = note('Checking this TV…');
const bytes = (value) => {
  if (!Number.isFinite(value)) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) { size /= 1000; unit += 1; }
  return `${size >= 10 || unit === 0 ? Math.round(size) : size.toFixed(1)} ${units[unit]}`;
};
const when = (seconds) => (seconds ? new Date(seconds * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never');

// ---------- Guest Mode ----------
export const guestLengthKey = 'control-os.guest-length';
export const guestLengths = [0, 60, 120, 240];
export function guestLength() {
  const value = Number(globalThis.localStorage?.getItem(guestLengthKey));
  return guestLengths.includes(value) ? value : 0;
}

export const guest = {
  id: 'guest',
  title: 'Guest Mode',
  glyph: 'profile',
  description: 'A clean, temporary session that cleans up after itself.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('guest') : null }); },
  render(ctx) {
    const length = guestLength();
    const active = ctx.host.isGuest();
    const endsAt = ctx.host.guestEndsAt();
    const label = (minutes) => (minutes ? `${minutes / 60} hour${minutes === 60 ? '' : 's'}` : 'Until I leave');
    return `<p class="panel-copy">Guests get an empty Home with no history, favorites, or your apps. Apps and web pages they sign in to open in
        separate guest profiles. When Guest Mode ends (by switching profile, by the timer, at standby, or after a restart) everything a guest
        did is deleted, sign-ins included.</p>
      ${active ? `<dl class="hub-stats">${stat('Guest session', 'Running')}${stat('Ends', endsAt ? new Date(endsAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'When you leave')}</dl>
        ${row(hubButton('guest', 'end', '', 'End guest session', 'close', true, 'data-initial-focus'))}`
        : row(hubButton('guest', 'start', '', 'Start Guest Mode', 'profile', true, 'data-initial-focus'))}
      <h3 class="hub-heading">Session length</h3>
      ${row(...guestLengths.map((minutes) => hubButton('guest', 'length', minutes, label(minutes), minutes === length ? 'check' : '', false, `aria-pressed="${minutes === length}"`)))}
      ${ctx.onDevice ? '' : note('In this browser preview the guest browser profiles do not apply; the Home, history, and timer do.')}`;
  },
  actions: {
    length(value) { try { globalThis.localStorage?.setItem(guestLengthKey, String(value)); } catch { /* private mode */ } },
    start(_, ctx) { ctx.host.close(); ctx.host.selectProfile('guest'); },
    end(_, ctx) { ctx.host.close(); ctx.host.selectProfile('main'); },
  },
};

// ---------- Cloud Sync ----------
export const syncAutoKey = 'control-os.sync-auto.v1';
export async function runSync({ name = 'TV' } = {}) {
  const pulled = await sys('sync', { action: 'pull' }, { timeout: 30000 });
  if (!pulled.ok) return { ok: false, error: pulled.error };
  let meta = null;
  try { meta = JSON.parse(globalThis.localStorage.getItem(metaKey) ?? 'null'); } catch { meta = null; }
  const device = meta?.device ?? `tv-${Math.random().toString(36).slice(2, 10)}`;
  const merged = mergeSync(snapshot(undefined, { forSync: true }), meta, pulled.doc, { device, name });
  const pushed = await sys('sync', { action: 'push', doc: merged.doc }, { timeout: 30000 });
  if (!pushed.ok) return { ok: false, error: pushed.error };
  for (const [key, value] of Object.entries(merged.changes)) {
    if (value === null) globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key, value);
  }
  globalThis.localStorage.setItem(metaKey, JSON.stringify({ ...merged.meta, last: Date.now() }));
  return { ok: true, changed: Object.keys(merged.changes).length, devices: Object.keys(merged.doc.devices).length };
}

export const cloudSync = {
  id: 'sync',
  title: 'Cloud Sync',
  glyph: 'refresh',
  description: 'Keep profiles, settings, favorites, apps, and progress the same on your TVs.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('sync') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('Cloud Sync');
    const { state, message, form } = ctx.data;
    if (!state) return checking;
    const configured = state.config.kind !== 'off';
    let last = null;
    try { last = JSON.parse(globalThis.localStorage.getItem(metaKey) ?? 'null')?.last ?? null; } catch { last = null; }
    const kind = form ?? state.config.kind;
    return `${message ? note(message) : ''}
      <p class="panel-copy">Off until you choose a place. Profiles, People, settings, favorites, installed apps, and watch progress go to a place you own,
        and every Control Room TV OS device pointed at it stays in step. Free: no account with us and no paid service. The parental PIN stays on each TV.</p>
      <dl class="hub-stats">${stat('Sync', configured ? (state.config.kind === 'folder' ? 'Folder' : 'WebDAV') : 'Off')}
        ${stat('Place', state.config.path ?? state.config.url ?? '—')}${stat('Last sync', last ? new Date(last).toLocaleString() : 'Never')}</dl>
      ${configured ? row(hubButton('sync', 'now', '', 'Sync now', 'refresh', true, 'data-initial-focus'),
        hubButton('sync', 'auto', '', `Every 15 minutes: ${globalThis.localStorage?.getItem(syncAutoKey) === 'on' ? 'On' : 'Off'}`, 'clock'),
        hubButton('sync', 'off', '', 'Turn off', 'power')) : ''}
      <h3 class="hub-heading">Place</h3>
      ${row(hubButton('sync', 'form', 'folder', 'A folder or network share', 'folder', kind === 'folder', `aria-pressed="${kind === 'folder'}"`),
        hubButton('sync', 'form', 'webdav', 'WebDAV server', 'globe', kind === 'webdav', `aria-pressed="${kind === 'webdav'}"`))}
      ${kind === 'folder' ? `${field('path', 'Folder, e.g. /media/you/USB or a mounted share', state.config.path ?? '')}
        ${row(hubButton('sync', 'save', 'folder', 'Use this folder', 'check'))}` : ''}
      ${kind === 'webdav' ? `${field('url', 'https://cloud.example.com/remote.php/dav/files/you/TV', state.config.url ?? '')}
        ${field('user', 'User name', state.config.user ?? '')}${field('password', state.config.hasPassword ? 'Password (saved)' : 'Password or app password', '', 'type="password"')}
        ${row(hubButton('sync', 'save', 'webdav', 'Use this server', 'check'))}` : ''}`;
  },
  actions: {
    form(kind, ctx) { ctx.set({ form: kind }); },
    async save(kind, ctx) {
      const body = kind === 'folder' ? { action: 'configure', kind, path: ctx.field('path').trim() }
        : { action: 'configure', kind, url: ctx.field('url').trim(), user: ctx.field('user').trim(), password: ctx.field('password') };
      const result = await sys('sync', body);
      ctx.set({ message: result.ok ? (result.warning ?? 'Saved. Choose Sync now.') : result.error, state: result.ok ? { ok: true, config: result.config } : ctx.data.state, form: null });
    },
    async off(_, ctx) { const result = await sys('sync', { action: 'configure', kind: 'off' }); ctx.set({ state: result, message: 'Cloud Sync is off.' }); },
    auto() {
      const on = globalThis.localStorage?.getItem(syncAutoKey) === 'on';
      globalThis.localStorage?.setItem(syncAutoKey, on ? 'off' : 'on');
    },
    async now(_, ctx) {
      ctx.set({ message: 'Syncing…' });
      ctx.refresh();
      const result = await runSync({ name: ctx.host.deviceName?.() ?? 'TV' });
      ctx.set({ message: result.ok ? `Synced with ${result.devices} device${result.devices === 1 ? '' : 's'}. ${result.changed ? `${result.changed} setting${result.changed === 1 ? '' : 's'} came from another TV; restarting…` : 'Nothing new.'}` : result.error });
      if (result.ok && result.changed) setTimeout(() => globalThis.location.reload(), 1200);
    },
  },
};

// ---------- Backup & Restore ----------
function download(name, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

export const backup = {
  id: 'backup',
  title: 'Backup & Restore',
  glyph: 'download',
  description: 'Save your whole setup and bring it back, here or on another TV.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('backup') : null }); },
  render(ctx) {
    const { state, message, confirm } = ctx.data;
    const intro = `<p class="panel-copy">A backup holds everything you set up: profiles and People, Home, favorites, installed apps and their data,
      watch progress, parental controls, and TV settings such as casting and HDMI-CEC. Restoring replaces what is on this TV and restarts it.</p>`;
    if (!ctx.onDevice) {
      return `${intro}${message ? note(message) : ''}
        ${row(hubButton('backup', 'file', '', 'Download a backup file', 'download', true, 'data-initial-focus'), hubButton('backup', 'pick', '', 'Restore from a file', 'refresh'))}
        <input type="file" accept="application/json,.json" data-backup-file hidden>`;
    }
    if (!state) return checking;
    return `${intro}${message ? note(message) : ''}
      ${row(hubButton('backup', 'save', '', 'Back up now', 'download', true, 'data-initial-focus'))}
      <h3 class="hub-heading">On this TV</h3>
      ${state.backups.length ? state.backups.map((item) => row(hubCard('backup', 'ask', item.id, when(item.created), `${item.version ? `Version ${item.version} · ` : ''}${bytes(item.size)}`, 'download', confirm === item.id),
        ...(confirm === item.id ? [hubButton('backup', 'restore', item.id, 'Restore and restart', 'refresh', true)] : []),
        ...state.drives.slice(0, 1).map((drive) => hubButton('backup', 'export', `${item.id}|${drive}`, 'Copy to USB', 'storage')),
        hubButton('backup', 'delete', item.id, 'Delete', 'trash'))).join('') : note('No backups yet.')}
      <h3 class="hub-heading">On USB drives</h3>
      ${state.usb.length ? state.usb.map((item) => row(hubCard('backup', 'restore-usb', item.path, item.name, item.drive, 'storage'))).join('')
        : note(state.drives.length ? 'No backup files on the USB drive yet.' : 'Plug in a USB drive to copy backups to it or restore from it.')}`;
  },
  actions: {
    async save(_, ctx) {
      const result = await sys('backup', { action: 'save', snapshot: snapshot(), label: '' }, { timeout: 30000 });
      ctx.set({ message: result.ok ? 'Backed up.' : result.error, state: await sys('backup') });
    },
    ask(id, ctx) { ctx.set({ confirm: ctx.data.confirm === id ? null : id }); },
    async restore(id, ctx) {
      const result = await sys('backup', { action: 'restore', id }, { timeout: 30000 });
      if (!result.ok) { ctx.set({ message: result.error }); return; }
      restoreSnapshot(result.snapshot);
      ctx.notify('Restored', { detail: 'Restarting with the backup', icon: 'refresh', key: 'backup' });
      setTimeout(() => globalThis.location.reload(), 800);
    },
    async 'restore-usb'(path, ctx) {
      const result = await sys('backup', { action: 'restore', path }, { timeout: 30000 });
      if (!result.ok) { ctx.set({ message: result.error }); return; }
      restoreSnapshot(result.snapshot);
      setTimeout(() => globalThis.location.reload(), 800);
    },
    async export(value, ctx) {
      const [id, drive] = value.split('|');
      const result = await sys('backup', { action: 'export', id, drive });
      ctx.set({ message: result.ok ? `Copied to ${result.path}` : result.error, state: await sys('backup') });
    },
    async delete(id, ctx) { await sys('backup', { action: 'delete', id }); ctx.set({ state: await sys('backup') }); },
    file() {
      download(`ControlRoomTVOS-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify({ format: 'control-room-tv-os-backup', created: Math.floor(Date.now() / 1000), snapshot: snapshot() }));
    },
    pick(_, ctx) {
      const input = ctx.root()?.querySelector('[data-backup-file]');
      if (!input) return;
      input.onchange = async () => {
        try {
          const data = JSON.parse(await input.files[0].text());
          if (data.format !== 'control-room-tv-os-backup' || typeof data.snapshot !== 'object') throw new Error('format');
          restoreSnapshot(data.snapshot);
          setTimeout(() => globalThis.location.reload(), 500);
        } catch {
          ctx.set({ message: 'That file is not a Control Room TV OS backup.' });
          ctx.refresh();
        }
      };
      input.click();
    },
  },
};

// ---------- System updates ----------
export const updates = {
  id: 'updates',
  title: 'System updates',
  glyph: 'download',
  description: 'Check for, download, and install updates, read what changed, and roll back.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('updates') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('System updates');
    const { state, message, busy } = ctx.data;
    if (!state) return checking;
    const latest = state.latest;
    const downloaded = latest && state.saved.some((item) => item.version === latest.version);
    const older = state.saved.find((item) => item.version !== state.installed && item.version.localeCompare(state.installed, undefined, { numeric: true }) < 0);
    return `${message ? note(message) : ''}${busy ? note(busy) : ''}${state.error ? note(state.error) : ''}
      <dl class="hub-stats">${stat('Installed', state.installed)}${stat('Newest', latest?.version ?? 'Unknown')}${stat('Checked', when(state.checked))}
        ${state.system !== null && state.system !== undefined ? stat('System packages', state.system ? `${state.system} to update` : 'Up to date') : ''}</dl>
      ${row(hubButton('updates', 'check', '', 'Check for updates', 'refresh', !state.available, 'data-initial-focus'),
        ...(state.available && !downloaded ? [hubButton('updates', 'download', '', `Download ${latest.version}`, 'download', true)] : []),
        ...(state.available && downloaded ? [hubButton('updates', 'install', latest.version, `Install ${latest.version}`, 'download', true)] : []),
        ...(older ? [hubButton('updates', 'rollback', '', `Roll back to ${older.version}`, 'back')] : []),
        hubButton('updates', 'auto', '', `Check daily: ${state.auto ? 'On' : 'Off'}`, 'clock'))}
      ${state.available ? '' : note(latest ? 'Control Room TV OS is up to date.' : 'Choose Check for updates.')}
      ${latest?.notes ? `<h3 class="hub-heading">What's new in ${escapeHTML(latest.version)}</h3><pre class="hub-notes">${escapeHTML(latest.notes)}</pre>` : ''}
      ${state.canInstall ? '' : note('This TV cannot install updates itself; install the downloaded package from a computer keyboard.')}`;
  },
  actions: {
    async check(_, ctx) {
      ctx.set({ busy: 'Checking…', message: '' });
      ctx.refresh();
      ctx.set({ state: await sys('updates', { action: 'check' }, { timeout: 70000 }), busy: '' });
    },
    async download(_, ctx) {
      ctx.set({ busy: 'Downloading…' });
      ctx.refresh();
      const result = await sys('updates', { action: 'download' }, { timeout: 600000 });
      ctx.set({ busy: '', state: result.installed ? result : ctx.data.state, message: result.ok ? 'Downloaded and verified.' : result.error });
    },
    async install(version, ctx) {
      ctx.set({ busy: 'Installing… the TV restarts Control Room TV OS when it is done.' });
      ctx.refresh();
      const result = await sys('updates', { action: 'install', version }, { timeout: 660000 });
      ctx.set({ busy: '', message: result.ok ? `Installed ${result.version}. Restarting…` : result.error });
      if (result.ok) setTimeout(() => globalThis.location.reload(), 2000);
    },
    async rollback(_, ctx) {
      const result = await sys('updates', { action: 'rollback' }, { timeout: 660000 });
      ctx.set({ message: result.ok ? `Back on ${result.version}. Restarting…` : result.error });
      if (result.ok) setTimeout(() => globalThis.location.reload(), 2000);
    },
    async auto(_, ctx) { ctx.set({ state: await sys('updates', { action: 'settings', auto: !ctx.data.state.auto }) }); },
  },
};

// ---------- Storage ----------
const cleanLabels = { cache: 'App caches', thumbnails: 'Thumbnails', trash: 'Trash', downloads: 'Downloads folder', updates: 'Old update packages' };

export const storage = {
  id: 'storage-manager',
  title: 'Storage Manager',
  glyph: 'storage',
  description: 'What uses space, and cleaning caches and downloads.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('storage', null, { timeout: 60000 }) : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('The storage manager');
    const { state, message, confirm } = ctx.data;
    if (!state) return note('Measuring… this can take a moment on a big drive.');
    return `${message ? note(message) : ''}
      ${state.disks.map((disk) => `<div class="hub-disk"><p class="hub-label">${escapeHTML(disk.mount)} · ${escapeHTML(disk.type)}</p>
        <div class="hub-meter"><span style="width:${Math.round((disk.used / Math.max(1, disk.size)) * 100)}%"></span></div>
        <p class="hub-small">${bytes(disk.used)} used of ${bytes(disk.size)} · ${bytes(disk.free)} free</p></div>`).join('')}
      <h3 class="hub-heading">What uses space</h3>
      <dl class="hub-stats">${state.usage.map((item) => stat(item.name, bytes(item.bytes))).join('')}</dl>
      <h3 class="hub-heading">Clean up</h3>
      ${state.cleanable.map((item) => row(hubCard('storage-manager', 'ask', item.id, cleanLabels[item.id] ?? item.id,
        `${bytes(item.bytes)}${item.id === 'downloads' ? ' · deletes everything in Downloads' : item.id === 'cache' ? ' · sign-ins stay' : ''}`, 'storage', confirm === item.id),
        ...(confirm === item.id ? [hubButton('storage-manager', 'clean', item.id, `Delete ${bytes(item.bytes)}`, 'trash', true)] : []))).join('')}`;
  },
  actions: {
    ask(id, ctx) { ctx.set({ confirm: ctx.data.confirm === id ? null : id }); },
    async clean(target, ctx) {
      const result = await sys('storage', { action: 'clean', target }, { timeout: 120000 });
      ctx.set({ confirm: null, message: result.ok ? `Freed ${bytes(result.freed)}.` : result.error, state: await sys('storage', null, { timeout: 60000 }) });
    },
  },
};

export const features084 = [guest, cloudSync, backup, updates, storage];
