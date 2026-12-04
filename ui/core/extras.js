// Conake Control (Control OS) — © 2026 Conake Studios. All rights reserved.
// 0.7.4 TV features: the per-profile settings they keep (inside prefs, as `extras`) and the small
// pure helpers behind them, so tests can run them without a page.

export const weatherCities = Object.freeze([
  { id: 'new-york', name: 'New York', latitude: 40.71, longitude: -74.01 },
  { id: 'london', name: 'London', latitude: 51.51, longitude: -0.13 },
  { id: 'tokyo', name: 'Tokyo', latitude: 35.68, longitude: 139.69 },
  { id: 'sydney', name: 'Sydney', latitude: -33.87, longitude: 151.21 },
  { id: 'toronto', name: 'Toronto', latitude: 43.65, longitude: -79.38 },
  { id: 'cape-town', name: 'Cape Town', latitude: -33.92, longitude: 18.42 },
]);

export const extraChoices = Object.freeze({
  weatherCity: weatherCities.map(({ id }) => id),
  weatherUnit: ['c', 'f'],
  kbLayout: ['qwerty', 'azerty', 'qwertz', 'abc'],
  colorFilter: ['none', 'grayscale', 'protan', 'deutan', 'tritan'],
  nightLight: ['off', 'low', 'medium', 'high'],
  volumeLimit: ['100', '80', '60', '40'],
  saverStyle: ['robot', 'photos', 'clock', 'anime', 'ambient', 'weather', 'my-photos'],
  idleDim: ['off', '1', '3', '5'],
  autoStandby: ['off', '1', '2', '4'],
});

export const extraDefaults = Object.freeze({
  weather: true,
  weatherCity: 'new-york',
  weatherUnit: 'f',
  clock24: false,
  mostUsed: true,
  networkBadge: true,
  startupApp: '',
  numberKeys: false,
  sounds: false,
  kbLayout: 'qwerty',
  speak: false,
  colorFilter: 'none',
  boldFocus: false,
  nightLight: 'off',
  volumeLimit: '100',
  appVolume: false,
  appVolumes: {},
  // When each app was last opened (ms since 1970), for App info.
  opened: {},
  saverStyle: 'robot',
  idleDim: 'off',
  autoStandby: 'off',
});

const validId = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/i.test(id);

export function normalizeExtras(values = {}) {
  const source = values && typeof values === 'object' ? values : {};
  const out = {};
  for (const [key, fallback] of Object.entries(extraDefaults)) {
    const value = source[key];
    if (Object.hasOwn(extraChoices, key)) out[key] = extraChoices[key].includes(String(value)) ? String(value) : fallback;
    else if (typeof fallback === 'boolean') out[key] = typeof value === 'boolean' ? value : fallback;
    else if (key === 'startupApp') out[key] = value === '' || validId(value) ? (value ?? '') : '';
    else if (key === 'appVolumes') {
      const volumes = {};
      if (value && typeof value === 'object') {
        for (const [id, level] of Object.entries(value).slice(-60)) {
          if (validId(id) && Number.isFinite(level)) volumes[id] = Math.round(Math.max(0, Math.min(100, level)));
        }
      }
      out[key] = volumes;
    } else if (key === 'opened') {
      const opened = {};
      if (value && typeof value === 'object') {
        for (const [id, at] of Object.entries(value).slice(-120)) {
          if (validId(id) && Number.isFinite(at) && at > 0) opened[id] = Math.floor(at);
        }
      }
      out[key] = opened;
    }
  }
  return out;
}

// Household Kids screen time: the daily limit (minutes, 0 = off) and today's use.
export const kidsLimits = Object.freeze([0, 30, 60, 90, 120]);

export function normalizeKidsTime(values = {}, today = dayKey()) {
  const limit = kidsLimits.includes(Number(values?.limit)) ? Number(values.limit) : 0;
  const sameDay = values?.day === today;
  return {
    limit,
    day: today,
    used: sameDay && Number.isFinite(values.used) ? Math.max(0, Math.min(1440, Math.floor(values.used))) : 0,
    bonus: sameDay && Number.isFinite(values.bonus) ? Math.max(0, Math.min(600, Math.floor(values.bonus))) : 0,
  };
}

export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function kidsMinutesLeft(time) {
  if (!time.limit) return Infinity;
  return Math.max(0, time.limit + time.bonus - time.used);
}

// ---------- Keyboard layouts (on-screen keyboards in Search, App Store, Browser, Notes, Terminal) ----------

const layoutRows = {
  qwerty: { QWERTYUIOP: 'QWERTYUIOP', ASDFGHJKL: 'ASDFGHJKL', ZXCVBNM: 'ZXCVBNM' },
  azerty: { QWERTYUIOP: 'AZERTYUIOP', ASDFGHJKL: 'QSDFGHJKLM', ZXCVBNM: 'WXCVBN' },
  qwertz: { QWERTYUIOP: 'QWERTZUIOP', ASDFGHJKL: 'ASDFGHJKL', ZXCVBNM: 'YXCVBNM' },
  abc: { QWERTYUIOP: 'ABCDEFGHIJ', ASDFGHJKL: 'KLMNOPQRS', ZXCVBNM: 'TUVWXYZ' },
};
export const layoutNames = Object.freeze({ qwerty: 'QWERTY', azerty: 'AZERTY', qwertz: 'QWERTZ', abc: 'ABC' });

export function layoutKeyboardRows(rows, layout = 'qwerty') {
  const map = layoutRows[layout] ?? layoutRows.qwerty;
  return rows.map((row) => map[row] ?? row);
}

// ---------- Volume ----------

export function capVolume(volume, limit) {
  return Math.min(volume, Number(limit) || 100);
}

// ---------- Clock ----------

export function clockFormatter(clock24) {
  return new Intl.DateTimeFormat(undefined, clock24
    ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    : { hour: 'numeric', minute: '2-digit', hour12: true });
}

// ---------- Weather (open-meteo.com, no key) ----------

const weatherCodes = [
  [[0], 'Clear', 'sun'], [[1, 2], 'Partly cloudy', 'weather'], [[3], 'Cloudy', 'cloud'], [[45, 48], 'Fog', 'fog'],
  [[51, 53, 55, 56, 57], 'Drizzle', 'rain'], [[61, 63, 65, 66, 67, 80, 81, 82], 'Rain', 'rain'],
  [[71, 73, 75, 77, 85, 86], 'Snow', 'snow'], [[95, 96, 99], 'Thunderstorm', 'storm'],
];

export function weatherCondition(code) {
  const match = weatherCodes.find(([list]) => list.includes(code));
  return match ? { label: match[1], glyph: match[2] } : { label: 'Unknown', glyph: 'weather' };
}

export function weatherUrl(cityId, unit) {
  const city = weatherCities.find(({ id }) => id === cityId) ?? weatherCities[0];
  const query = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: 'temperature_2m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min',
    temperature_unit: unit === 'f' ? 'fahrenheit' : 'celsius',
    timezone: 'auto',
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${query}`;
}

export function parseWeather(json, cityId, unit) {
  const current = json?.current;
  if (!current || !Number.isFinite(current.temperature_2m)) return null;
  const city = weatherCities.find(({ id }) => id === cityId) ?? weatherCities[0];
  const { label, glyph } = weatherCondition(current.weather_code);
  const high = json.daily?.temperature_2m_max?.[0];
  const low = json.daily?.temperature_2m_min?.[0];
  const deg = unit === 'f' ? '°F' : '°C';
  return {
    city: city.name, cityId: city.id, unit, glyph, label,
    temp: `${Math.round(current.temperature_2m)}${deg}`,
    range: Number.isFinite(high) && Number.isFinite(low) ? `H ${Math.round(high)}° · L ${Math.round(low)}°` : '',
    at: Date.now(),
  };
}

// ---------- Most used ----------

export function mostUsedIds(usage, exclude = [], limit = 6) {
  return Object.entries(usage ?? {})
    .filter(([id, count]) => count > 0 && !exclude.includes(id))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}

// ---------- Idle: dim, then standby ----------

export function idleState(idleMs, { idleDim = 'off', autoStandby = 'off' } = {}) {
  const standbyMs = autoStandby === 'off' ? Infinity : Number(autoStandby) * 3_600_000;
  const dimMs = idleDim === 'off' ? Infinity : Number(idleDim) * 60_000;
  if (idleMs >= standbyMs) return 'standby';
  if (idleMs >= standbyMs - 60_000) return 'warn';
  if (idleMs >= dimMs) return 'dim';
  return 'awake';
}

// ---------- Night light ----------

export const nightLightLevels = Object.freeze({ off: 0, low: 0.1, medium: 0.18, high: 0.28 });

// ---------- Spoken focus ----------

// What a screen reader would say for a focused control: its label, then whether it is on or off.
export function describeControl({ label = '', text = '', pressed = null, disabled = false } = {}) {
  const name = (label || text).replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!name) return '';
  const state = pressed === 'true' ? ', on' : pressed === 'false' ? ', off' : '';
  return `${name}${state}${disabled ? ', unavailable' : ''}`;
}

// ---------- App Store: Widevine check and the 0.7.4 shelf ----------

export async function detectWidevine(nav = globalThis.navigator) {
  if (!nav?.requestMediaKeySystemAccess) return false;
  try {
    await nav.requestMediaKeySystemAccess('com.widevine.alpha', [{
      initDataTypes: ['cenc'],
      videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }],
    }]);
    return true;
  } catch {
    return false;
  }
}

export const newAppsVersion = '0.7.4';

// ---------- Color filters (Settings › Accessibility › Color filter) ----------

// Daltonize-style correction: shift the colors a viewer cannot tell apart into channels they can.
// Returns the 20 values of an SVG feColorMatrix (4 rows of 5).
const simulate = {
  protan: [[0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758]],
  deutan: [[0.625, 0.375, 0], [0.7, 0.3, 0], [0, 0.3, 0.7]],
  tritan: [[0.95, 0.05, 0], [0, 0.433, 0.567], [0, 0.475, 0.525]],
};
const shift = {
  protan: [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]],
  deutan: [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]],
  tritan: [[1, 0, 0.7], [0, 1, 0.7], [0, 0, 0]],
};

export function colorMatrix(type) {
  const s = simulate[type];
  if (!s) return null;
  const e = shift[type];
  const identity = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const diff = identity.map((row, i) => row.map((value, j) => value - s[i][j]));
  const rows = identity.map((row, i) => row.map((value, j) => value + e[i].reduce((sum, ek, k) => sum + ek * diff[k][j], 0)));
  return [...rows.flatMap((row) => [...row.map((value) => Number(value.toFixed(4))), 0, 0]), 0, 0, 0, 1, 0];
}
