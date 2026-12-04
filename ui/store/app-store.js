import { builtInApps } from '../core/app-registry.js';
import { appModules } from './apps/index.js';
import { getStoreApp } from './catalog.js';
import { installControls, statusLabel, storeSearchResults, storeView, uninstallPanel } from './store-views.js';
import { pageHeading } from '../scripts/views.js';

const tick = 120;
// 0.8.0: the app version this TV last opened, so the store can list apps that changed with an update.
const versionsKey = 'control-os.store-versions.v1';
function readVersions() {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(versionsKey) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function writeVersions(values) {
  try {
    globalThis.localStorage?.setItem(versionsKey, JSON.stringify(values));
  } catch {
    // Private mode: versions are not remembered.
  }
}

// openApp, goHome, and exit let an app move around Control OS (Terminal's open, home, and exit).
export function createAppStore({ store, notify, appData, focus, openApp = () => {}, goHome = () => {}, exit = () => {} }) {
  const downloads = new Map();
  let view;
  let active;

  function state() {
    const { activity, profile } = store.get();
    return {
      installed: activity.installedApps,
      pinned: activity.pinned,
      guest: profile === 'guest',
      downloads: new Map([...downloads].map(([id, { progress }]) => [id, progress])),
      versions: readVersions(),
    };
  }

  function renderStore(route) {
    return storeView(route, state());
  }

  function mountStore(root) {
    view = root;
  }

  function sync(id) {
    if (!view?.isConnected) return;
    const current = state();
    const app = getStoreApp(id);
    if (!app) return;
    const label = statusLabel(app, current);

    for (const badge of view.querySelectorAll(`[data-store-status="${id}"]`)) {
      badge.textContent = label;
      badge.dataset.state = label === 'Get' ? 'get' : 'owned';
      badge.closest('.store-card')?.setAttribute('aria-label', `${app.name} · ${label}`);
    }
    for (const fact of view.querySelectorAll(`[data-store-fact="${id}"]`)) {
      fact.textContent = label === 'Get' ? 'Not installed' : label;
    }

    const download = downloads.get(id);
    for (const container of view.querySelectorAll(`[data-store-actions="${id}"]`)) {
      const downloading = Boolean(download);
      const showsProgress = Boolean(container.querySelector('.store-progress'));
      if (downloading && showsProgress) {
        const bar = container.querySelector('.store-progress');
        bar.setAttribute('aria-valuenow', String(download.progress));
        bar.querySelector('[data-store-percent]').textContent = `${download.progress}%`;
        bar.querySelector('[data-store-fill]').style.width = `${download.progress}%`;
        continue;
      }
      const hadFocus = container.contains(document.activeElement);
      const template = document.createElement('template');
      template.innerHTML = installControls(app, current, { details: container.dataset.storeDetails === 'true' }).trim();
      const next = template.content.firstElementChild;
      container.replaceWith(next);
      if (hadFocus) focus(next.querySelector('[data-focus]'));
    }
  }

  function finish(id) {
    const download = downloads.get(id);
    clearInterval(download.timer);
    downloads.delete(id);
    const app = getStoreApp(id);
    store.installApp(id);
    writeVersions({ ...readVersions(), [id]: app.version });
    sync(id);
    notify(`${app.name} installed`, { detail: 'Added to Apps', icon: 'download', key: `install-${id}` });
  }

  function install(id) {
    const app = getStoreApp(id);
    if (!app || downloads.has(id) || store.get().activity.installedApps.includes(id)) return;
    // Larger apps take a little longer, between about 1.5 and 3 seconds.
    const step = Math.max(4, Math.round(9 - Number.parseFloat(app.size) * 1.6));
    const download = { progress: 0 };
    download.timer = setInterval(() => {
      download.progress = Math.min(100, download.progress + step);
      if (download.progress >= 100) finish(id);
      else sync(id);
    }, tick);
    downloads.set(id, download);
    sync(id);
  }

  function cancel(id) {
    const download = downloads.get(id);
    if (!download) return;
    clearInterval(download.timer);
    downloads.delete(id);
    sync(id);
    notify('Download canceled', { detail: getStoreApp(id)?.name, icon: 'close', key: `install-${id}` });
  }

  function uninstall(id) {
    const app = getStoreApp(id);
    if (!app || builtInApps.some((item) => item.id === id)) return false;
    if (!store.get().activity.installedApps.includes(id)) return false;
    if (active?.app.id === id) unmountApp();
    store.uninstallApp(id);
    appData.remove(id);
    const versions = readVersions();
    delete versions[id];
    writeVersions(versions);
    notify(`${app.name} uninstalled`, { detail: 'Removed from this profile', icon: 'trash', key: `install-${id}` });
    return true;
  }

  function reset() {
    for (const { timer } of downloads.values()) clearInterval(timer);
    downloads.clear();
  }

  function updateSearch(input) {
    const results = view?.querySelector('#store-results');
    if (results) results.innerHTML = storeSearchResults(input.value, state());
  }

  function renderApp(app) {
    const module = appModules[app.module];
    return `<div class="store-app store-app-${app.module}">
      ${pageHeading({ title: app.name, description: app.description, icon: app.icon })}
      ${module.render({ app, data: appData.get(app.id, {}) ?? {} })}
    </div>`;
  }

  function mountApp(root, app) {
    unmountApp();
    if (readVersions()[app.id] !== app.version) writeVersions({ ...readVersions(), [app.id]: app.version });
    const module = appModules[app.module];
    const events = new AbortController();
    const context = {
      app,
      root: root.querySelector('.store-app'),
      store,
      notify,
      focus,
      signal: events.signal,
      openApp,
      goHome,
      exit,
      on: (target, type, listener, options = {}) => target.addEventListener(type, listener, { ...options, signal: events.signal }),
      load: (fallback = {}) => appData.get(app.id, fallback) ?? fallback,
      save: (value) => {
        if (store.get().activity.installedApps.includes(app.id) || (store.get().profile === 'kids' && store.mainInstalled().includes(app.id))) appData.set(app.id, value);
      },
    };
    active = { app, events, root: context.root, instance: module.mount(context) ?? {} };
  }

  function unmountApp() {
    if (!active) return;
    active.events.abort();
    active.instance.unmount?.();
    active = null;
  }

  return {
    renderStore,
    mountStore,
    renderApp,
    mountApp,
    unmount() {
      unmountApp();
      view = null;
    },
    back: () => Boolean(active?.instance.back?.()),
    // Remote media keys for the open store app: its own remote(action) first, then any control that
    // lists the action in data-remote, such as data-remote="playPause play".
    remote(action) {
      if (!active) return false;
      if (active.instance.remote?.(action)) return true;
      const control = [...active.root.querySelectorAll('[data-remote]')]
        .find((element) => element.dataset.remote.split(/\s+/).includes(action) && !element.disabled && element.isConnected);
      if (!control) return false;
      control.click();
      return true;
    },
    pause: () => active?.instance.pause?.(),
    install,
    cancel,
    uninstall,
    reset,
    updateSearch,
    renderUninstall: uninstallPanel,
  };
}
