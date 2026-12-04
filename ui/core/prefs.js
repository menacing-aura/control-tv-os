// Conake Control (Control OS) — © 2026 Conake Studios. All rights reserved.
// 0.7.0 personal preferences, kept per profile: accent color, Home background, app sorting and
// folders, app use counts, brightness, and Bedtime mode. Main and Kids are saved in this browser;
// Guest lives for the session only. A few household values (the apps a parent ticked for Kids,
// the last version whose What's New was shown) are shared by every profile.

import { normalizeExtras, normalizeKidsTime } from './extras.js';

const storageKey = 'control-os.prefs.v1';

export const accents = Object.freeze({
  cyan: { label: 'Cyan', color: '#38e1ff', ink: '#021219' },
  conake: { label: 'Conake Blue', color: '#3d82ff', ink: '#ffffff' },
  lime: { label: 'Lime', color: '#a6f04a', ink: '#0e1903' },
  amber: { label: 'Amber', color: '#ffb547', ink: '#1f1200' },
  magenta: { label: 'Magenta', color: '#ff5ad9', ink: '#22041c' },
  red: { label: 'Red', color: '#ff5263', ink: '#230307' },
});

export const backgrounds = Object.freeze({
  grid: 'Robot Grid',
  circuit: 'Circuit',
  starfield: 'Starfield',
  plain: 'Plain dark',
});

export const sorts = Object.freeze({ az: 'A–Z', recent: 'Recently used', most: 'Most used' });

export const folderNames = Object.freeze(['Games', 'Music', 'Watch', 'Tools', 'Family', 'Favorites', 'Learning', 'Chill']);
export const maxFolders = 6;

// Apps a Kids profile shows until a parent changes the list.
export const defaultKidsApps = Object.freeze(['app-media', 'app-music', 'app-photos', 'app-game-hub']);
// Never offered to Kids, whatever is ticked.
export const kidsBlocked = Object.freeze(['app-store', 'store-terminal', 'app-browser', 'app-files']);

const validId = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/i.test(id);
const time = (value, fallback) => (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback);

const defaults = Object.freeze({
  accent: 'cyan',
  background: 'grid',
  rotateBackground: false,
  sort: 'az',
  folders: [],
  usage: {},
  brightness: 100,
  bedtime: { enabled: false, start: '22:00', end: '07:00', autoSleep: false },
  // 0.7.4 TV features (ui/core/extras.js).
  extras: normalizeExtras(),
});

function normalize(values = {}) {
  const pick = (key, list) => (Object.hasOwn(list, values[key]) ? values[key] : defaults[key]);
  const seen = new Set();
  const folders = (Array.isArray(values.folders) ? values.folders : []).slice(0, maxFolders)
    .filter((folder) => folder && validId(folder.id) && typeof folder.name === 'string')
    .map((folder) => ({
      id: folder.id,
      name: folder.name.slice(0, 24),
      apps: (Array.isArray(folder.apps) ? folder.apps : []).filter((id) => validId(id) && !seen.has(id) && seen.add(id)),
    }));
  const usage = {};
  if (values.usage && typeof values.usage === 'object') {
    for (const [id, count] of Object.entries(values.usage).slice(-120)) {
      if (validId(id) && Number.isFinite(count) && count > 0) usage[id] = Math.min(1e6, Math.floor(count));
    }
  }
  const bed = values.bedtime && typeof values.bedtime === 'object' ? values.bedtime : {};
  return {
    accent: pick('accent', accents),
    background: pick('background', backgrounds),
    rotateBackground: values.rotateBackground === true,
    sort: pick('sort', sorts),
    folders,
    usage,
    brightness: Number.isFinite(values.brightness) ? Math.round(Math.max(30, Math.min(100, values.brightness)) / 10) * 10 : 100,
    bedtime: {
      enabled: bed.enabled === true,
      start: time(bed.start, defaults.bedtime.start),
      end: time(bed.end, defaults.bedtime.end),
      autoSleep: bed.autoSleep === true,
    },
    extras: normalizeExtras(values.extras),
  };
}

function normalizeShared(values = {}) {
  return {
    kidsApps: Array.isArray(values.kidsApps)
      ? [...new Set(values.kidsApps.filter((id) => validId(id) && !kidsBlocked.includes(id)))].slice(0, 60)
      : [...defaultKidsApps],
    whatsNew: typeof values.whatsNew === 'string' ? values.whatsNew.slice(0, 16) : '',
    // 0.7.4: the Kids daily screen-time limit and today's use, set in Parental controls.
    kidsTime: normalizeKidsTime(values.kidsTime),
  };
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createPrefs({ storage = defaultStorage() } = {}) {
  let saved = {};
  try {
    saved = JSON.parse(storage?.getItem(storageKey)) ?? {};
  } catch {
    saved = {};
  }
  const profiles = { main: normalize(saved.main), kids: normalize(saved.kids), guest: normalize() };
  let shared = normalizeShared(saved.shared);
  const listeners = new Set();

  function persist() {
    try {
      storage?.setItem(storageKey, JSON.stringify({ main: profiles.main, kids: profiles.kids, shared }));
    } catch {
      // The preferences still apply for this session.
    }
  }

  function publish() {
    persist();
    for (const listener of listeners) listener();
  }

  return {
    get: (profile) => profiles[profile] ?? profiles.main,
    update(profile, patch) {
      const key = Object.hasOwn(profiles, profile) ? profile : 'main';
      profiles[key] = normalize({ ...profiles[key], ...patch });
      publish();
      return profiles[key];
    },
    shared: () => shared,
    updateShared(patch) {
      shared = normalizeShared({ ...shared, ...patch });
      publish();
      return shared;
    },
    resetGuest() {
      profiles.guest = normalize();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// "Rotate daily" walks the four backgrounds, one per calendar day.
export function activeBackground(prefs, date = new Date()) {
  if (!prefs.rotateBackground) return prefs.background;
  const keys = Object.keys(backgrounds);
  const day = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86_400_000);
  return keys[day % keys.length];
}

// Whether a clock time falls in the Bedtime window. Windows may cross midnight (22:00–07:00).
export function inWindow({ start, end }, date = new Date()) {
  const minutes = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const now = date.getHours() * 60 + date.getMinutes();
  const from = minutes(start);
  const to = minutes(end);
  if (from === to) return false;
  return from < to ? now >= from && now < to : now >= from || now < to;
}

export function shiftTime(value, steps) {
  const total = (Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) + steps * 30 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
