// Opens streaming services that cannot run inside Control OS.
// On a Control OS device, the local launch bridge (scripts/launch-bridge.py) starts the app full screen.
// Everywhere else, the service opens in a new browser window.

const bridgeTimeout = 700;
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);

// The bridge is used only when the page itself is served from this device and names the bridge port,
// for example http://127.0.0.1:8000/?bridge=8787, which scripts/control-os-session.sh opens.
export function bridgeEndpoint(location = globalThis.location, path = '/launch') {
  if (!location || !loopbackHosts.has(location.hostname)) return null;
  const port = new URLSearchParams(location.search).get('bridge');
  if (!/^\d{2,5}$/.test(port ?? '') || Number(port) > 65535) return null;
  return `http://127.0.0.1:${Number(port)}${path}`;
}

// True when Control OS runs as a device session (started by control-os or control-os-session.sh),
// which can be ended from Control Center › Power.
export function canExitSession() {
  return bridgeEndpoint() !== null;
}

// Asks the launch bridge to end the Control OS session. Resolves to true when it accepted.
export async function exitSession() {
  const endpoint = bridgeEndpoint(globalThis.location, '/exit');
  if (!endpoint) return false;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(bridgeTimeout),
    });
    return response.ok && (await response.json())?.ok === true;
  } catch {
    return false;
  }
}

// The launch bridge counts Home hotkey presses (POST /home from scripts/control-os-home.sh). Each
// successful launch reports the count, and checkHomeRequest() asks whether it moved since.
let homeCount = null;

function noteHome(result) {
  if (Number.isInteger(result?.home)) homeCount = result.home;
}

// Resolves to true when the Home hotkey was pressed since the last launch. Asks the bridge only after
// it has started an app or a web page, so nothing is requested in the browser preview.
export async function checkHomeRequest() {
  const endpoint = bridgeEndpoint(globalThis.location, '/home');
  if (!endpoint || homeCount === null) return false;
  try {
    const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(bridgeTimeout) });
    const result = response.ok ? await response.json() : null;
    if (!Number.isInteger(result?.home) || result.home === homeCount) return false;
    homeCount = result.home;
    return true;
  } catch {
    return false;
  }
}

async function launchNative(app, signal) {
  const endpoint = bridgeEndpoint();
  if (!endpoint) return false;
  const timeout = AbortSignal.timeout(bridgeTimeout);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: app.id }),
      signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) return false;
    const result = await response.json();
    noteHome(result);
    return result?.ok === true;
  } catch {
    return false;
  }
}

export function openServiceWindow(app) {
  const width = globalThis.screen?.availWidth || 1920;
  const height = globalThis.screen?.availHeight || 1080;
  // "noopener" would make window.open return null even when it succeeds, so detach the opener afterwards.
  const opened = window.open(app.launch.url, `control-os-${app.id}`, `popup,left=0,top=0,width=${width},height=${height}`);
  if (!opened || opened.closed) return null;
  try {
    opened.opener = null;
    opened.focus();
  } catch {
    // The new window may already be on another origin.
  }
  return opened;
}

// Resolves to 'native' when the bridge launched the app, 'window' when a browser window opened,
// or 'blocked' when the browser stopped the new window.
export async function launchService(app, { signal } = {}) {
  if (!app?.launch?.url) return 'blocked';
  if (await launchNative(app, signal)) return 'native';
  if (signal?.aborted) return 'aborted';
  return openServiceWindow(app) ? 'window' : 'blocked';
}

// Normalizes what someone typed into a web address. Returns null for anything that is not a plain
// http or https address (file:, javascript:, chrome:, data:, addresses with a user name, ...).
export function webAddress(text) {
  const value = String(text ?? '').trim();
  if (!value || value.length > 2048 || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(value) && !/^[^:/]+:\d+(\/|$)/.test(value) ? value : `https://${value}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

async function browseNative(url) {
  const endpoint = bridgeEndpoint(globalThis.location, '/browse');
  if (!endpoint) return false;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(bridgeTimeout),
    });
    if (!response.ok) return false;
    const result = await response.json();
    noteHome(result);
    return result?.ok === true;
  } catch {
    return false;
  }
}

// Opens a web page as the Browser app. Resolves to 'native' when the launch bridge started a full-screen
// browser window, 'window' when the preview opened a new tab, or 'invalid' when the address is not http or https.
export async function openWebPage(text) {
  const url = webAddress(text);
  if (!url) return 'invalid';
  if (await browseNative(url)) return 'native';
  // With noopener, window.open returns null even when the tab opens, so a blocked pop-up cannot be told apart.
  window.open(url, '_blank', 'noopener,noreferrer');
  return 'window';
}

// 0.7.1: saves Settings › Remote with the launch bridge (POST /cursor), which hands them to the
// remote cursor extension in the next page Control OS opens. Without a bridge there is nothing to save.
export async function saveCursorSettings(values) {
  const endpoint = bridgeEndpoint(globalThis.location, '/cursor');
  if (!endpoint) return false;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
      signal: AbortSignal.timeout(bridgeTimeout),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function hasBridge() {
  return bridgeEndpoint() !== null;
}

// Asks the launch bridge to open the system's terminal emulator full screen (POST /terminal).
// The request carries nothing the bridge would run: the terminal and the shell are fixed on the
// device. Resolves to 'native' when it opened, 'unavailable' when the bridge has no terminal or
// refuses it (--no-terminal), or 'preview' when there is no bridge, as in the browser preview.
export async function openTerminal({ signal } = {}) {
  const endpoint = bridgeEndpoint(globalThis.location, '/terminal');
  if (!endpoint) return 'preview';
  const timeout = AbortSignal.timeout(bridgeTimeout * 4);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const result = await response.json().catch(() => null);
    noteHome(result);
    return response.ok && result?.ok === true ? 'native' : 'unavailable';
  } catch {
    return signal?.aborted ? 'aborted' : 'unavailable';
  }
}
