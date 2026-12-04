// 0.8.1 system panels: Casting, Screen Mirroring, Wi-Fi manager, and Bluetooth (Phone keyboard lives in
// ui/phone/remote.html and the phone remote handling in ui/scripts/app.js).
import { escapeHTML } from './markup.js';
import { field, hubButton, hubCard, note, row, stat, sys, unavailable } from '../core/hub.js';

const deviceOnly = (what) => unavailable(`${what} works on a Control Room TV OS device. This preview runs in a web browser, so it cannot reach the TV's hardware.`);
const checking = note('Checking this TV…');
const onOff = (value) => (value ? 'On' : 'Off');

async function castAction(ctx, body) {
  const result = await sys('cast', body);
  if (result.services) ctx.set({ state: result, message: '' });
  else ctx.set({ message: result.error ?? 'Something went wrong' });
}

export const casting = {
  id: 'casting',
  title: 'Casting',
  glyph: 'stream-play',
  description: 'Send videos, music, and photos from phone apps to the TV.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('cast') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('Casting');
    const { state, message } = ctx.data;
    if (!state) return checking;
    const { dlna, airplay } = state.services;
    return `${message ? note(message) : ''}
      <p class="panel-copy">The TV shows up as <strong>${escapeHTML(state.settings.name)}</strong> in apps that cast with UPnP/DLNA
        (VLC, BubbleUPnP, many gallery and music apps) and, with AirPlay on, on iPhone, iPad, and Mac.</p>
      <dl class="hub-stats">${stat('DLNA casting', dlna.installed ? (dlna.running ? 'Ready' : 'Off') : 'Not installed')}
        ${stat('AirPlay', airplay.installed ? (airplay.running ? 'Ready' : 'Off') : 'Not installed')}</dl>
      ${dlna.installed ? row(dlna.running ? hubButton('casting', 'stop', 'dlna', 'Turn off DLNA casting', 'power', false, 'data-initial-focus')
        : hubButton('casting', 'start', 'dlna', 'Turn on DLNA casting', 'stream-play', true, 'data-initial-focus'),
      hubButton('casting', 'auto', 'dlna', `Start with Control Room TV OS: ${onOff(dlna.autostart)}`, 'power'))
        : note('DLNA casting needs gmediarender, which is not installed.')}
      ${airplay.installed ? row(airplay.running ? hubButton('casting', 'stop', 'airplay', 'Turn off AirPlay', 'power')
        : hubButton('casting', 'start', 'airplay', 'Turn on AirPlay', 'stream-play'),
      hubButton('casting', 'auto', 'airplay', `Start with Control Room TV OS: ${onOff(airplay.autostart)}`, 'power'))
        : note('AirPlay needs UxPlay, which is not installed.')}
      <form class="hub-form" data-hub-submit="casting:rename">${field('name', 'TV name for casting', state.settings.name, 'maxlength="40"')}</form>
      ${row(hubButton('casting', 'rename', '', 'Save name', 'check'))}
      ${note(`Not available: ${state.unsupported.join(' and ')} receivers are not free software, so phones that only offer those cannot cast here.`)}`;
  },
  actions: {
    start: (service, ctx) => castAction(ctx, { action: 'start', service }),
    stop: (service, ctx) => castAction(ctx, { action: 'stop', service }),
    auto: (service, ctx) => castAction(ctx, { action: 'settings', autostart: { [service]: !ctx.data.state.services[service].autostart } }),
    rename: (_, ctx) => castAction(ctx, { action: 'settings', name: ctx.field('name').trim() }),
  },
};

export const mirroring = {
  id: 'mirroring',
  title: 'Screen Mirroring',
  glyph: 'display',
  description: 'Show your iPhone, iPad, or Mac screen on the TV.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('cast') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('Screen Mirroring');
    const { state, message } = ctx.data;
    if (!state) return checking;
    const airplay = state.services.airplay;
    if (!airplay.installed) {
      return `${unavailable('Screen Mirroring needs UxPlay (the uxplay package), which is not installed on this TV.')}
        ${note('Android and Windows screen casting (Miracast) is not available as free software for TVs, so it is not offered.')}`;
    }
    const { resolution, fps } = state.settings;
    return `${message ? note(message) : ''}
      <dl class="hub-stats">${stat('Mirroring', airplay.running ? 'Waiting for a device' : 'Off')}${stat('Quality', `${resolution} · ${fps} fps`)}
        ${stat('Name', state.settings.name)}</dl>
      <p class="panel-copy">${airplay.running ? `On your iPhone or iPad, open Control Center › Screen Mirroring and choose <strong>${escapeHTML(state.settings.name)}</strong>. On a Mac, use the Screen Mirroring menu.`
        : 'Turn on mirroring, then pick this TV in Screen Mirroring on your iPhone, iPad, or Mac.'}</p>
      ${row(airplay.running ? hubButton('mirroring', 'stop', '', 'Stop mirroring', 'power', false, 'data-initial-focus')
        : hubButton('mirroring', 'start', '', 'Turn on mirroring', 'display', true, 'data-initial-focus'),
      hubButton('mirroring', 'auto', '', `Start with Control Room TV OS: ${onOff(airplay.autostart)}`, 'power'))}
      <h3 class="hub-heading">Quality</h3>
      ${row(...['1280x720', '1920x1080', '3840x2160'].map((value) => hubButton('mirroring', 'resolution', value,
        { '1280x720': '720p', '1920x1080': '1080p', '3840x2160': '4K' }[value], value === resolution ? 'check' : '', false, `aria-pressed="${value === resolution}"`)))}
      ${row(...[24, 30, 60].map((value) => hubButton('mirroring', 'fps', value, `${value} fps`, value === fps ? 'check' : '', false, `aria-pressed="${value === fps}"`)))}
      ${note('Android and Windows screen casting (Miracast) is not available as free software for TVs.')}`;
  },
  actions: {
    start: (_, ctx) => castAction(ctx, { action: 'start', service: 'airplay' }),
    stop: (_, ctx) => castAction(ctx, { action: 'stop', service: 'airplay' }),
    auto: (_, ctx) => castAction(ctx, { action: 'settings', autostart: { airplay: !ctx.data.state.services.airplay.autostart } }),
    resolution: (value, ctx) => castAction(ctx, { action: 'settings', resolution: value }),
    fps: (value, ctx) => castAction(ctx, { action: 'settings', fps: Number(value) }),
  },
};

export const wifiManager = {
  id: 'wifi-manager',
  title: 'Wi-Fi manager',
  glyph: 'wifi',
  description: 'Saved networks, connection details, and a troubleshooter.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('network') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('The Wi-Fi manager');
    const { state, steps, running, message } = ctx.data;
    if (!state) return checking;
    if (!state.available) return unavailable(state.reason);
    const info = state.details;
    return `${message ? note(message) : ''}
      ${info ? `<dl class="hub-stats">${stat('Connected', info.connection ?? info.device)}${stat('Type', info.type === 'wifi' ? 'Wi-Fi' : 'Cable')}
        ${stat('Address', (info.addresses[0] ?? '—').split('/')[0])}${stat('Router', info.gateway ?? '—')}
        ${info.signal ? stat('Signal', `${info.signal}%`) : ''}${info.rate ? stat('Speed', info.rate) : ''}</dl>` : note('Not connected to a network.')}
      ${row(hubButton('wifi-manager', 'networks', '', 'Choose a network', 'wifi', true, 'data-initial-focus'),
        hubButton('wifi-manager', 'check', '', running ? 'Checking…' : 'Troubleshoot', 'refresh'),
        hubButton('wifi-manager', 'fix', '', 'Fix connection', 'power'))}
      ${steps ? `<h3 class="hub-heading">Troubleshooter</h3><ul class="hub-steps">${steps.map((step) => `<li data-ok="${step.ok}">
        <strong>${step.ok ? '✓' : '✕'} ${escapeHTML(step.name)}</strong> <span>${escapeHTML(step.detail)}</span>
        ${step.fix ? `<em>${escapeHTML(step.fix)}</em>` : ''}</li>`).join('')}</ul>` : ''}
      <h3 class="hub-heading">Saved networks</h3>
      ${state.saved.length ? state.saved.map((network) => row(
        hubCard('wifi-manager', 'noop', network.name, network.name, network.active ? 'Connected now' : 'Saved', 'wifi', network.active),
        hubButton('wifi-manager', 'forget', network.name, 'Forget', 'trash'))).join('') : note('No saved Wi-Fi networks.')}`;
  },
  actions: {
    networks(_, ctx) { ctx.host.openSetting?.('network'); },
    noop() {},
    async check(_, ctx) {
      ctx.set({ running: true });
      ctx.refresh();
      const result = await sys('network', { action: 'troubleshoot' }, { timeout: 30000 });
      ctx.set({ running: false, steps: result.steps ?? null, message: result.ok ? '' : result.error });
    },
    async fix(_, ctx) {
      ctx.set({ message: 'Restarting Wi-Fi and reconnecting…' });
      ctx.refresh();
      const result = await sys('network', { action: 'fix' }, { timeout: 90000 });
      ctx.set({ steps: result.steps ?? null, message: result.ok ? 'Done. Results below.' : result.error, state: await sys('network') });
    },
    async forget(name, ctx) {
      const result = await sys('network', { action: 'forget', name });
      ctx.set({ message: result.ok ? `Forgot ${name}` : result.error, state: await sys('network') });
    },
  },
};

export const bluetooth = {
  id: 'bluetooth',
  title: 'Bluetooth devices',
  glyph: 'bluetooth',
  description: 'Pair controllers, headphones, speakers, keyboards, and remotes.',
  async load(ctx) { ctx.set({ state: ctx.onDevice ? await sys('bluetooth') : null }); },
  render(ctx) {
    if (!ctx.onDevice) return deviceOnly('Bluetooth');
    const { state, message, busy } = ctx.data;
    if (!state) return checking;
    if (!state.available) return unavailable(state.reason);
    if (!state.powered) {
      return `${message ? note(message) : ''}${note('Bluetooth is off.')}
        ${row(hubButton('bluetooth', 'power', 'on', 'Turn Bluetooth on', 'bluetooth', true, 'data-initial-focus'))}`;
    }
    return `${message ? note(message) : ''}${busy ? note(busy) : ''}
      ${row(hubButton('bluetooth', 'scan', '', 'Find devices', 'search', true, 'data-initial-focus'), hubButton('bluetooth', 'power', 'off', 'Turn Bluetooth off', 'power'))}
      <h3 class="hub-heading">Paired</h3>
      ${state.paired.length ? state.paired.map((device) => row(
        hubCard('bluetooth', device.connected ? 'disconnect' : 'connect', device.address, device.name,
          `${device.kind} · ${device.connected ? 'Connected' : 'Not connected'}${device.battery !== null ? ` · ${device.battery}% battery` : ''}`, 'bluetooth', device.connected),
        hubButton('bluetooth', 'remove', device.address, 'Forget', 'trash'))).join('') : note('No paired devices yet.')}
      <h3 class="hub-heading">Nearby</h3>
      ${state.nearby.length ? state.nearby.map((device) => row(hubCard('bluetooth', 'pair', device.address, device.name, 'OK to pair', 'bluetooth'))).join('')
        : note('Put your controller, headphones, speaker, or keyboard in pairing mode, then choose Find devices.')}`;
  },
  actions: {
    async power(value, ctx) { const result = await sys('bluetooth', { action: 'power', on: value === 'on' }); ctx.set({ state: result.available ? result : ctx.data.state }); },
    async scan(_, ctx) {
      ctx.set({ busy: 'Looking for devices for 10 seconds…', message: '' });
      ctx.refresh();
      const result = await sys('bluetooth', { action: 'scan' }, { timeout: 30000 });
      ctx.set({ busy: '', state: result.available ? result : ctx.data.state });
    },
    async pair(address, ctx) {
      ctx.set({ busy: 'Pairing…', message: '' });
      ctx.refresh();
      const result = await sys('bluetooth', { action: 'pair', address }, { timeout: 45000 });
      ctx.set({ busy: '', message: result.ok ? 'Paired and connected.' : result.error, state: result.available ? result : ctx.data.state });
    },
    async connect(address, ctx) { const r = await sys('bluetooth', { action: 'connect', address }, { timeout: 30000 }); ctx.set({ state: r.available ? r : ctx.data.state, message: r.ok ? 'Connected.' : 'Could not connect. Is the device on and nearby?' }); },
    async disconnect(address, ctx) { const r = await sys('bluetooth', { action: 'disconnect', address }, { timeout: 30000 }); ctx.set({ state: r.available ? r : ctx.data.state }); },
    async remove(address, ctx) { const r = await sys('bluetooth', { action: 'remove', address }, { timeout: 30000 }); ctx.set({ state: r.available ? r : ctx.data.state, message: r.ok ? 'Forgotten.' : '' }); },
  },
};

export const features081 = [casting, mirroring, wifiManager, bluetooth];
