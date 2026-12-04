// 0.8.2 system panels: HDMI devices, HDMI-CEC, Picture-in-Picture controls, Split screen, and the Quick
// App Switcher (hold Home, or the Recent key R / F10, or "recent apps" from the phone remote).
import { escapeHTML } from './markup.js';
import { fileUrl, hubButton, hubCard, note, row, stat, sys, unavailable } from '../core/hub.js';

const deviceOnly = (what) => unavailable(`${what} works on a Control Room TV OS device. This preview runs in a web browser, so it cannot reach the TV's hardware.`);
const checking = note('Checking this TV…');

export const hdmi = {
  id: 'hdmi',
  title: 'HDMI devices',
  glyph: 'input',
  description: 'Displays, HDMI audio, and HDMI-CEC devices connected to this TV.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('hdmi') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('HDMI detection');
    const { state, message } = ctx.data;
    if (!state) return checking;
    const shown = state.displays.filter((display) => display.connected);
    const free = state.displays.filter((display) => !display.connected);
    return `${message ? note(message) : ''}
      <h3 class="hub-heading">Displays</h3>
      ${shown.length ? shown.map((display) => `<dl class="hub-stats">${stat(display.port, display.name)}${stat('Maker', display.maker ?? '—')}
        ${stat('Best mode', display.modes?.[0] ?? '—')}</dl>`).join('') : note('No display is reported on an HDMI or DisplayPort output.')}
      ${free.length ? note(`Free outputs: ${free.map((display) => display.port).join(', ')}`) : ''}
      <h3 class="hub-heading">HDMI audio</h3>
      ${state.audio.length ? state.audio.map((line) => note(line)).join('') : note('No HDMI audio output was found.')}
      <h3 class="hub-heading">Devices on HDMI-CEC</h3>
      ${state.cec.length ? state.cec.map((device) => row(hubCard('cec', 'switch', device.address, device.name || device.type,
        `${device.type} · ${device.vendor ?? 'Unknown maker'} · ${device.address}${device.power ? ` · ${device.power}` : ''}`, 'input', device.active))).join('')
        : note('Open HDMI-CEC and choose Find devices to list consoles, soundbars, and players.')}
      ${row(hubButton('hdmi', 'reload', '', 'Check again', 'refresh', true, 'data-initial-focus'), hubButton('hdmi', 'cec', '', 'HDMI-CEC', 'remote'))}`;
  },
  actions: {
    async reload(_, ctx) { ctx.set({ state: await sys('hdmi'), message: 'Updated.' }); },
    cec(_, ctx) { ctx.host.openHub?.('cec'); },
  },
};

// Polls HDMI every 15 seconds on a device and reports plug and unplug.
export function createHdmiWatcher({ notify }) {
  let known = null;
  async function check() {
    const state = await sys('hdmi', null, { timeout: 8000 });
    if (state.ok) {
      const now = new Set(state.connected);
      if (known) {
        for (const port of now) if (!known.has(port)) notify('HDMI connected', { detail: port, icon: 'input', key: `hdmi-${port}` });
        for (const port of known) if (!now.has(port)) notify('HDMI disconnected', { detail: port, icon: 'input', key: `hdmi-${port}` });
      }
      known = now;
    }
    setTimeout(check, 15000);
  }
  return { start: () => { void check(); } };
}

export const cec = {
  id: 'cec',
  title: 'HDMI-CEC',
  glyph: 'remote',
  description: 'Turn the TV on and off, use its remote, and switch HDMI devices.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('cec') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('HDMI-CEC');
    const { state, message, busy } = ctx.data;
    if (!state) return checking;
    if (!state.available) return unavailable(state.reason);
    const { tvPower, audio } = state.settings;
    return `${message ? note(message) : ''}${busy ? note(busy) : ''}
      ${row(hubButton('cec', 'send', 'tv-on', 'Turn TV on', 'power', true, 'data-initial-focus'), hubButton('cec', 'send', 'tv-off', 'Turn TV off', 'power'),
        hubButton('cec', 'send', 'active', 'Switch TV to this', 'input'))}
      ${row(hubButton('cec', 'toggle', 'tvPower', `TV follows standby: ${tvPower ? 'On' : 'Off'}`, 'moon', false, `aria-pressed="${tvPower}"`),
        hubButton('cec', 'toggle', 'audio', `Volume keys to TV/receiver: ${audio ? 'On' : 'Off'}`, 'audio', false, `aria-pressed="${audio}"`))}
      <h3 class="hub-heading">Devices</h3>
      ${state.devices.length ? state.devices.map((device) => row(hubCard('cec', 'switch', device.address, device.name || device.type,
        `${device.type} · ${device.address}${device.active ? ' · showing now' : ''}`, 'input', device.active))).join('') : note('No devices listed yet.')}
      ${row(hubButton('cec', 'scan', '', 'Find devices', 'search'), hubButton('cec', 'send', 'standby-all', 'Turn everything off', 'power'))}`;
  },
  actions: {
    async send(action, ctx) {
      const result = await sys('cec', { action }, { timeout: 30000 });
      ctx.set({ message: result.ok ? 'Sent.' : result.error ?? 'The command was not acknowledged.' });
    },
    async toggle(key, ctx) {
      const result = await sys('cec', { action: 'settings', [key]: !ctx.data.state.settings[key] });
      if (result.settings) { ctx.set({ state: result }); ctx.host.cecChanged?.(result.settings); }
    },
    async scan(_, ctx) {
      ctx.set({ busy: 'Asking every HDMI device…' });
      ctx.refresh();
      const result = await sys('cec', { action: 'scan' }, { timeout: 60000 });
      ctx.set({ busy: '', state: result.available ? result : ctx.data.state, message: result.available ? '' : result.error });
    },
    async switch(address, ctx) {
      const result = await sys('cec', { action: 'switch', address }, { timeout: 30000 });
      ctx.set({ message: result.ok ? `Switching to ${address}` : result.error ?? 'The TV did not switch.' });
    },
  },
};

export const pipControls = {
  id: 'pip',
  title: 'Picture-in-Picture',
  glyph: 'media',
  description: 'Keep a video playing in a corner.',
  render(ctx) {
    const current = ctx.host.pip.current();
    if (!current) {
      return `${note('Nothing is in picture-in-picture. While a video plays, press W (or F5) to shrink it to a corner and keep browsing.')}
        ${row(hubButton('pip', 'done', '', 'Done', 'check', true, 'data-initial-focus'))}`;
    }
    return `<dl class="hub-stats">${stat('Playing', current.title)}${stat('Corner', current.corner.replace('-', ' '))}${stat('Size', current.size)}</dl>
      ${row(hubButton('pip', 'expand', '', 'Full screen', 'display', true, 'data-initial-focus'), hubButton('pip', 'pause', '', 'Pause / play', 'pause'),
        hubButton('pip', 'move', '', 'Move', 'chevron-right'), hubButton('pip', 'size', '', 'Bigger / smaller', 'media'), hubButton('pip', 'close', '', 'Close', 'close'))}`;
  },
  actions: {
    expand(_, ctx) { ctx.host.close(); ctx.host.pipExpand(); },
    pause(_, ctx) { ctx.host.pip.togglePause(); },
    move(_, ctx) { ctx.host.pip.move(); },
    size(_, ctx) { ctx.host.pip.resize(); },
    close(_, ctx) { ctx.host.pip.stop(); ctx.host.close(); },
    done(_, ctx) { ctx.host.close(); },
  },
};

const videoSrc = (item) => item.file ? fileUrl(item.file) : item.source;

export const split = {
  id: 'split',
  title: 'Split screen',
  glyph: 'tiles',
  width: 'hub-panel-wide',
  initial: () => ({ left: null, right: null, sound: 'left', picking: 'left' }),
  render(ctx) {
    const { left, right, sound, picking } = ctx.data;
    const videos = ctx.host.videos();
    const pane = (side, item) => `<div class="split-pane" data-side="${side}" data-sound="${sound === side}">
      ${item ? `<video src="${escapeHTML(videoSrc(item))}" autoplay loop playsinline ${sound === side ? '' : 'muted'}></video>
        <span class="split-label">${escapeHTML(item.title)}${sound === side ? ' · sound' : ''}</span>`
        : `<p class="split-empty">${side === 'left' ? 'Left' : 'Right'}: choose a video below</p>`}</div>`;
    return `<div class="split-view">${pane('left', left)}${pane('right', right)}</div>
      ${row(hubButton('split', 'pick', 'left', 'Choose left', 'chevron-left', picking === 'left', `aria-pressed="${picking === 'left'}" data-initial-focus`),
        hubButton('split', 'pick', 'right', 'Choose right', 'chevron-right', picking === 'right', `aria-pressed="${picking === 'right'}"`),
        hubButton('split', 'sound', '', `Sound: ${sound === 'left' ? 'left' : 'right'}`, 'audio'), hubButton('split', 'swap', '', 'Swap', 'refresh'),
        hubButton('split', 'exit', '', 'Exit split screen', 'close'))}
      <h3 class="hub-heading">Videos for the ${picking} side</h3>
      ${videos.length ? videos.slice(0, 12).map((item) => row(hubCard('split', 'set', item.id, item.title, item.meta ?? 'Video', 'media'))).join('')
        : note('No videos yet. Add some in Live & Media › Files or on a USB drive.')}
      ${note('Split screen plays two videos from your library side by side. Streaming apps open full screen in their own window, so they cannot share the screen.')}`;
  },
  actions: {
    pick(side, ctx) { ctx.set({ picking: side }); },
    set(id, ctx) {
      const item = ctx.host.videos().find((video) => video.id === id);
      if (!item) return;
      const side = ctx.data.picking;
      ctx.set({ [side]: item, picking: side === 'left' ? 'right' : 'left' });
    },
    sound(_, ctx) { ctx.set({ sound: ctx.data.sound === 'left' ? 'right' : 'left' }); },
    swap(_, ctx) { ctx.set({ left: ctx.data.right, right: ctx.data.left }); },
    exit(_, ctx) { ctx.set({ left: null, right: null }); ctx.host.close(); },
  },
};

export const switcher = {
  id: 'switcher',
  title: 'Recent apps',
  glyph: 'apps',
  render(ctx) {
    const apps = ctx.host.recentApps();
    const titles = ctx.host.recentTitles();
    const pip = ctx.host.pip.current();
    return `${pip ? row(hubCard('switcher', 'pip', '', `Picture-in-picture: ${pip.title}`, 'OK opens it full screen', 'media', true)) : ''}
      <h3 class="hub-heading">Apps</h3>
      ${apps.length ? `<div class="action-row hub-row switcher-row" data-focus-row>${apps.slice(0, 8).map((app, index) => hubCard('switcher', 'app', app.id, app.name,
        index === 0 ? 'Last used' : `#${index + 1}`, 'apps')).join('')}</div>` : note('Apps you open show up here.')}
      ${titles.length ? `<h3 class="hub-heading">Watching</h3><div class="action-row hub-row switcher-row" data-focus-row>${titles.slice(0, 4).map((item) =>
        hubCard('switcher', 'media', item.id, item.title, item.meta ?? '', 'media')).join('')}</div>` : ''}
      ${row(hubButton('switcher', 'home', '', 'Home', 'home'), ...(apps.length ? [hubButton('switcher', 'clear', '', 'Clear recent apps', 'trash')] : []))}
      <p class="panel-copy hub-small">Hold Home, or press R or F10, to open this from anywhere.</p>`;
  },
  actions: {
    app(id, ctx) { ctx.host.close(); ctx.host.launchApp(id); },
    media(id, ctx) { ctx.host.close(); ctx.host.openMedia(id); },
    pip(_, ctx) { ctx.host.close(); ctx.host.pipExpand(); },
    home(_, ctx) { ctx.host.close(); ctx.host.goHome(); },
    clear(_, ctx) { ctx.host.clearRecentApps(); },
  },
};

export const features082 = [hdmi, cec, pipControls, split, switcher];
