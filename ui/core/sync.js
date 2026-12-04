// 0.8.4 Backup & Restore and Cloud Sync: what this TV has saved (browser storage keys starting with
// "control-os."), and the newest-change-wins merge Cloud Sync uses between devices.
export const metaKey = 'control-os.sync-meta.v1';
// Never copied anywhere: they describe this device or this moment, not the person.
export const deviceOnly = Object.freeze(['control-os.weather.v1', 'control-os.remote-tip.v1', metaKey]);
// Not synced between devices (kept in backups): the parental PIN stays on the TV it was set on.
export const backupOnly = Object.freeze(['control-os.parental.v1']);

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function savedKeys(storage = defaultStorage()) {
  const keys = [];
  for (let index = 0; index < (storage?.length ?? 0); index += 1) {
    const key = storage.key(index);
    if (key?.startsWith('control-os.') && !deviceOnly.includes(key)) keys.push(key);
  }
  return keys.sort();
}

export function snapshot(storage = defaultStorage(), { forSync = false } = {}) {
  return Object.fromEntries(savedKeys(storage).filter((key) => !forSync || !backupOnly.includes(key))
    .map((key) => [key, storage.getItem(key)]));
}

// Replaces everything this TV saved with a backup (the device-only keys stay).
export function restoreSnapshot(values, storage = defaultStorage()) {
  for (const key of savedKeys(storage)) storage.removeItem(key);
  for (const [key, value] of Object.entries(values ?? {})) {
    if (key.startsWith('control-os.') && !deviceOnly.includes(key) && typeof value === 'string') storage.setItem(key, value);
  }
}

export function hash(text) {
  let value = 0x811c9dc5;
  for (const character of String(text)) {
    value ^= character.codePointAt(0);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16);
}

// local: { key: value|null } now on this TV; meta: { device, known: { key: { hash, at } } }; remote: the
// shared document or null. Returns { doc, changes, meta }: the document to write back, the values this
// TV should take, and the updated bookkeeping. A key that changed on both sides keeps the newer change.
export function mergeSync(local, meta, remote, { now = Date.now(), device, name = 'TV' } = {}) {
  const known = { ...(meta?.known ?? {}) };
  for (const [key, value] of Object.entries(local)) {
    const digest = hash(value);
    if (known[key]?.hash !== digest) known[key] = { hash: digest, at: now };
  }
  for (const key of Object.keys(known)) {
    if (!(key in local) && known[key].hash !== hash(null)) known[key] = { hash: hash(null), at: now };
  }
  const entries = { ...(remote?.entries ?? {}) };
  const changes = {};
  for (const key of new Set([...Object.keys(known), ...Object.keys(entries)])) {
    if (deviceOnly.includes(key) || backupOnly.includes(key) || !key.startsWith('control-os.')) continue;
    const mine = known[key];
    const theirs = entries[key];
    if (theirs && (!mine || theirs.at > mine.at)) {
      if ((local[key] ?? null) !== theirs.value) changes[key] = theirs.value;
      known[key] = { hash: hash(theirs.value), at: theirs.at };
    } else if (mine) {
      entries[key] = { value: local[key] ?? null, at: mine.at, device };
    }
  }
  const devices = { ...(remote?.devices ?? {}), [device]: { name, at: now } };
  return { doc: { format: 'control-room-sync', version: 1, devices, entries }, changes, meta: { device, known } };
}
