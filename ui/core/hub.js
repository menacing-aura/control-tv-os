// 0.8: the system panels (Android apps, Phone remote, Voice, Bluetooth, Casting, ...). Each feature is a
// small definition (ui/components/hub-*.js) with render(ctx), an optional load(ctx), and actions; this
// module opens it as a panel, talks to the launch bridge's /sys/<name> services, and redraws it in place
// without losing the remote's focus. Off a Control Room TV OS device (the browser preview) features that need
// the device say so instead of pretending.
import { bridgeEndpoint } from './launcher.js';
import { actionButton, button, escapeHTML, panel } from '../components/markup.js';

export function onDevice(location = globalThis.location) {
  return bridgeEndpoint(location, '/health') !== null;
}

export function sysUrl(path, location = globalThis.location) {
  return bridgeEndpoint(location, `/sys/${path}`);
}

// GET /sys/<name>?query or POST /sys/<name> {body}. Never throws: failures come back as { ok: false }.
export async function sys(name, body = null, { timeout = 10000, query = '' } = {}) {
  const endpoint = sysUrl(`${name}${query ? `?${query}` : ''}`);
  if (!endpoint) return { ok: false, offline: true, error: 'Available on a Control Room TV OS device' };
  const options = { method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(timeout) };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  try {
    const response = await fetch(endpoint, options);
    const result = await response.json();
    return result && typeof result === 'object' ? result : { ok: false };
  } catch {
    return { ok: false, error: 'The system service did not answer' };
  }
}

export const fileUrl = (path) => sysUrl(`file?path=${encodeURIComponent(path)}`);

// Markup helpers every feature uses. A hub button sends "feature:op:arg" to the hub action.
export const hubButton = (feature, op, arg, title, glyph, primary = false, attributes = '') =>
  actionButton('hub', `${feature}:${op}:${arg ?? ''}`, title, glyph, primary, attributes);
export const hubCard = (feature, op, arg, title, meta, glyph, pressed = null) => button('hub', `${feature}:${op}:${arg ?? ''}`,
  `<span class="hub-card-glyph" aria-hidden="true">${glyph ? `<span class="hub-dot hub-${escapeHTML(glyph)}"></span>` : ''}</span>
  <span><strong class="card-title">${escapeHTML(title)}</strong><span class="card-meta">${escapeHTML(meta ?? '')}</span></span>`,
  'setting-card hub-card', pressed === null ? '' : `aria-pressed="${pressed}"`);
export const row = (...items) => `<div class="action-row hub-row" data-focus-row>${items.join('')}</div>`;
export const note = (text, kind = '') => `<p class="panel-copy hub-note ${kind}" role="status">${escapeHTML(text)}</p>`;
export const field = (name, label, value = '', attributes = '') => `<div class="search-field hub-field" data-focus-row>
  <div class="search-input-wrap"><input type="${/type="password"/.test(attributes) ? 'password' : 'text'}" data-hub-field="${name}" aria-label="${escapeHTML(label)}" placeholder="${escapeHTML(label)}"
  value="${escapeHTML(value)}" autocomplete="off" spellcheck="false" data-focus ${attributes.replace(/type="password"/, '')}></div></div>`;
export const stat = (label, value) => `<div class="hub-stat"><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`;
export const unavailable = (text) => `<div class="hub-unavailable" role="status"><strong>Not available here</strong><p>${escapeHTML(text)}</p></div>`;

export function createHub({ features, notify, focus, currentNode, host }) {
  const registry = new Map(features.map((feature) => [feature.id, feature]));
  const states = new Map();

  function context(id) {
    const feature = registry.get(id);
    if (!states.has(id)) states.set(id, { ...(feature.initial?.() ?? {}) });
    const ctx = {
      id,
      feature,
      get data() { return states.get(id); },
      set(patch) { Object.assign(states.get(id), patch); },
      refresh: () => refresh(id),
      sys,
      notify,
      host,
      onDevice: onDevice(),
      field: (name) => currentNode()?.querySelector(`[data-hub-field="${name}"]`)?.value ?? '',
      root: () => currentNode()?.querySelector(`[data-hub="${id}"]`),
      focus,
    };
    return ctx;
  }

  function body(id) {
    const feature = registry.get(id);
    try {
      return feature.render(context(id));
    } catch (error) {
      console.error(error);
      return `<p class="panel-copy">${escapeHTML(feature.title)} could not be shown.</p>`;
    }
  }

  function render(id) {
    const feature = registry.get(id);
    if (!feature) return panel('Control Room TV OS', '<p class="panel-copy">This feature is not available.</p>');
    return panel(feature.title, `<div class="hub-body" data-hub="${id}">${body(id)}</div>`,
      { glyph: feature.glyph ?? 'system', kind: 'hub-panel', width: feature.width ?? 'wide-panel' });
  }

  function refresh(id) {
    const root = currentNode()?.querySelector(`[data-hub="${id}"]`);
    if (!root) return;
    const active = document.activeElement;
    const key = root.contains(active) ? (active.dataset.id ?? active.dataset.hubField) : null;
    const typed = [...root.querySelectorAll('[data-hub-field]')].map((input) => [input.dataset.hubField, input.value]);
    root.innerHTML = body(id);
    for (const [name, value] of typed) {
      const input = root.querySelector(`[data-hub-field="${name}"]`);
      if (input && !input.value) input.value = value;
    }
    if (key) {
      const next = root.querySelector(`[data-id="${CSS.escape(key)}"], [data-hub-field="${CSS.escape(key)}"]`);
      if (next) focus(next);
      else focus(root.querySelector('[data-focus]'));
    }
  }

  async function mounted(id) {
    const feature = registry.get(id);
    if (!feature?.load) return;
    const ctx = context(id);
    try {
      await feature.load(ctx);
    } finally {
      refresh(id);
      const root = ctx.root();
      if (root && !root.contains(document.activeElement)) focus(root.querySelector('[data-initial-focus], [data-focus]'));
    }
  }

  async function run(value, trigger) {
    const [id, op, ...rest] = String(value).split(':');
    const feature = registry.get(id);
    const handler = feature?.actions?.[op];
    if (!handler) return;
    const ctx = context(id);
    await handler(rest.join(':'), ctx, trigger);
    refresh(id);
  }

  return {
    has: (id) => registry.has(id),
    features: () => [...registry.values()],
    render,
    mounted,
    refresh,
    context,
    run,
    actions: { hub: (value, trigger) => { void run(value, trigger); } },
  };
}
