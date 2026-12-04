// Parental controls: a 4-digit PIN that locks chosen apps, the App Store, and Terminal.
// It is a convenience lock for the living room, not security: the PIN hash lives in this browser's
// storage, so anyone who can reach the device's files or clear site data can remove it.
// SHA-256 is written in plain JavaScript because crypto.subtle only exists on secure origins,
// and Control OS is often opened over http on the local network.

const storageKey = 'control-os.parental.v1';
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  const length = bytes.length;
  const padded = new Uint8Array(((length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, length * 8);
  view.setUint32(padded.length - 8, Math.floor(length / 0x20000000));
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return [...h].map((word) => word.toString(16).padStart(8, '0')).join('');
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

const empty = Object.freeze({ hash: '', salt: '', apps: [], store: true, terminal: true, maxRating: 'M', hours: Object.freeze({ on: false, from: '07:00', to: '20:00' }) });

function read(storage) {
  try {
    const saved = JSON.parse(storage?.getItem(storageKey)) ?? {};
    if (typeof saved.hash !== 'string' || !/^[0-9a-f]{64}$/.test(saved.hash)) return { ...empty };
    return {
      hash: saved.hash,
      salt: typeof saved.salt === 'string' ? saved.salt : '',
      apps: Array.isArray(saved.apps) ? saved.apps.filter((id) => typeof id === 'string').slice(0, 64) : [],
      store: saved.store !== false,
      terminal: saved.terminal !== false,
      // 0.8.3: apps rated above maxRating ask for the PIN; Kids may only watch between hours.from and hours.to.
      maxRating: ['E', 'T', 'M'].includes(saved.maxRating) ? saved.maxRating : 'M',
      hours: normalizeHours(saved.hours),
    };
  } catch {
    return { ...empty };
  }
}

const ratingOrder = ['E', 'T', 'M'];
export function normalizeHours(value) {
  const time = (text, fallback) => (typeof text === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : fallback);
  return { on: value?.on === true, from: time(value?.from, '07:00'), to: time(value?.to, '20:00') };
}
// Whether a clock time (a Date) falls inside the allowed hours; a window may cross midnight.
export function withinHours(hours, now = new Date()) {
  if (!hours?.on) return true;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [fh, fm] = hours.from.split(':').map(Number);
  const [th, tm] = hours.to.split(':').map(Number);
  const from = fh * 60 + fm;
  const to = th * 60 + tm;
  return from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}
export const ratingAbove = (rating, limit) => ratingOrder.indexOf(rating) > ratingOrder.indexOf(limit);

export function createParental({ storage = defaultStorage(), ratingOf = () => 'E' } = {}) {
  let config = read(storage);
  let unlocked = false;

  function persist() {
    try {
      if (config.hash) storage?.setItem(storageKey, JSON.stringify(config));
      else storage?.removeItem(storageKey);
    } catch {
      // Storage may be unavailable; the lock then lasts for this session only.
    }
  }

  const digest = (pin) => sha256(`${config.salt}:${pin}`);

  return {
    enabled: () => Boolean(config.hash),
    config: () => ({ ...config, apps: [...config.apps] }),
    isUnlocked: () => unlocked,
    // Whether opening this app needs the PIN right now.
    blocks(id) {
      if (!config.hash || unlocked) return false;
      return (id === 'app-store' && config.store) || (id === 'store-terminal' && config.terminal) || config.apps.includes(id)
        || ratingAbove(ratingOf(id), config.maxRating);
    },
    rating: () => config.maxRating ?? 'M',
    hours: () => ({ ...(config.hours ?? normalizeHours()) }),
    setRating(value) {
      if (!config.hash || !ratingOrder.includes(value)) return false;
      config.maxRating = value;
      persist();
      return true;
    },
    setHours(patch) {
      if (!config.hash) return false;
      config.hours = normalizeHours({ ...(config.hours ?? normalizeHours()), ...patch });
      persist();
      return true;
    },
    // Whether this app is on the lock list at all, unlocked or not.
    covers(id) {
      if (!config.hash) return false;
      return (id === 'app-store' && config.store) || (id === 'store-terminal' && config.terminal) || config.apps.includes(id);
    },
    verify(pin) {
      if (!config.hash || !/^\d{4}$/.test(pin)) return false;
      return digest(pin) === config.hash;
    },
    setPin(pin) {
      if (!/^\d{4}$/.test(pin)) return false;
      config.salt = Array.from({ length: 4 }, () => Math.floor(Math.random() * 0x100000000).toString(16)).join('');
      config.hash = digest(pin);
      persist();
      return true;
    },
    toggle(key) {
      if (!config.hash) return false;
      if (key === 'store' || key === 'terminal') config[key] = !config[key];
      else if (config.apps.includes(key)) config.apps = config.apps.filter((id) => id !== key);
      else config.apps = [...config.apps, key];
      persist();
      return true;
    },
    unlock() { unlocked = true; },
    relock() { unlocked = false; },
    disable() {
      config = { ...empty };
      unlocked = false;
      persist();
    },
  };
}
