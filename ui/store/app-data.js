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

  // 0.7.0: the Kids profile keeps its own saved entries next to Main's.
  const slot = (appId) => (getProfile() === 'kids' ? `kids:${appId}` : appId);

  return {
    get(appId, fallback = null) {
      const value = bucket()[slot(appId)];
      return value === undefined ? fallback : structuredClone(value);
    },
    set(appId, value) {
      bucket()[slot(appId)] = structuredClone(value);
      persist();
    },
    remove(appId) {
      delete bucket()[appId];
      if (getProfile() === 'main') delete saved[`kids:${appId}`];
      persist();
    },
    clearGuest() {
      guest = {};
    },
  };
}
