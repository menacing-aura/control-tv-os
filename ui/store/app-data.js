const storageKey = 'control-os.app-data.v1';

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

// Per-app data for store apps. Main Profile data is saved in browser storage.
// Guest data lives in memory only and clears when Guest Mode ends.
export function createAppData({ getProfile, storage = defaultStorage() }) {
  let saved = {};
  try {
    const parsed = JSON.parse(storage?.getItem(storageKey));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
  } catch {
    saved = {};
  }
  let guest = {};

  function bucket() {
    return getProfile() === 'guest' ? guest : saved;
  }

  function persist() {
    if (getProfile() === 'guest' || !storage) return;
    try {
      storage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Keep this session usable when browser storage is unavailable.
    }
  }

  return {
    get(appId, fallback = null) {
      const value = bucket()[appId];
      return value === undefined ? fallback : structuredClone(value);
    },
    set(appId, value) {
      bucket()[appId] = structuredClone(value);
      persist();
    },
    remove(appId) {
      delete bucket()[appId];
      persist();
    },
    clearGuest() {
      guest = {};
    },
  };
}
