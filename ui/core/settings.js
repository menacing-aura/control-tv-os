const storageKey = 'control-os.settings.v1';
// Saved settings from before 0.5.0 (no schema) move to the new Control theme once; after that the choice sticks.
const schema = 2;

const defaults = Object.freeze({
  volume: 65,
  muted: false,
  theme: 'control',
  displayMode: 'standard',
  wifiEnabled: true,
  bluetoothEnabled: false,
  largeText: false,
  reducedMotion: false,
  highContrast: false,
  animations: 'full',
  sleepUntil: 0,
  selectedInput: null,
  screensaver: '5',
  easterEggs: true,
  // 0.7.1 Settings › Remote: the cursor on web pages opened from Control Room TV OS.
  cursorEnabled: true,
  cursorSpeed: 'normal',
  cursorHold: '600',
  // 0.7.3 Settings › Remote: the on-screen keyboard for text fields on web pages.
  cursorKeyboard: true,
});

const choices = {
  theme: ['control', 'midnight', 'dusk'],
  displayMode: ['standard', 'cinema'],
  animations: ['full', 'reduced', 'off'],
  selectedInput: [null, 'hdmi-1', 'hdmi-2', 'hdmi-3', 'av-other'],
  screensaver: ['off', '2', '5', '10'],
  cursorSpeed: ['slow', 'normal', 'fast'],
  cursorHold: ['400', '600', '800', '1000'],
};

const sections = ['home', 'apps', 'media', 'inputs', 'gaming', 'settings'];

function normalizeSettings(values, fallback = defaults) {
  const settings = {};

  for (const [key, defaultValue] of Object.entries(defaults)) {
    const value = values?.[key];
    settings[key] = fallback[key];

    if (Object.hasOwn(choices, key)) {
      if (choices[key].includes(value)) settings[key] = value;
    } else if (typeof defaultValue === 'boolean') {
      if (typeof value === 'boolean') settings[key] = value;
    } else if (Number.isFinite(value)) {
      if (key === 'volume') settings[key] = Math.round(Math.max(0, Math.min(100, value)));
      if (key === 'sleepUntil' && value >= 0 && value <= 8.64e15) settings[key] = Math.floor(value);
    }
  }

  return Object.freeze(settings);
}

function normalizeActivity(values, durable = false) {
  const validId = (id) => typeof id === 'string'
    && /^[a-z0-9][a-z0-9_-]{0,79}$/i.test(id)
    && !(durable && id.startsWith('local-'));
  const list = (value, limit) => Object.freeze(Array.isArray(value)
    ? [...new Set(value.filter(validId))].slice(0, limit)
    : []);
  const playback = {};

  if (values?.playback && typeof values.playback === 'object') {
    const entries = Object.entries(values.playback)
      .filter(([id, position]) => validId(id) && Number.isFinite(position?.currentTime)
        && Number.isFinite(position.duration) && position.duration > 0)
      .slice(-100);

    for (const [id, { currentTime, duration }] of entries) {
      playback[id] = Object.freeze({
        currentTime: Math.max(0, Math.min(duration, currentTime)),
        duration,
      });
    }
  }

  return Object.freeze({
    lastSection: sections.includes(values?.lastSection) ? values.lastSection : 'home',
    recentApps: list(values?.recentApps, 12),
    recentMedia: list(values?.recentMedia, 32),
    favorites: list(values?.favorites, 100),
    // Apps and titles pinned to the Favorites row on Home, in the order shown.
    pinned: list(values?.pinned, 24),
    installedApps: list(values?.installedApps, 50),
    playback: Object.freeze(playback),
  });
}

const emptyActivity = normalizeActivity();

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function read(storage) {
  try {
    return JSON.parse(storage?.getItem(storageKey)) ?? {};
  } catch {
    return {};
  }
}

export function createSettingsStore({ storage = defaultStorage() } = {}) {
  const saved = read(storage);
  if (saved.settings && saved.schema !== schema) saved.settings = { ...saved.settings, theme: defaults.theme };
  let settings = normalizeSettings(saved.settings);
  let profile = ['guest', 'kids'].includes(saved.profile) ? saved.profile : 'main';
  let mainActivity = normalizeActivity(saved.mainActivity, true);
  // 0.7.0: the Kids profile keeps its own saved activity.
  let kidsActivity = normalizeActivity(saved.kidsActivity, true);
  let guestActivity = emptyActivity;
  // 0.7.1: the Conake launcher arrives installed and pinned to Home once; after that it is an ordinary app.
  let conakeSeeded = saved.conakeSeeded === true;
  if (!conakeSeeded) {
    mainActivity = normalizeActivity({
      ...mainActivity,
      installedApps: ['store-conake', ...mainActivity.installedApps],
      pinned: ['store-conake', ...mainActivity.pinned],
    }, true);
    conakeSeeded = true;
  }
  const listeners = new Set();

  function getActivity() {
    if (profile === 'kids') return kidsActivity;
    return profile === 'main' ? mainActivity : guestActivity;
  }

  function snapshot() {
    return Object.freeze({ settings, profile, activity: getActivity() });
  }

  function serialize() {
    return JSON.stringify({
      schema, settings, profile, conakeSeeded,
      mainActivity: normalizeActivity(mainActivity, true),
      kidsActivity: normalizeActivity(kidsActivity, true),
    });
  }

  let current = snapshot();
  let persisted = serialize();
  if (saved.conakeSeeded !== true && storage) {
    try { storage.setItem(storageKey, persisted); } catch { /* storage unavailable: seed again next time */ }
  }

  function publish(shouldPersist) {
    const previous = current;
    const next = snapshot();
    current = next;

    if (shouldPersist && storage) {
      const payload = serialize();
      if (payload !== persisted) {
        try {
          storage.setItem(storageKey, payload);
          persisted = payload;
        } catch {
          // Keep this session usable when browser storage is unavailable.
        }
      }
    }

    for (const listener of listeners) listener(next, previous);
    return current;
  }

  function updateSettings(patch) {
    const next = normalizeSettings({ ...settings, ...patch }, settings);
    if (Object.keys(defaults).every((key) => next[key] === settings[key])) return current;
    settings = next;
    return publish(true);
  }

  function updateActivity(patch) {
    const previous = getActivity();
    const next = normalizeActivity({ ...previous, ...patch });
    if (JSON.stringify(next) === JSON.stringify(previous)) return current;

    if (profile === 'main') mainActivity = next;
    else if (profile === 'kids') kidsActivity = next;
    else guestActivity = next;
    return publish(profile !== 'guest');
  }

  return {
    get: () => current,
    updateSettings,
    updateActivity,
    selectProfile(next) {
      if (!['main', 'guest', 'kids'].includes(next) || next === profile) return current;
      guestActivity = emptyActivity;
      profile = next;
      return publish(true);
    },
    // Store apps installed on the Main profile; Kids sees the ones a parent ticked.
    mainInstalled: () => mainActivity.installedApps,
    recordApp(id) {
      const { recentApps } = getActivity();
      return updateActivity({ recentApps: [id, ...recentApps] });
    },
    installApp(id) {
      const { installedApps } = getActivity();
      if (installedApps.includes(id)) return current;
      return updateActivity({ installedApps: [...installedApps, id] });
    },
    uninstallApp(id) {
      const { installedApps, recentApps, pinned } = getActivity();
      return updateActivity({
        installedApps: installedApps.filter((saved) => saved !== id),
        recentApps: recentApps.filter((saved) => saved !== id),
        pinned: pinned.filter((saved) => saved !== id),
      });
    },
    togglePin(id) {
      const { pinned } = getActivity();
      return updateActivity({ pinned: pinned.includes(id) ? pinned.filter((saved) => saved !== id) : [...pinned, id] });
    },
    movePin(id, step) {
      const pinned = [...getActivity().pinned];
      const from = pinned.indexOf(id);
      const to = from + step;
      if (from < 0 || to < 0 || to >= pinned.length) return current;
      [pinned[from], pinned[to]] = [pinned[to], pinned[from]];
      return updateActivity({ pinned });
    },
    clearRecent() {
      return updateActivity({ recentApps: [], recentMedia: [], playback: {} });
    },
    clearActivity() {
      return updateActivity({ ...emptyActivity, lastSection: getActivity().lastSection });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
