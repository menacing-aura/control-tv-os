// Conake Control (Control OS) — © 2026 Conake Studios. All rights reserved.
import { createMedia } from '../apps/media.js';
import { appendKey, openBookmark, renderUtility, submitAddress, updatePractice } from '../apps/utility.js';
import { renderSystemPanel, syncSystemPanel } from '../components/system-panels.js';
import { allApps, getApp, useAppFilter, useInstalledApps } from '../core/app-registry.js';
import { accents, activeBackground, createPrefs, inWindow, kidsBlocked, maxFolders, shiftTime } from '../core/prefs.js';
import { whatsNew } from '../components/v07-panels.js';
import { bridgeEndpoint, checkHomeRequest, exitSession, openWebPage, saveCursorSettings } from '../core/launcher.js';
import { currentKeymap, loadKeymap } from '../core/keymap.js';
import { createMotion } from '../core/motion.js';
import { createNotifications } from '../core/notifications.js';
import { createOverlays } from '../core/overlays.js';
import { createParental } from '../core/parental.js';
import { createScreensaver } from '../core/screensaver.js';
import { createSettingsStore } from '../core/settings.js';
import { createAppData } from '../store/app-data.js';
import { createAppStore } from '../store/app-store.js';
import { createDigitSequence, eggsEnabled, nineTenToast, showTwentyOne } from '../core/easter-eggs.js';
import { getStoreApp } from '../store/catalog.js';
import { inputs, kidsSettings, sections } from './catalog.js';
import { createRemote } from './remote.js';
import { pinButton, renderContentPanel, renderHeader, renderPage, renderSettingsMenu, robotCore, searchResults, syncHomeControls, tileFor } from './views.js';

const shell = document.querySelector('#shell');
const topBar = document.querySelector('#top-bar');
const view = document.querySelector('#view');
const overlay = document.querySelector('#overlay');
const sleepStatus = document.querySelector('#sleep-status');
const clockFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

const store = createSettingsStore();
const parental = createParental();
const prefs = createPrefs();
const isKids = () => store.get().profile === 'kids';
// Kids sees the Main profile's installed store apps, narrowed to the ones a parent ticked.
useInstalledApps(() => (isKids() ? store.mainInstalled() : store.get().activity.installedApps));
useAppFilter((app) => !isKids() || (!kidsBlocked.includes(app.id)
  && (app.id === 'app-settings' || prefs.shared().kidsApps.includes(app.id))));
const appData = createAppData({ getProfile: () => store.get().profile });
const {
  notify, showVolume, showBrightness, clear: clearNotifications, history: notificationLog, clearHistory,
} = createNotifications({
  container: document.querySelector('#notifications'),
  volumeIndicator: document.querySelector('#volume-indicator'),
  onLog: () => syncBell(),
});
let unreadNotifications = 0;
let nowPlaying = null;
let bedtimeActive = false;
let folderPending = null;
const currentPrefs = () => prefs.get(store.get().profile);
const updatePrefs = (patch) => prefs.update(store.get().profile, patch);

const history = [];
let route = { type: 'section', id: store.get().activity.lastSection };
let sleepTimeout;
let lastSleepLabel = '';
let sleepWarned = 0;
let pinState = null;
const libraryEntries = { media: 'movies', music: 'music', photos: 'photos' };
const sectionForEntry = { media: 'media', music: 'media', photos: 'media', games: 'gaming', settings: 'settings' };
const systemToggles = {
  wifiEnabled: ['Wi-Fi', 'wifi'],
  bluetoothEnabled: ['Bluetooth', 'bluetooth'],
  muted: ['Mute', 'audio'],
  largeText: ['Larger text', 'accessibility'],
  reducedMotion: ['Reduced motion', 'accessibility'],
  highContrast: ['High contrast', 'accessibility'],
  easterEggs: ['Easter eggs', 'robot'],
  cursorEnabled: ['Remote cursor', 'cursor'],
  cursorKeyboard: ['On-screen keyboard', 'keyboard'],
};
const settingChoices = {
  theme: { control: 'Control', midnight: 'Classic', dusk: 'Classic Dusk' },
  displayMode: { standard: 'Standard', cinema: 'Cinema' },
  animations: { full: 'Full', reduced: 'Reduced', off: 'Off' },
  screensaver: { off: 'Off', 2: 'After 2 minutes', 5: 'After 5 minutes', 10: 'After 10 minutes' },
  cursorSpeed: { slow: 'Slow', normal: 'Normal', fast: 'Fast' },
  cursorHold: { 400: '0.4 s', 600: '0.6 s', 800: '0.8 s', 1000: '1 s' },
};
const choiceTitles = { theme: 'Theme changed', displayMode: 'Display mode changed', animations: 'Animations', screensaver: 'Screensaver',
  cursorSpeed: 'Cursor speed', cursorHold: 'Hold OK to scroll' };
const choiceIcons = { theme: 'display', displayMode: 'display', animations: 'accessibility', screensaver: 'robot',
  cursorSpeed: 'cursor', cursorHold: 'scroll-mode' };

topBar.innerHTML = renderHeader();
const clock = document.querySelector('#clock');
const navButtons = [...topBar.querySelectorAll('[data-action="section"]')];
const motion = createMotion({ topBar });
motion.apply(store.get().settings);

const remote = createRemote({
  getScope: () => overlays.current()?.node ?? shell,
  onBack: goBack,
  onAction: handleAction,
});
const media = createMedia({ store, notify, focus: remote.focus, onBack: goBack });
const appStore = createAppStore({
  store, notify, appData, focus: remote.focus,
  openApp: (id) => launchApp(id), goHome: () => goHome(), exit: () => goBack(),
});
const overlays = createOverlays({
  host: overlay,
  background: shell,
  render: (entry) => {
    if (entry.type === 'search') return renderContentPanel(entry, media);
    if (entry.type === 'details') {
      return renderContentPanel({ ...entry, pinned: store.get().activity.pinned.includes(entry.id) }, media);
    }
    if (entry.type === 'settings-menu') return renderSettingsMenu(viewState());
    if (entry.type === 'store-uninstall') return appStore.renderUninstall(entry.id);
    return renderSystemPanel(entry, viewState());
  },
  remember: rememberFocus,
  find: rememberedElement,
  focus: remote.focus,
  focusFirst: remote.focusFirst,
  mounted: (entry) => {
    if (entry.type === 'search') updateSearch(entry.node.querySelector('#search-query'));
  },
});

let tileState = null;

function viewState() {
  const snapshot = store.get();
  return {
    ...snapshot,
    selectedInput: snapshot.settings.selectedInput,
    sleepLabel: getSleepLabel(),
    online: navigator.onLine,
    parental: parental.config(),
    pinTarget: pinState?.target ?? '',
    tile: tileState,
    prefs: currentPrefs(),
    notifications: notificationLog(),
    nowPlaying: route.type === 'section' && route.id === 'home' ? nowPlaying : null,
    kidsApps: prefs.shared().kidsApps,
    allApps: isKids() ? [] : allApps(),
    bedtimeActive,
  };
}

function currentSection() {
  if (route.type === 'section') return route.id;
  if (route.type === 'player') return 'media';
  return sectionForEntry[getApp(route.id)?.entry] ?? 'apps';
}

function rememberFocus(element = document.activeElement) {
  if (!(element instanceof HTMLElement) || !element.matches('[data-focus]')) return null;
  return {
    element,
    action: element.dataset.action,
    id: element.dataset.id,
    elementId: element.id,
    region: element.closest('[aria-labelledby]')?.getAttribute('aria-labelledby'),
  };
}

function rememberedElement(scope, target) {
  if (!target) return null;
  if (scope.contains(target.element)) return target.element;
  if (target.elementId) {
    const element = document.getElementById(target.elementId);
    if (scope.contains(element)) return element;
  }
  const matches = [...scope.querySelectorAll('[data-focus][data-action]')].filter(({ dataset }) =>
    dataset.action === target.action && dataset.id === target.id);
  return matches.find((element) => element.closest('[aria-labelledby]')?.getAttribute('aria-labelledby') === target.region)
    ?? matches[0];
}

function focusCurrentView({ nav = false, anchor } = {}) {
  if (remote.focus(rememberedElement(shell, anchor))) return;
  const navButton = navButtons.find(({ dataset }) => dataset.id === currentSection());
  if (nav || !remote.focus(view.querySelector('[data-initial-focus]')) && !remote.focusFirst(view)) {
    remote.focus(navButton);
  }
}

function renderRoute() {
  appStore.unmount();
  if (route.type === 'app' && !getApp(route.id)) route = { type: 'section', id: 'apps' };
  const state = viewState();
  if (route.type === 'player') {
    view.innerHTML = media.renderPlayer(route.id);
    media.mountPlayer(view, route.id);
  } else if (route.type === 'section' && route.id !== 'media') {
    view.innerHTML = renderPage(route.id, state, media);
  } else if (route.type === 'section') {
    view.innerHTML = media.renderLibrary(route.category ?? 'movies');
  } else {
    const app = getApp(route.id);
    if (app.entry === 'settings') view.innerHTML = renderPage('settings', state, media);
    else if (app.entry === 'store') {
      view.innerHTML = appStore.renderStore(route);
      appStore.mountStore(view, route);
    } else if (app.store) {
      view.innerHTML = appStore.renderApp(app);
      appStore.mountApp(view, app);
    }
    else if (libraryEntries[app.entry]) view.innerHTML = media.renderLibrary(route.category ?? libraryEntries[app.entry]);
    else view.innerHTML = renderUtility(app, route);
  }

  for (const button of navButtons) {
    if (button.dataset.id === currentSection()) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  const storeApp = route.type === 'app' && getApp(route.id)?.store;
  motion.setRoute(route.type === 'player' ? 'player' : storeApp ? 'store-app' : 'section');
  motion.placeGlider();
}

// Which way a page slides in: sections follow their order in the top bar.
function direction(from, to) {
  const order = (target) => sections.findIndex(({ id }) => target.type === 'section' && id === target.id);
  const a = order(from);
  const b = order(to);
  if (a >= 0 && b >= 0 && a !== b) return b > a ? 'right' : 'left';
  return 'forward';
}

function navigate(next, { trigger, nav = false } = {}) {
  if (route.type === next.type && route.id === next.id && route.category === next.category && !overlays.current()) {
    if (nav) focusCurrentView({ nav: true });
    return;
  }

  // Parental controls: a locked app, the App Store, or Terminal asks for the PIN first.
  if (next.type === 'app' && parental.blocks(next.id)) {
    const app = getApp(next.id) ?? getStoreApp(next.id);
    requestPin('unlock', { next, options: { trigger, nav }, target: app?.name ?? 'Locked app' }, trigger);
    return false;
  }

  const anchor = rememberFocus(trigger);
  if (route.id === 'app-browser') {
    route.address = view.querySelector('#browser-address')?.value;
    route.keyboardOpen = Boolean(view.querySelector('#browser-keyboard:not([hidden])'));
  }
  if (route.id === 'app-store' && view.querySelector('#store-query')) {
    route.query = view.querySelector('#store-query').value;
    route.keyboardOpen = Boolean(view.querySelector('#store-keyboard:not([hidden])'));
  }
  captureNowPlaying();
  const previous = { route, anchor, scroll: scrollY, frames: overlays.take() };
  if (history.length === 24) history.shift();
  history.push(previous);
  if (route.type === 'player') media.unmountPlayer();
  const slide = direction(route, next);
  route = next;
  if (route.type === 'section') store.updateActivity({ lastSection: route.id });
  renderRoute();
  motion.enter(view, slide);
  window.scrollTo(0, 0);
  focusCurrentView({ nav });
}

function selectSection(id, trigger) {
  if (sections.some((section) => section.id === id)) {
    navigate({ type: 'section', id }, { trigger, nav: true });
  }
}

function goBack() {
  if (overlays.current()) {
    const { opener } = overlays.close();
    if (!overlays.current() && document.activeElement === document.body) focusCurrentView({ anchor: opener });
    return;
  }
  if (route.type === 'player' && media.exitFullscreen?.()) return;
  if (route.type === 'app' && appStore.back()) return;
  captureNowPlaying();
  if (route.type === 'player') media.unmountPlayer();

  let previous = history.pop();
  // Skip screens for apps that were uninstalled since they were visited.
  while (previous?.route.type === 'app' && !getApp(previous.route.id)) previous = history.pop();
  route = previous?.route ?? { type: 'section', id: 'home' };
  store.updateActivity({ lastSection: currentSection() });
  renderRoute();
  motion.enter(view, 'back');
  window.scrollTo(0, previous?.scroll ?? 0);
  if (previous?.frames.length) {
    overlays.restore(previous.frames, previous.anchor);
    syncPanels();
  } else focusCurrentView({ anchor: previous?.anchor, nav: !previous });
}

function launchApp(id, trigger) {
  const app = getApp(id);
  if (!app) return;
  if (navigate({ type: 'app', id, category: libraryEntries[app.entry] }, { trigger }) === false) return;
  store.recordApp(id);
  countUse(id);
  notify(`${app.name} opened`, { icon: app.icon, key: 'app' });
}

function isLibraryRoute() {
  if (route.type === 'section') return route.id === 'media';
  return route.type === 'app' && Object.hasOwn(libraryEntries, getApp(route.id)?.entry);
}

function openMedia(id, trigger) {
  if (!media.getItem(id)) return;
  if (!isLibraryRoute() && route.type !== 'player') store.recordApp('app-media');
  navigate({ type: 'player', id }, { trigger });
  if (trigger?.closest('.hero, [aria-labelledby="continue-title"]')) media.play();
}

function changeCategory(category, trigger, { refresh = false } = {}) {
  const alreadyInLibrary = isLibraryRoute();
  if (!alreadyInLibrary) store.recordApp('app-media');
  const next = alreadyInLibrary
    ? { ...route, category }
    : { type: 'app', id: 'app-media', category };
  if (refresh && route.type === next.type && route.id === next.id && route.category === next.category) renderRoute();
  else navigate(next, { trigger });
  remote.focus(view.querySelector(`[data-action="media-category"][data-id="${CSS.escape(category)}"]`));
}

function syncPanels() {
  const state = viewState();
  for (const frame of overlays.all()) syncSystemPanel(frame.node, frame, state);
}

function syncIndicators() {
  const { settings, profile } = store.get();
  const status = {
    connection: [`Wi-Fi simulation ${settings.wifiEnabled ? 'on' : 'off'}. Browser ${navigator.onLine ? 'online' : 'offline'}.`, !settings.wifiEnabled || !navigator.onLine],
    'bluetooth-status': [`Bluetooth simulation ${settings.bluetoothEnabled ? 'on' : 'off'}`, !settings.bluetoothEnabled],
    'audio-status': [settings.muted ? 'Audio muted' : `Audio ${settings.volume}%`, settings.muted],
  };
  for (const [id, [label, muted]] of Object.entries(status)) {
    const element = document.getElementById(id);
    element.title = label;
    element.setAttribute('aria-label', label);
    element.classList.toggle('status-off', muted);
  }
  const name = profile === 'guest' ? 'Guest Mode' : 'Main Profile';
  const profileName = document.querySelector('#profile-name');
  profileName.textContent = name;
  profileName.parentElement.setAttribute('aria-label', `Profiles · ${name}`);
  profileName.parentElement.classList.toggle('guest-active', profile === 'guest');
  if (profile === 'kids') profileName.textContent = 'Kids';
  applyPrefs();
  const root = document.documentElement;
  root.dataset.theme = settings.theme;
  root.dataset.display = settings.displayMode;
  root.toggleAttribute('data-large-text', settings.largeText);
  motion.apply(settings);
  root.toggleAttribute('data-high-contrast', settings.highContrast);
}

function getSleepLabel() {
  const minutes = Math.max(0, Math.ceil((store.get().settings.sleepUntil - Date.now()) / 60_000));
  return minutes ? `Standby in ${minutes} min` : '';
}

function refreshClock() {
  const now = new Date();
  const time = clockFormat.format(now);
  if (clock.textContent !== time) {
    motion.setClock(clock, time);
    clock.dateTime = now.toTimeString().slice(0, 5);
  }
  // A one-minute warning before the sleep timer puts the TV in standby.
  const deadline = store.get().settings.sleepUntil;
  const left = deadline - Date.now();
  if (deadline && left > 0 && left <= 60_000 && sleepWarned !== deadline) {
    sleepWarned = deadline;
    notify('Standby in 1 minute', {
      detail: 'Sleep timer. Open Control Center › Sleep timer to add time or turn it off.',
      icon: 'clock', key: 'sleep-warning', timeout: 12_000,
    });
  }
  checkBedtime(now);
  const label = getSleepLabel();
  if (label === lastSleepLabel) return;
  lastSleepLabel = label;
  sleepStatus.hidden = !label;
  sleepStatus.textContent = label;
  syncHomeControls(view, viewState());
  syncPanels();
}

function scheduleSleep() {
  clearTimeout(sleepTimeout);
  const deadline = store.get().settings.sleepUntil;
  if (!deadline) return;
  sleepTimeout = setTimeout(() => {
    if (deadline <= Date.now()) enterStandby('sleep');
    else scheduleSleep();
  }, Math.min(2 ** 31 - 1, Math.max(0, deadline - Date.now())));
}

function setSleep(id) {
  const minutes = Number(id);
  if (id !== 'off' && ![15, 30, 60, 90].includes(minutes)) return;
  store.updateSettings({ sleepUntil: minutes ? Date.now() + minutes * 60_000 : 0 });
  notify(minutes ? 'Sleep timer enabled' : 'Sleep timer turned off', {
    detail: minutes ? `${minutes} minutes` : '', icon: 'clock', key: 'sleep',
  });
  goBack();
}

function enterStandby(id) {
  store.updateSettings({ sleepUntil: 0 });
  screensaver.hide();
  // Standby ends a parental unlock; a locked app that was open goes back to Home underneath.
  if (parental.enabled()) {
    parental.relock();
    history.length = 0;
    if (route.type === 'app' && parental.covers(route.id)) {
      route = { type: 'section', id: 'home' };
      store.updateActivity({ lastSection: 'home' });
      renderRoute();
    }
  }
  media.pause();
  appStore.pause();
  clearNotifications();
  if (overlays.current()?.type === 'power') overlays.replace('standby', id);
  else if (overlays.current()?.type !== 'standby') overlays.open('standby', id);
}

function restartPreview() {
  parental.relock();
  if (route.type === 'player') media.unmountPlayer();
  appStore.reset();
  media.clearImports();
  clearNotifications();
  history.length = 0;
  overlays.take();
  if (store.get().profile === 'guest') {
    store.clearActivity();
    appData.clearGuest();
  }
  store.updateActivity({ lastSection: 'home' });
  route = { type: 'section', id: 'home' };
  renderRoute();
  motion.enter(view, 'fade');
  window.scrollTo(0, 0);
  focusCurrentView({ nav: true });
  notify('Control OS restarted', { detail: 'Preview session', icon: 'power', key: 'power' });
}

// Ends the device session through the launch bridge. The browser's quit shortcut also works.
async function leaveSession() {
  if (await exitSession()) {
    notify('Exiting Control OS', { icon: 'power', key: 'power' });
    return;
  }
  notify('Could not exit Control OS', { detail: 'Press Ctrl+Shift+Q to close it', icon: 'power', key: 'power' });
}

// Volume is a Control OS level: the launch bridge has no system mixer call yet, so the robot HUD
// shows it and the built-in players follow it.
function adjustVolume(delta) {
  const { volume } = store.get().settings;
  const next = store.updateSettings({ volume: volume + delta }).settings;
  if (next.volume === volume) showVolume(next.volume, next.muted);
}

// Brightness dims the Control OS picture (an overlay); it does not touch the TV backlight.
function adjustBrightness(delta) {
  const level = currentPrefs().brightness;
  const next = updatePrefs({ brightness: level + delta }).brightness;
  showBrightness(next);
}

function toggleSetting(id) {
  const item = systemToggles[id];
  if (!item) return;
  const enabled = !store.get().settings[id];
  store.updateSettings({ [id]: enabled });
  if (id !== 'muted') notify(`${item[0]} ${enabled ? 'enabled' : 'disabled'}`, {
    detail: ['wifiEnabled', 'bluetoothEnabled'].includes(id) ? 'Simulated setting' : '',
    icon: item[1], key: id,
  });
}

// 0.7.1 Settings › Remote, in the shape the launch bridge saves for the cursor extension.
function cursorSettings(settings) {
  const motionLevel = settings.reducedMotion && settings.animations === 'full' ? 'reduced' : settings.animations;
  return { enabled: settings.cursorEnabled, speed: settings.cursorSpeed, hold: Number(settings.cursorHold), motion: motionLevel,
    keyboard: settings.cursorKeyboard };
}

// Opens the cursor test page: full screen with the cursor extension on a device, a new tab in the preview.
async function tryCursor() {
  const values = cursorSettings(store.get().settings);
  await saveCursorSettings(values);
  const query = new URLSearchParams({ speed: values.speed, hold: String(values.hold), motion: values.motion, keyboard: values.keyboard ? 'on' : 'off' });
  const result = await openWebPage(new URL(`cursor-test.html?${query}`, location.href).href);
  notify('Remote cursor test', { detail: result === 'native' ? 'Opened full screen' : 'Opened in a new tab', icon: 'cursor', key: 'cursor-try' });
}

function chooseSetting(id) {
  const [key, value] = id.split(':');
  const label = Object.hasOwn(settingChoices, key) && settingChoices[key][value];
  if (!label || store.get().settings[key] === value) return;
  store.updateSettings({ [key]: value });
  notify(choiceTitles[key], { detail: label, icon: choiceIcons[key], key: key === 'animations' ? 'animations' : 'display' });
}

function openStorePage(page, trigger) {
  navigate({ type: 'app', id: 'app-store', category: page }, { trigger });
}

function confirmUninstall(id) {
  const removed = appStore.uninstall(id);
  goBack();
  if (!removed) return;
  renderRoute();
  if (!remote.focus(view.querySelector(`[data-action="store-install"][data-id="${CSS.escape(id)}"]`))) focusCurrentView();
}

function updateSearch(input) {
  const panel = input.closest('[role="dialog"]');
  panel.querySelector('#search-results').innerHTML = searchResults(input.value, media.searchItems(), { eggs: eggsEnabled(store.get().settings), kids: isKids() });
}

// Search has two columns. Left and Right at a column's edge cross to the other column, and
// Up and Down stay inside the column, so the keyboard and the results never trap focus.
let lastSearchKey = null;
const visible = (element) => element.getClientRects().length > 0 && !element.disabled;
function columnRows(column) {
  const rows = new Map();
  for (const item of [...column.querySelectorAll('[data-focus]')].filter(visible)) {
    const row = item.closest('[data-focus-row]') ?? item;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(item);
  }
  return [...rows.values()];
}
function nearest(row, from) {
  const x = from.getBoundingClientRect().left + from.getBoundingClientRect().width / 2;
  return row.reduce((best, item) => {
    const box = item.getBoundingClientRect();
    const distance = Math.abs(box.left + box.width / 2 - x);
    return distance < best[1] ? [item, distance] : best;
  }, [null, Infinity])[0];
}
document.addEventListener('keydown', (event) => {
  const frame = overlays.current();
  if (frame?.type !== 'search' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  const current = document.activeElement;
  const column = current instanceof HTMLElement ? current.closest('[data-search-column]') : null;
  if (!column || !frame.node.contains(column)) return;
  const editing = current.matches('input');
  const action = currentKeymap().actionFor(event, editing);
  if (!['left', 'right', 'up', 'down'].includes(action)) return;
  const rows = columnRows(column);
  const rowIndex = rows.findIndex((row) => row.includes(current));
  const row = rows[rowIndex] ?? [];
  const keys = column.dataset.searchColumn === 'keys';
  const other = frame.node.querySelector(`[data-search-column="${keys ? 'results' : 'keys'}"]`);
  if (action === 'right' && keys) {
    const atEnd = editing ? current.selectionStart === current.value.length : row.at(-1) === current;
    if (!atEnd) return;
    const target = columnRows(other)[0]?.[0];
    if (!target) return;
    event.preventDefault();
    if (!editing) lastSearchKey = current;
    remote.focus(target);
  } else if (action === 'left' && !keys) {
    event.preventDefault();
    remote.focus(lastSearchKey?.isConnected ? lastSearchKey : frame.node.querySelector('#search-query'));
  } else if (action === 'up' || action === 'down') {
    event.preventDefault();
    const next = rows[rowIndex + (action === 'up' ? -1 : 1)];
    if (next) remote.focus(nearest(next, current));
    else if (action === 'up') remote.focus(frame.node.querySelector('.panel-header [data-focus]'));
  }
}, true);

function toggleKeyboard(container, selector, action, id, input) {
  const keyboard = container.querySelector(selector);
  keyboard.hidden = id === 'done' || !keyboard.hidden;
  const button = container.querySelector(`[data-action="${action}"][aria-expanded]`);
  button.setAttribute('aria-expanded', String(!keyboard.hidden));
  if (keyboard.hidden) remote.focus(container.querySelector(input));
  else remote.focusFirst(keyboard);
}

const controlPanels = {
  wifi: ['setting', 'network'],
  bluetooth: ['setting', 'bluetooth'],
  audio: ['control', 'audio'],
  display: ['control', 'display'],
  sleep: ['sleep', 'sleep'],
  inputs: ['input-switcher', 'inputs'],
  settings: ['settings-menu', 'settings'],
  power: ['power', 'power'],
};

function openQuick(trigger) {
  if (overlays.all().some(({ type }) => type === 'quick')) {
    while (overlays.current()?.type !== 'quick') goBack();
    if (!trigger) goBack();
  } else if (overlays.current()?.type !== 'standby') overlays.open('quick', 'quick', trigger);
}

// Home: back to the start screen from anywhere. Closes panels, the player, and store apps, and
// clears the Back history, like the Home button on a TV remote.
function goHome() {
  parental.relock();
  if (route.type === 'section' && route.id === 'home' && !overlays.current()) {
    window.scrollTo(0, 0);
    remote.focus(navButtons.find(({ dataset }) => dataset.id === 'home'));
    return;
  }
  captureNowPlaying();
  if (route.type === 'player') media.unmountPlayer();
  overlays.take();
  history.length = 0;
  route = { type: 'section', id: 'home' };
  store.updateActivity({ lastSection: 'home' });
  renderRoute();
  motion.enter(view, 'back');
  window.scrollTo(0, 0);
  focusCurrentView({ nav: true });
}

function openSearch() {
  if (overlays.current()?.type === 'search') {
    remote.focus(overlays.current().node.querySelector('#search-query'));
    return;
  }
  overlays.open('search', 'search', document.activeElement);
}

// Number keys start a search with that number, except in the player and store apps,
// which may use them (Calculator, Trivia).
function quickSearch(key) {
  if (!/^\d+$/.test(key) || route.type === 'player' || (route.type === 'app' && getApp(route.id)?.store)) return false;
  openSearch();
  const input = overlays.current()?.node.querySelector('#search-query');
  if (!input) return false;
  input.value += key;
  updateSearch(input);
  remote.focus(input);
  return true;
}

// Easter egg: 9, 1, 0 pressed quickly on Home flashes 21 on the robot core. Other numbers, or a
// pause, hand the keys to quick search as usual. Settings › System › Easter eggs turns it off.
function nineTen() {
  showTwentyOne(document, robotCore());
  notify(nineTenToast, { detail: 'Nineteen, actually.', icon: 'robot', key: 'easter-egg' });
}
const homeDigits = createDigitSequence({ onMatch: nineTen, flush: quickSearch });
function homeDigit(key) {
  if (!eggsEnabled(store.get().settings) || route.type !== 'section' || route.id !== 'home' || overlays.current()) return false;
  return homeDigits.press(key);
}

// Info shows details for the focused title or app, or for the app that is open.
function showInfo() {
  const element = document.activeElement;
  const { action, id } = element instanceof HTMLElement ? element.dataset : {};
  if (route.type === 'player' && !overlays.current()) {
    overlays.open('details', route.id, element);
  } else if (action === 'media-play' && media.getItem(id)) {
    overlays.open('details', id, element);
  } else if (['app', 'store-open', 'store-detail', 'store-install'].includes(action) && (getApp(id) || getStoreApp(id))) {
    openStorePage(`detail:${id}`, element);
  } else if (route.type === 'app' && getApp(route.id)?.store && !overlays.current()) {
    openStorePage(`detail:${route.id}`, element);
  } else {
    const label = element?.getAttribute?.('aria-label') || element?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60);
    notify('No details here', { detail: label || 'Focus a title or an app, then press Info.', icon: 'info', key: 'info' });
  }
}

// Color keys open the apps set in the keymap. An app that is not installed opens in the App Store.
function colorShortcut(color) {
  const id = currentKeymap().shortcuts[color];
  if (!id) return false;
  if (getApp(id)) launchApp(id, document.activeElement);
  else if (getStoreApp(id)) openStorePage(`detail:${id}`, document.activeElement);
  else notify('Shortcut not set', { detail: `The ${color} button opens an unknown app.`, icon: 'remote', key: 'shortcut' });
  return true;
}

function mediaKey(action) {
  if (route.type === 'player') {
    if (action === 'stop') {
      media.pause();
      goBack();
      return true;
    }
    return media.remote(action);
  }
  if (route.type === 'app') return appStore.remote(action);
  return false;
}

const repeatable = new Set(['volumeUp', 'volumeDown', 'brightnessUp', 'brightnessDown', 'channelUp', 'channelDown', 'fastForward', 'rewind']);

// Every remote action other than moving focus, selecting, and Back. Returns true when handled.
function handleAction(action, event) {
  if (overlays.current()?.type === 'standby') {
    if (action !== 'home') return false;
    if (!event.repeat) goHome();
    return true;
  }
  if (event.repeat && !repeatable.has(action)) return true;
  switch (action) {
    case 'home': goHome(); return true;
    case 'menu':
      // Q always opens Quick settings; the Menu button opens a focused tile's options first.
      if (event.key !== 'q' && event.key !== 'Q' && !overlays.current() && openTileOptions()) return true;
      openQuick(); return true;
    case 'notifications':
      if (inStoreApp()) return false;
      openNotifications(); return true;
    case 'brightnessUp': adjustBrightness(10); return true;
    case 'brightnessDown': adjustBrightness(-10); return true;
    case 'search': openSearch(); return true;
    case 'info': showInfo(); return true;
    case 'volumeUp': adjustVolume(10); return true;
    case 'volumeDown': adjustVolume(-10); return true;
    case 'mute': toggleSetting('muted'); return true;
    case 'channelUp': remote.page(-1); return true;
    case 'channelDown': remote.page(1); return true;
    case 'red': case 'green': case 'yellow': case 'blue': return colorShortcut(action);
    case 'digit':
      if (overlays.current()?.type === 'pin') { pinKey(event.key); return true; }
      return homeDigit(event.key) || quickSearch(event.key);
    default: return mediaKey(action);
  }
}

function toggleFavorite(id) {
  const item = media.getItem(id);
  if (!item) return;
  const { favorites } = store.get().activity;
  const active = !favorites.includes(id);
  store.updateActivity({ favorites: active ? [id, ...favorites] : favorites.filter((saved) => saved !== id) });
  if (route.type !== 'player' && route.category === 'favorites') {
    const anchor = rememberFocus();
    renderRoute();
    focusCurrentView({ anchor });
  } else {
    for (const button of view.querySelectorAll(`[data-action="media-favorite"][data-id="${CSS.escape(id)}"]`)) {
      button.setAttribute('aria-pressed', String(active));
      const label = button.querySelector('[data-favorite-label]');
      if (label) label.textContent = active ? 'Remove favorite' : 'Add favorite';
      if (button.hasAttribute('aria-label')) button.setAttribute('aria-label',
        `${active ? 'Remove favorite' : 'Add favorite'} · ${item.title}`);
    }
  }
  notify(active ? 'Added to Favorites' : 'Removed from Favorites', { detail: item.title, icon: 'check', key: 'favorites' });
}

// Favorites: apps and titles pinned to Home, per profile.
function tileTarget(element) {
  if (!(element instanceof HTMLElement) || !shell.contains(element)) return null;
  const { action, id } = element.dataset;
  if (!['app', 'media-play', 'store-open'].includes(action)) return null;
  return tileFor(id, media) ? id : null;
}

function openTileOptions(id = tileTarget(document.activeElement), trigger = document.activeElement) {
  if (!id) return false;
  tileState = tileFor(id, media);
  overlays.open('tile', id, trigger);
  return true;
}

function syncPinButtons(id) {
  const pinned = store.get().activity.pinned.includes(id);
  for (const element of document.querySelectorAll(`[data-action="pin-toggle"][data-id="${CSS.escape(id)}"]`)) {
    element.outerHTML = pinButton(id, pinned);
  }
}

function refreshTileOptions(focusAction, focusId) {
  if (overlays.current()?.type !== 'tile') return;
  tileState = tileFor(overlays.current().id, media);
  const frame = overlays.replace('tile', overlays.current().id);
  remote.focus(frame.node.querySelector(`[data-action="${focusAction}"][data-id="${CSS.escape(focusId)}"]:not(:disabled)`));
}

function togglePin(id) {
  const tile = tileFor(id, media);
  if (!tile) return;
  const hadFocus = document.activeElement?.dataset?.action === 'pin-toggle';
  store.togglePin(id);
  const pinned = store.get().activity.pinned.includes(id);
  if (overlays.current()?.type === 'tile') refreshTileOptions('pin-toggle', id);
  else {
    syncPinButtons(id);
    if (hadFocus) remote.focus((overlays.current()?.node ?? view).querySelector(`[data-action="pin-toggle"][data-id="${CSS.escape(id)}"]`));
  }
  notify(pinned ? 'Pinned to Home' : 'Unpinned from Home', { detail: tile.item.name ?? tile.item.title, icon: 'pin', key: 'pin' });
}

function movePin(value) {
  const [side, id] = value.split(':');
  store.movePin(id, side === 'left' ? -1 : 1);
  refreshTileOptions('pin-move', `${side}:${id}`);
}

// Parental controls PIN pad. pinState holds the digits so far and what the PIN is for.
function requestPin(mode, extra = {}, trigger = document.activeElement) {
  const base = overlays.current()?.type;
  pinState = { mode, digits: '', ...(base === 'pin' ? { next: pinState?.next, options: pinState?.options, target: pinState?.target } : {}), ...extra };
  if (base === 'pin') overlays.replace('pin', mode);
  else overlays.open('pin', mode, trigger);
}

function showPinDigits(error = '') {
  const node = overlays.current()?.type === 'pin' ? overlays.current().node : null;
  if (!node || !pinState) return;
  const dots = node.querySelector('[data-pin-dots]');
  [...dots.children].forEach((dot, index) => dot.classList.toggle('filled', index < pinState.digits.length));
  dots.setAttribute('aria-label', `${pinState.digits.length} of 4 digits entered`);
  dots.classList.toggle('shake', Boolean(error));
  node.querySelector('[data-pin-error]').textContent = error;
}

function openParentalPanel() {
  pinState = null;
  if (overlays.current()?.type === 'pin') {
    overlays.close();
    if (overlays.current()?.type === 'parental') overlays.replace('parental', 'parental');
    else overlays.open('parental', 'parental');
  } else if (overlays.current()?.type === 'parental') overlays.replace('parental', 'parental');
  else overlays.open('parental', 'parental');
}

function submitPin() {
  if (!pinState || pinState.digits.length !== 4) return;
  const { mode, digits } = pinState;
  if (mode === 'unlock' || mode === 'settings') {
    if (!parental.verify(digits)) {
      pinState.digits = '';
      showPinDigits('Wrong PIN. Try again.');
      return;
    }
    parental.unlock();
    if (mode === 'settings') {
      openParentalPanel();
      return;
    }
    const { next, options } = pinState;
    pinState = null;
    if (next?.type === 'profile') {
      overlays.close();
      selectProfile(next.id, null, { verified: true });
      return;
    }
    if (next?.type === 'kids-apps') {
      overlays.replace('kids-apps', 'kids');
      return;
    }
    overlays.close();
    notify('Unlocked', { detail: 'Locked apps stay open until you press Home.', icon: 'lock', key: 'parental' });
    if (next.type === 'app' && getApp(next.id)) {
      if (navigate(next, options) !== false) {
        store.recordApp(next.id);
      }
    } else navigate(next, options);
  } else if (mode === 'create') {
    requestPin('confirm', { first: digits });
  } else if (mode === 'confirm') {
    if (digits !== pinState.first) {
      requestPin('create');
      showPinDigits('The PINs did not match. Choose a PIN again.');
      return;
    }
    const first = !parental.enabled();
    const forKids = pinState.next?.type === 'kids-apps';
    parental.setPin(digits);
    parental.unlock();
    if (forKids) {
      pinState = null;
      overlays.replace('kids-apps', 'kids');
      notify('Parental controls on', { detail: 'Now tick the apps Kids can open.', icon: 'lock', key: 'parental' });
      return;
    }
    openParentalPanel();
    notify(first ? 'Parental controls on' : 'PIN changed', { detail: first ? 'App Store and Terminal are locked.' : '', icon: 'lock', key: 'parental' });
  }
}

function pinKey(key) {
  if (!pinState) return;
  if (key === 'clear') pinState.digits = '';
  else if (key === 'delete') pinState.digits = pinState.digits.slice(0, -1);
  else if (/^\d$/.test(key) && pinState.digits.length < 4) pinState.digits += key;
  else return;
  showPinDigits();
  if (pinState.digits.length === 4) setTimeout(submitPin, 140);
}

function openParental(trigger) {
  if (parental.enabled() && !parental.isUnlocked()) requestPin('settings', {}, trigger);
  else overlays.open('parental', 'parental', trigger);
}

function toggleParental(id) {
  if (!parental.toggle(id)) return;
  const frame = overlays.replace('parental', 'parental');
  remote.focus(frame.node.querySelector(`[data-action="parental-toggle"][data-id="${CSS.escape(id)}"]`));
}

function selectProfile(id, _trigger, { verified = false } = {}) {
  if (!['main', 'guest', 'kids'].includes(id)) return;
  if (id === store.get().profile) return goBack();
  // Leaving Kids needs the parental PIN when one is set.
  if (isKids() && parental.enabled() && !parental.isUnlocked() && !verified) {
    requestPin('unlock', { next: { type: 'profile', id }, target: 'Leave the Kids profile' });
    return;
  }

  if (route.type === 'player') media.unmountPlayer();
  if (store.get().profile === 'guest') {
    media.clearImports('guest');
    appData.clearGuest();
  }
  appStore.reset();
  clearNotifications();
  overlays.take();
  history.length = 0;
  // Entering Kids ends a parental unlock, so leaving it asks for the PIN again.
  if (id === 'kids') parental.relock();
  store.selectProfile(id);
  prefs.resetGuest();
  nowPlaying = null;
  unreadNotifications = 0;
  clearHistory();
  route = { type: 'section', id: store.get().activity.lastSection };
  renderRoute();
  motion.enter(view, 'fade');
  window.scrollTo(0, 0);
  remote.focus(topBar.querySelector('[data-action="profile"]'));
  notify({ guest: 'Guest Mode', kids: 'Kids profile active', main: 'Main Profile active' }[id], {
    detail: id === 'kids' ? 'Only the apps a parent ticked. Leaving Kids asks for the PIN.' : '', icon: id === 'kids' ? 'kids' : 'profile', key: 'profile',
  });
}

// ---------- 0.7.0 ----------

function inStoreApp() {
  return route.type === 'player' || (route.type === 'app' && Boolean(getApp(route.id)?.store));
}

// Notification center: the bell in the top bar shows how many arrived since it was last opened.
function syncBell() {
  const badge = document.querySelector('#notif-badge');
  if (!badge) return;
  const open = overlays.all().some(({ type }) => type === 'notifications');
  if (open) {
    unreadNotifications = 0;
    const frame = overlays.all().find(({ type }) => type === 'notifications');
    if (frame && frame === overlays.current()) {
      const focused = document.activeElement?.dataset?.action;
      const replaced = overlays.replace('notifications', 'center');
      if (focused) remote.focus(replaced.node.querySelector(`[data-action="${focused}"]`));
    }
  } else unreadNotifications = Math.min(99, unreadNotifications + 1);
  badge.hidden = !unreadNotifications;
  badge.textContent = unreadNotifications > 9 ? '9+' : String(unreadNotifications);
}

function openNotifications(trigger = document.activeElement) {
  if (overlays.current()?.type === 'notifications') return goBack();
  if (overlays.current()?.type === 'standby') return;
  unreadNotifications = 0;
  const badge = document.querySelector('#notif-badge');
  if (badge) badge.hidden = true;
  overlays.open('notifications', 'center', trigger);
}

// Accent color, Home background, brightness, Bedtime tint, and the Kids look, per profile.
const tint = document.createElement('div');
tint.className = 'screen-tint';
tint.setAttribute('aria-hidden', 'true');
tint.innerHTML = '<i class="tint-dim"></i><i class="tint-warm"></i>';
document.body.append(tint);

function applyPrefs() {
  const current = currentPrefs();
  const root = document.documentElement;
  const accent = accents[current.accent];
  if (current.accent === 'cyan') {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-ink');
    delete root.dataset.accent;
  } else {
    root.style.setProperty('--accent', accent.color);
    root.style.setProperty('--accent-ink', accent.ink);
    root.dataset.accent = current.accent;
  }
  root.dataset.homeBg = activeBackground(current);
  root.dataset.profile = store.get().profile;
  root.toggleAttribute('data-bedtime', bedtimeActive);
  const dim = (100 - current.brightness) / 100 * 0.75 + (bedtimeActive ? 0.14 : 0);
  tint.style.setProperty('--dim', Math.min(0.8, dim).toFixed(3));
}

function checkBedtime(now = new Date()) {
  const { bedtime } = currentPrefs();
  const active = bedtime.enabled && inWindow(bedtime, now);
  if (active === bedtimeActive) return;
  bedtimeActive = active;
  applyPrefs();
  syncPanels();
  if (active) {
    let detail = `Dimmed and warmed until ${bedtime.end}.`;
    if (bedtime.autoSleep && !store.get().settings.sleepUntil) {
      store.updateSettings({ sleepUntil: Date.now() + 60 * 60_000 });
      detail = `Sleep timer set for 60 minutes. Until ${bedtime.end}.`;
    }
    notify('Bedtime mode on', { detail, icon: 'moon', key: 'bedtime' });
  } else notify('Bedtime mode off', { detail: 'Screen back to normal.', icon: 'moon', key: 'bedtime' });
}

// Mini player: what was playing when someone left for Home. Control OS cannot see or control
// streaming sites in their own windows, so the card says so and Resume just reopens the app.
function captureNowPlaying() {
  let next = null;
  if (route.type === 'player') {
    const element = view.querySelector('video, audio');
    const item = media.getItem(route.id);
    if (item && element && (!element.paused || element.dataset.playRequest)) {
      next = { kind: 'media', id: route.id, title: item.title, note: 'Paused when you left · Resume continues' };
    }
  } else if (route.type === 'app') {
    const app = getApp(route.id);
    const root = app?.store ? view.querySelector('.store-app') : null;
    if (root) {
      const element = root.querySelector('audio, video');
      const stream = root.querySelector('[data-stream-state]')?.dataset.streamState;
      const ambient = root.querySelector('[data-action="ambient-toggle"]');
      if (element && !element.paused) next = { note: 'Paused when you left · Resume reopens it' };
      else if (['opening', 'native', 'window'].includes(stream)) next = { note: 'In its own window · not controlled here' };
      else if (ambient && /pause/i.test(ambient.textContent)) next = { note: 'Visualizer · Resume reopens it' };
      if (next) Object.assign(next, { kind: 'app', id: app.id, title: app.name });
    }
  }
  if (next) nowPlaying = next;
}

function countUse(id) {
  const usage = { ...currentPrefs().usage };
  usage[id] = (usage[id] ?? 0) + 1;
  updatePrefs({ usage });
}

function showWhatsNewOnce() {
  if (prefs.shared().whatsNew === whatsNew.version) return;
  prefs.updateShared({ whatsNew: whatsNew.version });
  if (!overlays.current()) overlays.open('whats-new', whatsNew.version, document.activeElement);
}

function rerenderApps(focusAction, focusId) {
  if (route.type !== 'section' || route.id !== 'apps') return;
  renderRoute();
  const target = focusAction && view.querySelector(`[data-action="${focusAction}"]${focusId ? `[data-id="${CSS.escape(focusId)}"]` : ''}`);
  if (!overlays.current()) {
    if (!remote.focus(target)) focusCurrentView();
  }
}

function setPref(path, value) {
  const [head, tail] = path.split('.');
  if (tail) updatePrefs({ [head]: { ...currentPrefs()[head], [tail]: value } });
  else updatePrefs({ [head]: value });
}

const quickCycles = {
  animations() {
    const order = ['full', 'reduced', 'off'];
    chooseSetting(`animations:${order[(order.indexOf(store.get().settings.animations) + 1) % order.length]}`);
  },
  sleep() {
    const steps = [0, 15, 30, 60, 90];
    const left = Math.ceil(Math.max(0, store.get().settings.sleepUntil - Date.now()) / 60_000);
    const index = steps.findIndex((minutes) => minutes >= left && minutes > 0);
    const next = left ? steps[(index + 1) % steps.length] ?? 0 : 15;
    store.updateSettings({ sleepUntil: next ? Date.now() + next * 60_000 : 0 });
    notify(next ? 'Sleep timer enabled' : 'Sleep timer turned off', { detail: next ? `${next} minutes` : '', icon: 'clock', key: 'sleep' });
    lastSleepLabel = null;
    refreshClock();
  },
  accent() {
    const order = Object.keys(accents);
    const next = order[(order.indexOf(currentPrefs().accent) + 1) % order.length];
    setPref('accent', next);
    notify('Accent color', { detail: accents[next].label, icon: 'palette', key: 'accent' });
  },
  easterEggs: () => toggleSetting('easterEggs'),
  network: (trigger) => overlays.open('setting', 'network', trigger),
  bedtime() {
    const enabled = !currentPrefs().bedtime.enabled;
    setPref('bedtime.enabled', enabled);
    notify(enabled ? 'Bedtime mode scheduled' : 'Bedtime mode off', {
      detail: enabled ? `${currentPrefs().bedtime.start}–${currentPrefs().bedtime.end}` : '', icon: 'moon', key: 'bedtime-set',
    });
    checkBedtime();
  },
};

function openKidsApps(trigger) {
  if (isKids()) return;
  if (!parental.enabled()) {
    requestPin('create', { next: { type: 'kids-apps' } }, trigger);
    return;
  }
  if (!parental.isUnlocked()) {
    requestPin('unlock', { next: { type: 'kids-apps' }, target: 'Kids apps' }, trigger);
    return;
  }
  overlays.open('kids-apps', 'kids', trigger);
}

function v07Actions() {
  return {
    notifications: (_, trigger) => openNotifications(trigger),
    'notif-clear'() {
      clearHistory();
      overlays.replace('notifications', 'center');
    },
    'pref-choice'(id) {
      const [path, value] = id.split(':');
      const current = path.split('.').reduce((item, key) => item?.[key], currentPrefs());
      if (String(current) === value) return;
      setPref(path, value);
      if (path === 'accent') notify('Accent color', { detail: accents[value]?.label, icon: 'palette', key: 'accent' });
      if (path === 'background') notify('Home background', { detail: overlays.current()?.node.querySelector(`[data-id="${CSS.escape(id)}"] span`)?.textContent, icon: 'display', key: 'background' });
    },
    'pref-toggle'(path) {
      const current = path.split('.').reduce((item, key) => item?.[key], currentPrefs());
      setPref(path, !current);
      if (path.startsWith('bedtime')) checkBedtime();
    },
    'adjust-brightness': (id) => adjustBrightness(Number(id)),
    'bedtime-shift'(id) {
      const [key, step] = id.split(':');
      const bedtime = currentPrefs().bedtime;
      setPref(`bedtime.${key}`, shiftTime(bedtime[key], Number(step)));
      checkBedtime();
    },
    'quick-cycle': (id, trigger) => quickCycles[id]?.(trigger),
    'apps-sort'(id) {
      updatePrefs({ sort: id });
      rerenderApps('apps-sort', id);
    },
    'folder-new': (_, trigger) => {
      if (overlays.current()?.type === 'folder-move') overlays.replace('folder-new', 'new');
      else {
        folderPending = null;
        overlays.open('folder-new', 'new', trigger);
      }
    },
    'folder-create'(name) {
      const { folders } = currentPrefs();
      if (folders.length >= maxFolders || folders.some((folder) => folder.name === name)) return;
      const id = `f${Date.now().toString(36)}`;
      const pending = folderPending;
      folderPending = null;
      updatePrefs({ folders: [...folders.map((folder) => ({ ...folder, apps: folder.apps.filter((app) => app !== pending) })),
        { id, name, apps: pending ? [pending] : [] }] });
      notify('Folder created', { detail: name, icon: 'folder', key: 'folder' });
      overlays.take();
      tileState = null;
      rerenderApps('folder-open', id);
    },
    'folder-open': (id, trigger) => overlays.open('folder', id, trigger),
    'folder-delete'(id) {
      const folder = currentPrefs().folders.find((item) => item.id === id);
      updatePrefs({ folders: currentPrefs().folders.filter((item) => item.id !== id) });
      goBack();
      notify('Folder deleted', { detail: `${folder?.name ?? 'Folder'} · its apps are back in All apps`, icon: 'trash', key: 'folder' });
      rerenderApps('apps-sort', currentPrefs().sort);
    },
    'folder-pick'(id) {
      folderPending = id;
      overlays.replace('folder-move', id);
    },
    'folder-move'(value) {
      const [folderId, appId] = value.split(':');
      const folders = currentPrefs().folders.map((folder) => ({
        ...folder,
        apps: folder.id === folderId ? [...folder.apps.filter((app) => app !== appId), appId] : folder.apps.filter((app) => app !== appId),
      }));
      folderPending = null;
      updatePrefs({ folders });
      const name = folders.find(({ id }) => id === folderId)?.name;
      notify(name ? `Moved to ${name}` : 'Removed from folder', { detail: getApp(appId)?.name, icon: 'folder', key: 'folder' });
      overlays.take();
      tileState = null;
      rerenderApps(name ? 'folder-open' : 'app', name ? folderId : appId);
    },
    'kids-apps': (_, trigger) => openKidsApps(trigger),
    'kids-toggle'(id) {
      const allowed = prefs.shared().kidsApps;
      prefs.updateShared({ kidsApps: allowed.includes(id) ? allowed.filter((app) => app !== id) : [...allowed, id] });
      const frame = overlays.replace('kids-apps', 'kids');
      remote.focus(frame.node.querySelector(`[data-action="kids-toggle"][data-id="${CSS.escape(id)}"]`));
    },
    'whats-new': (_, trigger) => overlays.open('whats-new', whatsNew.version, trigger),
    'mini-resume'() {
      const target = nowPlaying;
      nowPlaying = null;
      if (!target) return;
      if (target.kind === 'media') openMedia(target.id, view.querySelector('.mini-resume'));
      else launchApp(target.id, view.querySelector('.mini-resume'));
    },
    'mini-dismiss'() {
      nowPlaying = null;
      view.querySelector('.mini-player')?.remove();
      focusCurrentView({ nav: true });
      notify('Now playing dismissed', { icon: 'close', key: 'mini' });
    },
  };
}

prefs.subscribe(() => {
  applyPrefs();
  syncPanels();
});

const actions = {
  section: selectSection,
  app: launchApp,
  'media-play': openMedia,
  'media-category': changeCategory,
  'media-favorite': toggleFavorite,
  'media-picker': () => view.querySelector('[data-media-file]')?.click(),
  'media-back': goBack,
  close: goBack,
  quick: (_, trigger) => openQuick(trigger),
  control(id, trigger) {
    if (controlPanels[id]) overlays.open(...controlPanels[id], trigger);
  },
  'setting-toggle': toggleSetting,
  'easter-21': nineTen,
  'setting-choice': chooseSetting,
  'cursor-try': tryCursor,
  'adjust-volume': (id) => adjustVolume(Number(id)),
  'select-input'(id) {
    const input = inputs.find((item) => item.id === id);
    if (!input) return;
    store.updateSettings({ selectedInput: id });
    notify(`${input.title} selected`, { detail: 'Simulated input', icon: 'input', key: 'input' });
    goBack();
  },
  'set-sleep': setSleep,
  'pin-toggle': togglePin,
  'pin-move': movePin,
  'tile-open'(id) {
    goBack();
    if (getApp(id)) launchApp(id);
    else openMedia(id);
  },
  'pin-key': pinKey,
  'parental-setup': () => requestPin('create'),
  'parental-change': () => requestPin('create'),
  'parental-toggle': toggleParental,
  'parental-off'() {
    parental.disable();
    overlays.replace('parental', 'parental');
    notify('Parental controls off', { detail: 'The PIN was removed.', icon: 'lock', key: 'parental' });
  },
  'clear-recent'() {
    store.clearRecent();
    notify('Recently used cleared', { detail: 'Continue on Home is empty. Favorites stay pinned.', icon: 'trash', key: 'privacy' });
  },
  'screensaver-preview'() {
    goBack();
    screensaver.show();
  },
  'power-action'(id) {
    if (id === 'restart') restartPreview();
    else if (id === 'sleep' || id === 'off') enterStandby(id);
    else if (id === 'exit') leaveSession();
  },
  'profile-select': selectProfile,
  'search-done'() {
    const node = overlays.current().node;
    if (!remote.focus(node.querySelector('#search-results [data-focus]'))) remote.focus(node.querySelector('#search-query'));
  },
  'search-key'(id) {
    const input = overlays.current().node.querySelector('#search-query');
    appendKey(input, id);
    updateSearch(input);
  },
  'browser-keyboard': (id) => toggleKeyboard(view, '#browser-keyboard', 'browser-keyboard', id, '#browser-address'),
  'browser-key': (id) => appendKey(view.querySelector('#browser-address'), id),
  'browse-bookmark': (id) => openBookmark(id, view, notify),
  practice: (id) => updatePractice(view, route, id),
  'store-page': openStorePage,
  'store-detail': (id, trigger) => openStorePage(`detail:${id}`, trigger),
  'store-install': (id) => appStore.install(id),
  'store-cancel': (id) => appStore.cancel(id),
  'store-open': launchApp,
  'store-uninstall': (id, trigger) => overlays.open('store-uninstall', id, trigger),
  'store-uninstall-confirm': confirmUninstall,
  'store-keyboard': (id) => toggleKeyboard(view, '#store-keyboard', 'store-keyboard', id, '#store-query'),
  'store-key'(id) {
    const input = view.querySelector('#store-query');
    appendKey(input, id);
    appStore.updateSearch(input);
  },
};
for (const type of ['search', 'profile', 'details', 'input', 'setting']) {
  actions[type] = (id, trigger) => overlays.open(type, id, trigger);
}
actions.setting = (id, trigger) => {
  if (isKids() && !kidsSettings.includes(id)) {
    notify('Not on the Kids profile', { detail: 'Ask a parent to switch profiles.', icon: 'lock', key: 'kids' });
    return;
  }
  if (id === 'parental') openParental(trigger);
  else overlays.open('setting', id, trigger);
};
Object.assign(actions, v07Actions());

document.addEventListener('click', ({ target }) => {
  const button = target.closest('[data-action]');
  if (button) {
    const { action, id } = button.dataset;
    if (Object.hasOwn(actions, action)) actions[action](id, button);
  } else if (target === overlay) goBack();
});

document.addEventListener('input', ({ target }) => {
  if (target.id === 'search-query') updateSearch(target);
  else if (target.id === 'store-query') appStore.updateSearch(target);
});

// 0.7.3: with Settings › Remote › On-screen keyboard on, OK on the Browser app's empty address field
// opens its keyboard instead of trying to send an empty address.
view.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.target?.id !== 'browser-address' || event.target.value) return;
  const keyboard = view.querySelector('#browser-keyboard');
  if (!keyboard?.hidden || !store.get().settings.cursorKeyboard) return;
  event.preventDefault();
  if (!event.repeat) toggleKeyboard(view, '#browser-keyboard', 'browser-keyboard', 'toggle', '#browser-address');
}, true);

document.addEventListener('submit', (event) => {
  if (event.target.id === 'search-form') {
    event.preventDefault();
    remote.focus(event.target.closest('[role="dialog"]').querySelector('.search-result'));
  } else if (event.target.id === 'store-search-form') {
    event.preventDefault();
    remote.focus(view.querySelector('#store-results [data-focus]'));
  } else if (event.target.id === 'browser-form') {
    event.preventDefault();
    submitAddress(event.target, notify);
  }
});

view.addEventListener('change', ({ target }) => {
  if (!target.matches('[data-media-file]')) return;
  if (!target.files.length) return;
  const imported = media.importFiles(target.files);
  target.value = '';
  if (!imported?.length) {
    remote.focus(view.querySelector('[data-action="media-picker"]'));
    notify('No supported files were added', { detail: 'Choose video, audio, or images.', icon: 'folder', key: 'import' });
    return;
  }

  const first = imported[0];
  const category = first.category ?? { video: 'movies', audio: 'music', image: 'photos' }[first.type] ?? 'movies';
  changeCategory(category, view.querySelector('[data-action="media-picker"]'), { refresh: true });
  remote.focus(view.querySelector(`[data-action="media-play"][data-id="${CSS.escape(first.id)}"]`));
  notify(imported.length === 1 ? 'Media file added' : `${imported.length} media files added`,
    { detail: 'Available for this session', icon: 'folder', key: 'import' });
});

function updateConnection() {
  syncIndicators();
  syncPanels();
}
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);

store.subscribe((next, previous) => {
  const activityChanged = ['installedApps', 'pinned', 'recentApps', 'recentMedia']
    .some((key) => next.activity[key] !== previous.activity[key]);
  if (next.profile === previous.profile && activityChanged && route.type === 'section') {
    if (overlays.current()) renderRoute();
    else {
      const anchor = rememberFocus();
      renderRoute();
      focusCurrentView({ anchor });
    }
  }
  if (next.settings !== previous.settings || next.profile !== previous.profile) {
    syncIndicators();
    syncHomeControls(view, viewState());
    syncPanels();
    media.syncSettings();
  }
  if (['cursorEnabled', 'cursorSpeed', 'cursorHold', 'cursorKeyboard', 'animations', 'reducedMotion'].some((key) => next.settings[key] !== previous.settings[key])) {
    saveCursorSettings(cursorSettings(next.settings));
  }
  if (next.settings.sleepUntil !== previous.settings.sleepUntil) {
    scheduleSleep();
    refreshClock();
  }
  if (next.settings.volume !== previous.settings.volume || next.settings.muted !== previous.settings.muted) {
    showVolume(next.settings.volume, next.settings.muted);
  }
});

const screensaver = createScreensaver({
  minutes: () => Number(store.get().settings.screensaver) || 0,
  canStart: () => !['standby', 'pin'].includes(overlays.current()?.type) && route.type !== 'player'
    && !document.body.classList.contains('is-booting'),
  artwork: () => robotCore().replaceAll('core-eye-gradient', 'saver-eye-gradient'),
});

syncIndicators();
refreshClock();
setInterval(refreshClock, 1000);
renderRoute();
focusCurrentView({ nav: true });
scheduleSleep();
motion.boot({ onReveal: () => {
  motion.enter(view, 'intro');
  showRemoteTip();
  showWhatsNewOnce();
} });

// A one-time tip on the first start, so nobody is stuck without knowing the Home key.
function showRemoteTip() {
  const key = 'control-os.remote-tip.v1';
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    return;
  }
  notify('Tip: press Home to come back here', {
    detail: 'Home or H works from any screen. Every button is in Settings › Controllers & Remotes.',
    icon: 'remote', key: 'remote-tip', timeout: 9000,
  });
}

// A TV maker's keymap (configs/keymap.json), when the address asks for one.
void loadKeymap({ bridge: bridgeEndpoint(globalThis.location, '/keymap') });
// 0.7.1: the launch bridge keeps a copy of Settings › Remote for the cursor extension.
void saveCursorSettings(cursorSettings(store.get().settings));

// The Home hotkey in the TV session (scripts/control-os-home.sh) closes streaming and browser windows and
// tells the launch bridge; when Control OS gets focus back it goes Home.
async function homeFromDevice() {
  if (await checkHomeRequest()) goHome();
}
window.addEventListener('focus', homeFromDevice);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void homeFromDevice();
});
