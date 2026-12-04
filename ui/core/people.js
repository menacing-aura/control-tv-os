// 0.8.3 User Accounts: several people share the Main profile's place, each with their own apps, Home,
// settings, favorites, watch history, and recommendations. Switching saves the current person's data
// (the same browser-storage keys Control Room TV OS always used) and loads the next person's, then
// restarts the interface. Kids and Guest stay as they are; Parental controls cover everyone.
export const peopleKey = 'control-os.people.v1';
export const personalKeys = Object.freeze(['control-os.settings.v1', 'control-os.prefs.v1', 'control-os.app-data.v1',
  'control-os.store-versions.v1', 'control-os.ambient.v1']);
export const colors = Object.freeze(['cyan', 'violet', 'amber', 'lime', 'rose', 'sky']);
const maxPeople = 6;

const validName = (name) => typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 24
  && !/[\u0000-\u001f<>]/.test(name);

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function createPeople({ storage = defaultStorage() } = {}) {
  function read() {
    try {
      const saved = JSON.parse(storage?.getItem(peopleKey) ?? 'null');
      if (saved && Array.isArray(saved.list) && saved.list.length && saved.list.some((p) => p.id === saved.active)) return saved;
    } catch { /* fall through */ }
    return { active: 'p1', list: [{ id: 'p1', name: 'Main', color: 'cyan' }], data: {} };
  }
  let state = read();
  const save = () => { try { storage?.setItem(peopleKey, JSON.stringify(state)); } catch { /* storage full */ } };
  const snapshot = () => Object.fromEntries(personalKeys.map((key) => [key, storage?.getItem(key) ?? null]));

  return {
    list: () => state.list.map((person) => ({ ...person, active: person.id === state.active })),
    active: () => state.list.find((person) => person.id === state.active),
    add(name, color) {
      if (!validName(name) || state.list.length >= maxPeople) return null;
      const id = `p${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
      state.list.push({ id, name: name.trim(), color: colors.includes(color) ? color : colors[state.list.length % colors.length] });
      save();
      return id;
    },
    rename(id, name) {
      const person = state.list.find((item) => item.id === id);
      if (!person || !validName(name)) return false;
      person.name = name.trim();
      save();
      return true;
    },
    remove(id) {
      if (id === state.active || !state.list.some((person) => person.id === id)) return false;
      state.list = state.list.filter((person) => person.id !== id);
      delete state.data[id];
      save();
      return true;
    },
    // Saves the current person's data, loads the next person's (a new person starts fresh).
    switchTo(id) {
      if (id === state.active || !state.list.some((person) => person.id === id)) return false;
      state.data = { ...state.data, [state.active]: snapshot() };
      const next = state.data[id] ?? {};
      for (const key of personalKeys) {
        if (typeof next[key] === 'string') storage?.setItem(key, next[key]);
        else storage?.removeItem(key);
      }
      delete state.data[id];
      state.active = id;
      save();
      return true;
    },
  };
}

// "For you": store apps from the kinds of apps this person opens most, and titles from the category
// they watch most that they have not started yet.
export function recommend({ usage = {}, installed = [], recentMedia = [], mediaItems = [], storeApps = [] }) {
  const owned = new Set(installed);
  const kindOf = (app) => (app.streaming ? `row-${app.row}` : app.category);
  const weights = {};
  for (const [id, count] of Object.entries(usage)) {
    const app = storeApps.find((item) => item.id === id);
    if (app) weights[kindOf(app)] = (weights[kindOf(app)] ?? 0) + count;
  }
  const ranked = Object.entries(weights).sort((a, b) => b[1] - a[1]).map(([kind]) => kind);
  const apps = storeApps.filter((app) => !owned.has(app.id) && ranked.includes(kindOf(app)))
    .sort((a, b) => ranked.indexOf(kindOf(a)) - ranked.indexOf(kindOf(b))).slice(0, 6);
  const watched = recentMedia.map((id) => mediaItems.find((item) => item.id === id)).filter(Boolean);
  const counts = {};
  for (const item of watched) counts[item.category] = (counts[item.category] ?? 0) + 1;
  const favorite = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const unwatched = mediaItems.filter((item) => !recentMedia.includes(item.id));
  const titles = [...unwatched.filter((item) => item.category === favorite), ...unwatched.filter((item) => item.category !== favorite)].slice(0, 6);
  return { apps: apps.length ? apps : storeApps.filter((app) => !owned.has(app.id)).slice(0, 6), titles };
}
