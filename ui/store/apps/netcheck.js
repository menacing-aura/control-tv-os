import { actionButton, escapeHTML } from '../../components/markup.js';

// Network Check: latency and download speed against speed.cloudflare.com, a free test service that
// needs no account and allows requests from any page. Nothing is sent until Run check is pressed.
export const testServer = 'https://speed.cloudflare.com';
const pingCount = 6;
const downloadBytes = 10_000_000;
const downloadLimit = 15_000;
const historyLength = 3;

// What a download speed is good for, in Mbps.
export function quality(mbps) {
  if (!Number.isFinite(mbps)) return { label: 'Not measured', detail: '', level: 'none' };
  if (mbps >= 25) return { label: 'Great for 4K streaming', detail: 'Ultra HD, several streams at once', level: 'great' };
  if (mbps >= 8) return { label: 'Good for HD streaming', detail: 'Full HD video and live TV', level: 'good' };
  if (mbps >= 3) return { label: 'OK for standard video', detail: 'Standard definition, music, and browsing', level: 'ok' };
  return { label: 'Slow connection', detail: 'Video may buffer or drop to low quality', level: 'slow' };
}

const formatter = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function connectionLabel() {
  const connection = navigator.connection;
  if (!connection) return 'Not reported';
  const parts = [];
  if (connection.type && connection.type !== 'unknown') parts.push(connection.type);
  if (connection.effectiveType) parts.push(connection.effectiveType.toUpperCase());
  return parts.length ? parts.join(' · ') : 'Not reported';
}

function historyList(history) {
  if (!history.length) return '<li class="netcheck-empty">No checks yet.</li>';
  return history.map((item) => `<li><span>${escapeHTML(formatter.format(new Date(item.at)))}</span>
    <span>${Math.round(item.latency)} ms</span><span>${item.mbps.toFixed(1)} Mbps</span></li>`).join('');
}

export function render({ data }) {
  const history = Array.isArray(data.history) ? data.history : [];
  return `<section class="utility-panel store-panel netcheck-app" aria-label="Network Check">
    <div class="netcheck-main">
      <div class="netcheck-gauge" data-level="none" aria-hidden="true">
        <svg viewBox="0 0 120 120"><circle class="netcheck-track" cx="60" cy="60" r="50"/>
          <circle class="netcheck-arc" cx="60" cy="60" r="50" style="opacity:0" data-netcheck-arc/></svg>
        <div class="netcheck-reading"><strong data-netcheck-speed>—</strong><span>Mbps</span></div>
      </div>
      <div class="netcheck-copy">
        <p class="hero-label"><span></span> <b data-netcheck-phase>Ready</b></p>
        <h2 class="netcheck-title" data-netcheck-quality>Check your connection</h2>
        <p class="panel-note" data-netcheck-detail>Measures latency and download speed. Takes about ten seconds.</p>
        <dl class="store-facts netcheck-facts">
          <div><dt>Status</dt><dd data-netcheck-online>${navigator.onLine ? 'Online' : 'Offline'}</dd></div>
          <div><dt>Latency</dt><dd data-netcheck-latency>—</dd></div>
          <div><dt>Jitter</dt><dd data-netcheck-jitter>—</dd></div>
          <div><dt>Connection</dt><dd>${escapeHTML(connectionLabel())}</dd></div>
        </dl>
      </div>
    </div>
    <div class="action-row" data-focus-row>
      ${actionButton('netcheck-run', 'run', 'Run check', 'speed', true, 'data-initial-focus')}
      ${actionButton('netcheck-stop', 'stop', 'Stop', 'close', false, 'disabled')}
    </div>
    <div class="netcheck-history">
      <h3>Recent checks</h3>
      <ol data-netcheck-history>${historyList(history)}</ol>
    </div>
    <p class="panel-note netcheck-fineprint">Tests use speed.cloudflare.com and run only when you select Run check.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus, notify }) {
  const select = (name) => root.querySelector(`[data-netcheck-${name}]`);
  const run = root.querySelector('[data-action="netcheck-run"]');
  const stop = root.querySelector('[data-action="netcheck-stop"]');
  const gauge = root.querySelector('.netcheck-gauge');
  let controller;

  function setSpeed(mbps) {
    select('speed').textContent = Number.isFinite(mbps) ? (mbps >= 100 ? Math.round(mbps) : mbps.toFixed(1)) : '—';
    // The arc fills on a log scale up to about 500 Mbps.
    const fill = Number.isFinite(mbps) && mbps > 0 ? Math.min(100, (Math.log10(mbps + 1) / Math.log10(501)) * 100) : 0;
    const length = 2 * Math.PI * 50;
    select('arc').style.strokeDasharray = `${(fill / 100) * length} ${length}`;
    select('arc').style.opacity = fill > 0 ? '1' : '0';
  }

  function show({ phase, title, detail, level }) {
    if (phase !== undefined) select('phase').textContent = phase;
    if (title !== undefined) select('quality').textContent = title;
    if (detail !== undefined) select('detail').textContent = detail;
    if (level !== undefined) gauge.dataset.level = level;
  }

  function busy(active) {
    run.disabled = active;
    stop.disabled = !active;
    root.querySelector('.netcheck-app').setAttribute('aria-busy', String(active));
    focus(active ? stop : run);
  }

  async function ping(signal) {
    const times = [];
    for (let index = 0; index < pingCount; index += 1) {
      const started = performance.now();
      const response = await fetch(`${testServer}/__down?bytes=0&r=${Math.random()}`, { cache: 'no-store', signal });
      await response.arrayBuffer();
      if (!response.ok) throw new Error('test server refused');
      times.push(performance.now() - started);
      select('latency').textContent = `${Math.round(median(times))} ms`;
    }
    // The first request also sets up the connection, so it is left out.
    const settled = times.slice(1);
    const latency = median(settled);
    const jitter = settled.slice(1).reduce((sum, time, index) => sum + Math.abs(time - settled[index]), 0) / Math.max(1, settled.length - 1);
    return { latency, jitter };
  }

  async function download(signal) {
    const started = performance.now();
    const response = await fetch(`${testServer}/__down?bytes=${downloadBytes}&r=${Math.random()}`, { cache: 'no-store', signal });
    if (!response.ok || !response.body) throw new Error('test server refused');
    const reader = response.body.getReader();
    let received = 0;
    let lastPaint = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      const elapsed = performance.now() - started;
      if (elapsed - lastPaint > 120) {
        lastPaint = elapsed;
        setSpeed((received * 8) / (elapsed / 1000) / 1e6);
      }
      if (elapsed > downloadLimit) {
        await reader.cancel();
        break;
      }
    }
    const seconds = (performance.now() - started) / 1000;
    if (!received || !seconds) throw new Error('nothing downloaded');
    return (received * 8) / seconds / 1e6;
  }

  async function check() {
    if (controller) return;
    select('online').textContent = navigator.onLine ? 'Online' : 'Offline';
    if (!navigator.onLine) {
      show({ phase: 'Offline', title: 'No internet connection', detail: 'Connect to a network, then run the check again.', level: 'slow' });
      return;
    }
    controller = new AbortController();
    const { signal } = controller;
    busy(true);
    setSpeed(NaN);
    select('latency').textContent = '—';
    select('jitter').textContent = '—';
    try {
      show({ phase: 'Testing latency', title: 'Measuring…', detail: 'Timing a few small requests.', level: 'none' });
      const { latency, jitter } = await ping(signal);
      select('latency').textContent = `${Math.round(latency)} ms`;
      select('jitter').textContent = `${Math.round(jitter)} ms`;
      show({ phase: 'Testing download', detail: 'Downloading a 10 MB test file.' });
      const mbps = await download(signal);
      setSpeed(mbps);
      const verdict = quality(mbps);
      show({ phase: 'Done', title: verdict.label, detail: verdict.detail, level: verdict.level });
      const saved = load();
      const history = [{ at: Date.now(), latency, mbps }, ...(Array.isArray(saved.history) ? saved.history : [])].slice(0, historyLength);
      save({ ...saved, history });
      select('history').innerHTML = historyList(history);
      notify('Network check finished', { detail: `${mbps.toFixed(1)} Mbps · ${Math.round(latency)} ms`, icon: 'speed', key: 'netcheck' });
    } catch {
      if (signal.aborted) show({ phase: 'Stopped', title: 'Check stopped', detail: 'Select Run check to start again.', level: 'none' });
      else show({ phase: 'Unavailable', title: 'Couldn’t reach the test server', detail: 'Check the network connection, or try again in a moment.', level: 'slow' });
      setSpeed(NaN);
    } finally {
      controller = null;
      if (root.isConnected) busy(false);
    }
  }

  on(run, 'click', () => void check());
  on(stop, 'click', () => controller?.abort());
  on(window, 'online', () => { select('online').textContent = 'Online'; });
  on(window, 'offline', () => { select('online').textContent = 'Offline'; });

  return {
    unmount: () => controller?.abort(),
    pause: () => controller?.abort(),
  };
}
