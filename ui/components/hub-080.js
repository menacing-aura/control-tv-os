// 0.8.0 system panels: Android apps, Phone remote, Voice Assistant, and the file viewer that Universal
// Search and the File Manager open. See ui/core/hub.js for how a feature is shown and redrawn.
import { escapeHTML } from './markup.js';
import { fileUrl, field, hubButton, hubCard, note, onDevice, row, stat, sys, unavailable } from '../core/hub.js';
import { examples, parseCommand } from '../core/voice-commands.js';
import { readA11y, subtitleFor } from '../core/a11y.js';

const deviceOnly = (what) => unavailable(`${what} works on a Control Room TV OS device. This preview runs in a web browser, so it cannot reach the TV's hardware.`);
const checking = note('Checking this TV…');

export const android = {
  id: 'android',
  title: 'Android apps',
  glyph: 'apps',
  description: 'Install and open Android apps (.apk) with the compatibility layer.',
  async load(ctx) {
    ctx.set({ state: ctx.onDevice ? await sys('android') : null });
  },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('Android apps');
    const { state, message } = ctx.data;
    if (!state) return checking;
    if (!state.available) {
      return `${unavailable(state.reason ?? 'Android apps are not supported on this hardware.')}
        <p class="panel-copy">Android apps run through Waydroid (waydro.id), which needs a kernel with binder support.
        Once it is installed and set up, this page lists your Android apps and the .apk files in Downloads or on a USB drive.</p>
        ${row(hubButton('android', 'reload', '', 'Check again', 'refresh', false, 'data-initial-focus'))}`;
    }
    const apps = state.apps ?? [];
    return `${message ? note(message) : ''}
      <dl class="hub-stats">${stat('Android', state.session ? 'Running' : state.initialized ? 'Stopped' : 'Not set up')}
        ${stat('Apps', String(apps.length))}${stat('Display', state.display === 'wayland' ? 'Wayland' : state.display === 'cage' ? 'Full screen (cage)' : 'Needs cage')}</dl>
      ${state.reason ? note(state.reason) : ''}${state.note ? note(state.note) : ''}
      ${row(state.session ? hubButton('android', 'stop', '', 'Stop Android', 'power') : hubButton('android', 'start', '', 'Start Android', 'play', true, 'data-initial-focus'),
        hubButton('android', 'reload', '', 'Refresh', 'refresh'))}
      ${apps.length ? `<h3 class="hub-heading">Installed Android apps</h3>${apps.slice(0, 24).map((app) => row(
        hubCard('android', 'launch', app.package, app.name || app.package, app.package, 'apps'),
        hubButton('android', 'remove', app.package, 'Uninstall', 'trash'))).join('')}` : ''}
      <h3 class="hub-heading">Install from a file</h3>
      ${(state.apks ?? []).length ? state.apks.map((apk) => row(hubCard('android', 'install', apk.path, apk.name, apk.path, 'download'))).join('')
        : note('No .apk files found in Downloads or on USB drives.')}`;
  },
  actions: {
    async reload(_, ctx) { ctx.set({ state: null, message: '' }); ctx.refresh(); ctx.set({ state: await sys('android') }); },
    async start(_, ctx) {
      const result = await sys('android', { action: 'start' });
      ctx.set({ message: result.ok ? 'Starting Android… this can take half a minute.' : result.error });
      setTimeout(() => { void ctx.feature.actions.reload('', ctx).then(ctx.refresh); }, 8000);
    },
    async stop(_, ctx) { await sys('android', { action: 'stop' }); ctx.set({ state: await sys('android') }); },
    async launch(pkg, ctx) {
      const result = await sys('android', { action: 'launch', package: pkg });
      ctx.notify(result.ok ? 'Opening Android app' : 'Could not open the app', { detail: result.ok ? pkg : result.error, icon: 'apps', key: 'android' });
    },
    async remove(pkg, ctx) {
      const result = await sys('android', { action: 'remove', package: pkg }, { timeout: 70000 });
      ctx.set({ message: result.ok ? `Removed ${pkg}` : result.error, state: await sys('android') });
    },
    async install(path, ctx) {
      ctx.set({ message: 'Installing… this can take a minute.' });
      ctx.refresh();
      const result = await sys('android', { action: 'install', path }, { timeout: 190000 });
      ctx.set({ message: result.ok ? 'Installed. It is now in the list above.' : result.error, state: await sys('android') });
    },
  },
};

export const phoneRemote = {
  id: 'phone-remote',
  title: 'Phone remote',
  glyph: 'remote',
  description: 'Control the TV and type from your phone on the same network.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('remote') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('The phone remote');
    const { state } = ctx.data;
    if (!state) return checking;
    if (!state.enabled) {
      return `<p class="panel-copy">Turn this on and open the address on a phone connected to the same Wi-Fi. The phone gets a
        touch remote, a keyboard for the TV, and a command box. Only phones that type the pairing code shown here can control the TV.</p>
        ${state.phones?.length ? note(`${state.phones.length} paired phone${state.phones.length === 1 ? '' : 's'}`) : ''}
        ${row(hubButton('phone-remote', 'enable', '', 'Turn on phone remote', 'remote', true, 'data-initial-focus'),
          ...(state.phones?.length ? [hubButton('phone-remote', 'forget', '', 'Forget phones', 'trash')] : []))}`;
    }
    const qr = state.qr && state.qr.startsWith('<svg') ? `<div class="hub-qr" aria-label="QR code for the phone remote">${state.qr}</div>` : '';
    return `<div class="hub-pair">${qr}
        <div><p class="hub-label">On your phone, open</p>
        <p class="hub-big">${escapeHTML(state.urls?.[0] ?? 'Connect the TV to a network first')}</p>
        <p class="hub-label">Pairing code</p><p class="hub-code">${escapeHTML(state.code ?? '------')}</p>
        ${state.reason ? note(state.reason) : ''}
        ${note(`${state.phones?.length ?? 0} paired phone${state.phones?.length === 1 ? '' : 's'}`)}</div></div>
      ${row(hubButton('phone-remote', 'code', '', 'New code', 'refresh', false, 'data-initial-focus'),
        hubButton('phone-remote', 'forget', '', 'Forget phones', 'trash'),
        hubButton('phone-remote', 'disable', '', 'Turn off', 'power'))}`;
  },
  actions: {
    async enable(_, ctx) {
      const state = await sys('remote', { action: 'enable' });
      ctx.set({ state: state.ok ? state : { ...(ctx.data.state ?? {}), enabled: false } });
      if (!state.ok) ctx.notify('Phone remote', { detail: state.error, icon: 'remote', key: 'phone-remote' });
      ctx.host.remoteChanged?.();
    },
    async disable(_, ctx) { ctx.set({ state: await sys('remote', { action: 'disable' }) }); ctx.host.remoteChanged?.(); },
    async code(_, ctx) { ctx.set({ state: await sys('remote', { action: 'new-code' }) }); },
    async forget(_, ctx) { ctx.set({ state: await sys('remote', { action: 'forget-phones' }) }); },
  },
};

// Phone remote events reach the TV through the 127.0.0.1 bridge. Polls quickly while the remote is on
// and only every few seconds otherwise.
export function createRemoteListener({ handle }) {
  let seq = null;
  let timer = null;
  let enabled = false;
  async function poll() {
    const result = await sys('remote', null, { query: `since=${seq ?? 0}`, timeout: 4000 });
    if (result.ok) {
      enabled = result.enabled;
      if (seq === null) seq = result.seq;
      else for (const event of result.events ?? []) { seq = Math.max(seq, event.seq); handle(event); }
    }
    timer = setTimeout(poll, enabled ? 300 : 5000);
  }
  return {
    start() { if (onDevice() && !timer) void poll(); },
    wake() { clearTimeout(timer); timer = null; void poll(); },
  };
}

export const voice = {
  id: 'voice',
  title: 'Voice Assistant',
  glyph: 'audio',
  description: 'Say or type "open YouTube", "volume 30", or "play my movie".',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('voice') : null }); },
  render(ctx) {
    const { state, heard, reply, listening } = ctx.data;
    const mic = !ctx.onDevice ? note('Microphone listening works on a Control Room TV OS device. Typed commands work here too.')
      : !state ? checking
        : state.available ? row(hubButton('voice', 'listen', '', listening ? 'Listening…' : 'Hold still and speak', 'audio', true, `data-initial-focus ${listening ? 'disabled' : ''}`))
          : note(`${state.reason} You can still type commands.`);
    return `${mic}
      ${heard ? `<p class="hub-heard">“${escapeHTML(heard)}”</p>` : ''}${reply ? note(reply) : ''}
      <form class="hub-form" data-hub-submit="voice:run">${field('command', 'Type a command, like open YouTube')}</form>
      ${row(hubButton('voice', 'run', '', 'Run command', 'check'))}
      <h3 class="hub-heading">Try</h3>
      ${row(...examples.slice(0, 3).map((text) => hubButton('voice', 'say', text, text, 'sparkle')))}
      ${row(...examples.slice(3).map((text) => hubButton('voice', 'say', text, text, 'sparkle')))}
      <p class="panel-copy hub-small">Speech is recognized on this TV; nothing is sent anywhere. The phone remote's command box works the same way.</p>`;
  },
  actions: {
    async listen(_, ctx) {
      ctx.set({ listening: true, reply: '' });
      ctx.refresh();
      const result = await sys('voice', { action: 'listen', seconds: 4 }, { timeout: 30000 });
      ctx.set({ listening: false });
      if (!result.ok) { ctx.set({ reply: result.error }); return; }
      ctx.set({ heard: result.text, reply: ctx.host.runCommand(result.text) });
    },
    run(_, ctx) {
      const text = ctx.field('command').trim();
      if (text) ctx.set({ heard: text, reply: ctx.host.runCommand(text) });
    },
    say(text, ctx) { ctx.set({ heard: text, reply: ctx.host.runCommand(text) }); },
  },
};

// Carries out a parsed command; returns what happened, in words, for the panel and the notification.
export function runVoiceCommand(text, host) {
  const intent = parseCommand(text, { apps: host.apps(), titles: host.titles() });
  switch (intent.type) {
    case 'open': host.close?.(); host.launchApp(intent.id); return `Opening ${intent.name}`;
    case 'volume': host.setVolume(intent.value); return `Volume ${intent.value}`;
    case 'volume-step': host.adjustVolume(intent.value); return intent.value > 0 ? 'Volume up' : 'Volume down';
    case 'mute': host.setMuted(intent.value); return intent.value ? 'Muted' : 'Sound on';
    case 'brightness': host.setBrightness(intent.value); return `Brightness ${intent.value}`;
    case 'sleep': host.setSleep(intent.minutes); return intent.minutes ? `Sleeping in ${intent.minutes} minutes` : 'Sleep timer off';
    case 'home': host.goHome(); return 'Going home';
    case 'search': host.close?.(); host.openSearch(intent.query); return `Searching for ${intent.query}`;
    case 'play': host.close?.(); host.openMedia(intent.id); return `Playing ${intent.name}`;
    case 'resume': host.close?.(); return host.resume() ? 'Picking up where you left off' : 'Nothing to resume yet';
    case 'recent': host.openRecent?.(); return 'Recent apps';
    case 'screensaver': host.screensaver(); return 'Screensaver';
    case 'pip': host.togglePip?.(); return 'Picture-in-picture';
    case 'split': host.close?.(); host.openHub?.('split'); return 'Split screen';
    case 'media': host.mediaKey('playPause'); return 'Paused';
    case 'game': host.setGameMode?.(intent.value); return intent.value ? 'Game Mode on' : 'Game Mode off';
    case 'overlay': return host.toggleOverlay?.() === 'off' ? 'Performance overlay off' : 'Performance overlay on';
    case 'panel':
      if (host.isKids?.() && intent.id !== 'accessibility-center') return 'Not on the Kids profile';
      host.close?.(); host.openHub?.(intent.id); return { files: 'File Manager', shares: 'Network shares', game: 'Game Mode',
      'accessibility-center': 'Accessibility Center', developer: 'Developer Mode' }[intent.id];
    default: return `Sorry, I did not understand “${intent.text}”. Try “open YouTube” or “volume 30”.`;
  }
}

export const viewer = {
  id: 'viewer',
  title: 'File',
  glyph: 'folder',
  width: 'hub-panel-wide',
  render(ctx) {
    const file = ctx.data.file;
    if (!file) return note('No file chosen.');
    const url = fileUrl(file.path);
    if (!url) return deviceOnly('Opening files');
    const track = ctx.data.subtitle?.file === file.path && readA11y().showCaptions
      ? `<track kind="subtitles" label="${escapeHTML(ctx.data.subtitle.name)}" src="${escapeHTML(ctx.data.subtitle.url)}" default>` : '';
    const media = file.kind === 'video' ? `<video class="hub-media" src="${escapeHTML(url)}" controls autoplay data-focus>${track}</video>`
      : file.kind === 'audio' ? `<audio class="hub-audio" src="${escapeHTML(url)}" controls autoplay data-focus></audio>`
        : file.kind === 'image' ? `<img class="hub-media" src="${escapeHTML(url)}" alt="${escapeHTML(file.name)}">`
          : note('Control Room TV OS can play videos and music and show pictures. This kind of file cannot be opened on the TV.');
    return `<p class="hub-label">${escapeHTML(file.name)}</p>${media}
      ${row(hubButton('viewer', 'close', '', 'Done', 'check', file.kind !== 'video' && file.kind !== 'audio', 'data-initial-focus'),
        ...(file.kind === 'video' ? [hubButton('viewer', 'pip', '', 'Picture-in-picture', 'media')] : []))}`;
  },
  actions: {
    close(_, ctx) { ctx.host.close?.(); },
    pip(_, ctx) {
      const { file } = ctx.data;
      const time = ctx.root()?.querySelector('video')?.currentTime ?? 0;
      ctx.host.close?.();
      ctx.host.pip.start({ title: file.name, src: fileUrl(file.path), time, file });
    },
  },
};

// 0.8.5: captions from a subtitle file next to the video (same name, .vtt or .srt), styled in the Accessibility
// Center. Added to the playing <video> without restarting it; kept for when the viewer is drawn again.
export async function attachCaptions(ctx) {
  const { file } = ctx.data;
  if (file?.kind !== 'video' || !ctx.onDevice || !readA11y().showCaptions) return;
  const found = ctx.data.subtitle?.file === file.path ? ctx.data.subtitle : await subtitleFor(file.path, { sys, fileUrl });
  if (!found || ctx.data.file?.path !== file.path) return;
  ctx.set({ subtitle: { ...found, file: file.path } });
  const video = ctx.root()?.querySelector('video');
  if (!video || video.querySelector('track')) return;
  const track = document.createElement('track');
  Object.assign(track, { kind: 'subtitles', label: found.name, src: found.url, default: true });
  video.append(track);
  if (video.textTracks[0]) video.textTracks[0].mode = 'showing';
}

export const features080 = [android, phoneRemote, voice, viewer];
