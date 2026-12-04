// Settings › Network on a Control OS device: real Wi-Fi through the launch bridge (GET/POST /wifi,
// which uses NetworkManager's nmcli). Pick a network with the arrows and OK, type the password with
// the on-screen keyboard (or a real keyboard), and Connect. Without the bridge (a browser preview)
// the panel keeps the simulated Wi-Fi switch.
import { bridgeEndpoint } from '../core/launcher.js';
import { icon } from '../scripts/icons.js';
import { actionButton, actions, button, escapeHTML } from './markup.js';

const layers = {
  lower: ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm-_.'],
  upper: ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM-_.'],
  symbols: ['!@#$%^&*()', '+=[]{}<>/\\', '\'":;,?|`~', '1234567890'],
};

export function wifiAvailable() {
  return bridgeEndpoint(globalThis.location, '/wifi') !== null;
}

async function request(method, body, timeout) {
  const endpoint = bridgeEndpoint(globalThis.location, '/wifi');
  if (!endpoint) return { ok: false, available: false };
  const options = { method, cache: 'no-store', signal: AbortSignal.timeout(timeout) };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  try {
    const response = await fetch(endpoint, options);
    return await response.json();
  } catch {
    return { ok: false, error: 'Control OS could not reach the network service' };
  }
}

function bars(signal) {
  return signal >= 75 ? '▂▄▆█' : signal >= 50 ? '▂▄▆' : signal >= 25 ? '▂▄' : '▂';
}

function keyboard(layer) {
  const rows = layers[layer].map((row) => `<div class="keyboard-row" data-focus-row>
    ${[...row].map((key) => button('wifi-key', key, escapeHTML(key), 'keyboard-key')).join('')}</div>`).join('');
  return `${rows}<div class="keyboard-row" data-focus-row>
    ${button('wifi-key', 'shift', layer === 'upper' ? 'abc' : 'ABC', 'keyboard-key wide-key')}
    ${button('wifi-key', 'symbols', layer === 'symbols' ? 'abc' : '#+=', 'keyboard-key wide-key')}
    ${button('wifi-key', 'space', 'Space', 'keyboard-key wide-key')}
    ${button('wifi-key', 'delete', 'Delete', 'keyboard-key wide-key')}
    ${button('wifi-key', 'show', 'Show', 'keyboard-key wide-key')}
  </div>`;
}

// The panel shell; the list fills in once the bridge answers (createWifi().mounted).
export function wifiPanelBody() {
  return `
    <p class="panel-copy" data-wifi-status role="status">Looking for Wi-Fi networks…</p>
    <div class="wifi-networks" data-wifi-list></div>
    <div class="wifi-join" data-wifi-join></div>
    ${actions(actionButton('wifi-scan', 'scan', 'Scan again', 'wifi', false, 'data-initial-focus'),
      actionButton('wifi-radio', 'toggle', 'Turn Wi-Fi off', 'power', false, 'data-wifi-radio'),
      actionButton('wifi-disconnect', 'off', 'Disconnect', 'close', false, 'data-wifi-disconnect hidden'),
      actionButton('hub-open', 'wifi-manager', 'Saved & troubleshoot', 'settings'),
      actionButton('close', 'done', 'Done', 'check'))}`;
}

export function createWifi({ notify, focus, currentNode }) {
  let state = null;
  let joining = null;
  let layer = 'lower';
  let busy = false;

  const node = () => {
    const root = currentNode();
    return root?.querySelector('[data-wifi-list]') ? root : null;
  };

  function setStatus(text) {
    const status = node()?.querySelector('[data-wifi-status]');
    if (status) status.textContent = text;
  }

  function statusText() {
    if (!state) return 'Looking for Wi-Fi networks…';
    if (!state.available) return state.ethernet ? 'Connected by cable. No Wi-Fi adapter was found.' : (state.reason || state.error || 'Wi-Fi is not available on this device.');
    if (!state.enabled) return 'Wi-Fi is off.';
    if (state.connected) return `Connected to ${state.connected}.`;
    if (state.ethernet) return 'Connected by cable. Choose a Wi-Fi network to use it instead.';
    return state.networks.length ? 'Choose a network.' : 'No networks found. Move closer to the router and scan again.';
  }

  function renderList() {
    const root = node();
    if (!root) return;
    const list = root.querySelector('[data-wifi-list]');
    const networks = state?.available && state.enabled ? state.networks : [];
    list.innerHTML = networks.slice(0, 12).map((network) => `<div class="action-row" data-focus-row>${button('wifi-pick', network.ssid, `
      ${icon(network.secure ? 'lock' : 'wifi', 'setting-icon')}
      <span><strong class="card-title">${escapeHTML(network.ssid)}</strong>
      <span class="card-meta">${network.active ? 'Connected · ' : network.known ? 'Saved · ' : ''}${network.secure ? 'Secured' : 'Open'} · ${bars(network.signal)}</span></span>`,
      'setting-card wifi-network', `aria-pressed="${network.active}"`)}</div>`).join('');
    const radio = root.querySelector('[data-wifi-radio] span');
    if (radio) radio.textContent = state?.enabled === false ? 'Turn Wi-Fi on' : 'Turn Wi-Fi off';
    root.querySelector('[data-wifi-radio]').hidden = !state?.available;
    root.querySelector('[data-wifi-disconnect]').hidden = !state?.connected;
    setStatus(statusText());
  }

  function renderJoin() {
    const root = node();
    if (!root) return;
    const join = root.querySelector('[data-wifi-join]');
    if (!joining) {
      join.innerHTML = '';
      return;
    }
    join.innerHTML = `
      <form id="wifi-form" class="search-field" autocomplete="off" data-focus-row>
        <div class="search-input-wrap">${icon('lock')}
          <input type="text" id="wifi-password" class="wifi-key-field" name="control-wifi-key" data-masked="true"
            aria-label="Password for ${escapeHTML(joining)}" placeholder="Password for ${escapeHTML(joining)}"
            autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="63"
            data-lpignore="true" data-1p-ignore data-form-type="other" data-focus>
        </div>
      </form>
      <div class="search-keyboard wifi-keyboard" aria-label="On-screen keyboard">${keyboard(layer)}</div>
      ${actions(actionButton('wifi-connect', joining, 'Connect', 'check', true), actionButton('wifi-cancel', 'cancel', 'Cancel', 'close'))}`;
  }

  async function refresh({ rescan = true, focusList = false } = {}) {
    if (!rescan) setStatus('Checking Wi-Fi…');
    else setStatus('Looking for Wi-Fi networks…');
    state = await request('GET', null, 40000);
    renderList();
    const root = node();
    if (focusList && root) focus(root.querySelector('[data-action="wifi-pick"]') ?? root.querySelector('[data-action="wifi-scan"]'));
  }

  async function connect(ssid, password) {
    if (busy) return;
    busy = true;
    setStatus(`Connecting to ${ssid}…`);
    const result = await request('POST', { action: 'connect', ssid, password: password || undefined }, 60000);
    busy = false;
    if (result.ok) {
      joining = null;
      renderJoin();
      notify('Wi-Fi connected', { detail: ssid, icon: 'wifi', key: 'wifi' });
      await refresh({ rescan: false, focusList: true });
      return;
    }
    if (result.needsPassword && !password) {
      joining = ssid;
      renderJoin();
      setStatus(`${ssid} needs a password.`);
      focus(node()?.querySelector('#wifi-password'));
      return;
    }
    setStatus(`${result.error || 'Could not connect'}.`);
    notify('Wi-Fi not connected', { detail: `${ssid} · ${result.error || 'Could not connect'}`, icon: 'wifi', key: 'wifi' });
    if (joining) focus(node()?.querySelector('#wifi-password'));
  }

  function submit() {
    const input = node()?.querySelector('#wifi-password');
    if (!joining || !input) return;
    if (input.value.length < 8) {
      setStatus('Wi-Fi passwords have at least 8 characters.');
      focus(input);
      return;
    }
    connect(joining, input.value);
  }

  const actionsTable = {
    'wifi-scan': () => refresh({ focusList: true }),
    'wifi-pick'(ssid) {
      const network = state?.networks.find((item) => item.ssid === ssid);
      if (!network) return;
      if (network.active) {
        setStatus(`Connected to ${ssid}.`);
        return;
      }
      if (network.secure && !network.known) {
        joining = ssid;
        layer = 'lower';
        renderJoin();
        setStatus(`Enter the password for ${ssid}.`);
        focus(node()?.querySelector('#wifi-password'));
        return;
      }
      connect(ssid, '');
    },
    'wifi-key'(key) {
      const root = node();
      const input = root?.querySelector('#wifi-password');
      if (!input) return;
      if (key === 'shift' || key === 'symbols') {
        layer = key === 'shift' ? (layer === 'upper' ? 'lower' : 'upper') : (layer === 'symbols' ? 'lower' : 'symbols');
        const value = input.value;
        const masked = input.dataset.masked;
        renderJoin();
        const fresh = node().querySelector('#wifi-password');
        fresh.value = value;
        fresh.dataset.masked = masked;
        focus(node().querySelector(`[data-action="wifi-key"][data-id="${key}"]`));
        return;
      }
      if (key === 'show') input.dataset.masked = input.dataset.masked === 'true' ? 'false' : 'true';
      else if (key === 'delete') input.value = [...input.value].slice(0, -1).join('');
      else if (input.value.length < 63) input.value += key === 'space' ? ' ' : key;
    },
    'wifi-connect': () => submit(),
    'wifi-cancel'() {
      joining = null;
      renderJoin();
      setStatus(statusText());
      focus(node()?.querySelector('[data-action="wifi-pick"]'));
    },
    async 'wifi-disconnect'() {
      setStatus('Disconnecting…');
      const result = await request('POST', { action: 'disconnect' }, 25000);
      if (!result.ok) notify('Wi-Fi', { detail: result.error || 'Could not disconnect', icon: 'wifi', key: 'wifi' });
      refresh({ rescan: false, focusList: true });
    },
    async 'wifi-radio'() {
      const on = state?.enabled === false;
      setStatus(on ? 'Turning Wi-Fi on…' : 'Turning Wi-Fi off…');
      await request('POST', { action: 'radio', on }, 20000);
      if (on) await new Promise((resolve) => setTimeout(resolve, 2500));
      refresh({ rescan: on });
    },
  };

  return {
    actions: actionsTable,
    submit,
    mounted() {
      joining = null;
      state = null;
      refresh();
    },
  };
}
