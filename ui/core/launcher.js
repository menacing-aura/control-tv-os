// Opens streaming services that cannot run inside Control OS.
// On a Control OS device, the local launch bridge (scripts/launch-bridge.py) starts the app full screen.
// Everywhere else, the service opens in a new browser window.

const bridgeTimeout = 700;
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);

// The bridge is used only when the page itself is served from this device and names the bridge port,
// for example http://127.0.0.1:8000/?bridge=8787, which scripts/control-os-session.sh opens.
export function bridgeEndpoint(location = globalThis.location) {
  if (!location || !loopbackHosts.has(location.hostname)) return null;
  const port = new URLSearchParams(location.search).get('bridge');
  if (!/^\d{2,5}$/.test(port ?? '') || Number(port) > 65535) return null;
  return `http://127.0.0.1:${Number(port)}/launch`;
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
