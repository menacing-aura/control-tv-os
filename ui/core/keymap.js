// The Control OS keymap: one table of logical remote actions and the KeyboardEvent.key values that
// trigger them. Everything that reacts to a remote button reads this table, so a TV maker can remap a
// remote by editing configs/keymap.json (see docs/OEM-INTEGRATION.md) instead of the code.
//
// Keys are KeyboardEvent.key values as Chromium reports them. On Linux/X11 a remote button travels
// evdev KEY_* code -> X11 keysym -> KeyboardEvent.key, for example KEY_HOMEPAGE -> XF86HomePage ->
// "BrowserHome". Values such as "ColorF0Red" or "ChannelUp" only arrive on platforms that report
// them; on X11 the F-key and PageUp/PageDown fallbacks below do the same job.

export const keymapVersion = 1;

// Order matters: it is the order the Remote guide lists them in.
const defaults = [
  { id: 'up', label: 'Up', group: 'navigate', does: 'Move focus up', keys: ['ArrowUp'] },
  { id: 'down', label: 'Down', group: 'navigate', does: 'Move focus down', keys: ['ArrowDown'] },
  { id: 'left', label: 'Left', group: 'navigate', does: 'Move focus left', keys: ['ArrowLeft'] },
  { id: 'right', label: 'Right', group: 'navigate', does: 'Move focus right', keys: ['ArrowRight'] },
  { id: 'select', label: 'OK', group: 'navigate', does: 'Select the focused control', keys: ['Enter', 'Accept'] },
  { id: 'back', label: 'Back', group: 'navigate', does: 'Close a panel or go to the previous screen', keys: ['Escape', 'Backspace', 'BrowserBack', 'GoBack'] },
  { id: 'home', label: 'Home', group: 'navigate', does: 'Go to Home from anywhere and close panels and apps', keys: ['BrowserHome', 'Home', 'F1', 'h', 'H'] },
  { id: 'menu', label: 'Menu', group: 'navigate', does: 'Options for the focused tile, or Quick settings (Q always opens Quick settings)', keys: ['ContextMenu', 'F2', 'q', 'Q'] },
  { id: 'search', label: 'Search', group: 'navigate', does: 'Open Search', keys: ['BrowserSearch', 'F3', '/'] },
  { id: 'notifications', label: 'Notifications', group: 'navigate', does: 'Open the notification center', keys: ['n', 'N'] },
  { id: 'info', label: 'Info', group: 'navigate', does: 'Show details for the focused item', keys: ['Info', 'F4', 'i', 'I'] },
  { id: 'channelUp', label: 'Channel +', group: 'navigate', does: 'Jump up a page of rows', keys: ['ChannelUp', 'PageUp'] },
  { id: 'channelDown', label: 'Channel −', group: 'navigate', does: 'Jump down a page of rows', keys: ['ChannelDown', 'PageDown'] },
  { id: 'playPause', label: 'Play/Pause', group: 'media', does: 'Play or pause', keys: ['MediaPlayPause', 'p', 'P'] },
  { id: 'play', label: 'Play', group: 'media', does: 'Play', keys: ['MediaPlay', 'Play'] },
  { id: 'pause', label: 'Pause', group: 'media', does: 'Pause', keys: ['MediaPause', 'Pause'] },
  { id: 'stop', label: 'Stop', group: 'media', does: 'Stop and close the player', keys: ['MediaStop'] },
  { id: 'fastForward', label: 'Fast forward', group: 'media', does: 'Skip forward 10 seconds', keys: ['MediaFastForward', ']'] },
  { id: 'rewind', label: 'Rewind', group: 'media', does: 'Skip back 10 seconds', keys: ['MediaRewind', '['] },
  { id: 'next', label: 'Next', group: 'media', does: 'Next item, scene, or track', keys: ['MediaTrackNext', '.', '>'] },
  { id: 'previous', label: 'Previous', group: 'media', does: 'Previous item, scene, or track', keys: ['MediaTrackPrevious', ',', '<'] },
  { id: 'volumeUp', label: 'Volume +', group: 'sound', does: 'Turn the volume up', keys: ['AudioVolumeUp', 'VolumeUp', '+', '='] },
  { id: 'volumeDown', label: 'Volume −', group: 'sound', does: 'Turn the volume down', keys: ['AudioVolumeDown', 'VolumeDown', '-', '_'] },
  { id: 'mute', label: 'Mute', group: 'sound', does: 'Mute or unmute', keys: ['AudioVolumeMute', 'VolumeMute', 'm', 'M'] },
  { id: 'brightnessUp', label: 'Brightness +', group: 'sound', does: 'Brighten the picture (Control OS only)', keys: ['MonBrightnessUp', 'BrightnessUp', '}'] },
  { id: 'brightnessDown', label: 'Brightness −', group: 'sound', does: 'Dim the picture (Control OS only)', keys: ['MonBrightnessDown', 'BrightnessDown', '{'] },
  { id: 'red', label: 'Red', group: 'color', does: 'Shortcut', keys: ['ColorF0Red', 'F6'] },
  { id: 'green', label: 'Green', group: 'color', does: 'Shortcut', keys: ['ColorF1Green', 'F7'] },
  { id: 'yellow', label: 'Yellow', group: 'color', does: 'Shortcut', keys: ['ColorF2Yellow', 'F8'] },
  { id: 'blue', label: 'Blue', group: 'color', does: 'Shortcut', keys: ['ColorF3Blue', 'F9'] },
  // 0.8.2
  { id: 'recent', label: 'Recent apps', group: 'navigate', does: 'Open the Quick App Switcher (or hold Home)', keys: ['AppSwitch', 'F10', 'r', 'R'] },
  { id: 'pip', label: 'Picture-in-picture', group: 'media', does: 'Shrink the playing video to a corner, or open its controls', keys: ['F5', 'w', 'W'] },
  // 0.8.5
  { id: 'overlay', label: 'Performance overlay', group: 'navigate', does: 'Show or hide the FPS and latency overlay (Game Mode)', keys: ['F12', 'g', 'G'] },
  { id: 'digit', label: '0–9', group: 'navigate', does: 'Start a search with that number', keys: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] },
];

// What each color key opens. Any app id works; an app that is not installed opens in the App Store.
export const defaultShortcuts = Object.freeze({ red: 'app-media', green: 'app-store', yellow: 'app-browser', blue: 'app-settings' });

// Keys a text field uses itself. While someone types, these stay with the field.
const editingKeys = new Set(['Home', 'End', 'Delete', 'Backspace', 'PageUp', 'PageDown']);
const keyPattern = /^.{1,32}$/u;
const maxKeysPerAction = 16;

export const actionIds = Object.freeze(defaults.map(({ id }) => id));

function clean(keys) {
  if (!Array.isArray(keys)) return null;
  const list = keys.filter((key) => typeof key === 'string' && keyPattern.test(key) && key !== 'Tab' && key !== 'Unidentified');
  return [...new Set(list)].slice(0, maxKeysPerAction);
}

// Builds a keymap from the defaults and an optional override shaped like configs/keymap.json:
//   { "version": 1, "name": "...", "actions": { "<id>": { "keys": [...], "addKeys": [...], "label": "..." } },
//     "shortcuts": { "red": "<app id>", ... } }
// A key named in an override belongs to that action only, even when a default gave it to another one.
export function createKeymap(override = null, source = 'default') {
  const actions = new Map(defaults.map((item) => [item.id, { ...item, keys: [...item.keys] }]));
  const problems = [];
  const changed = new Set();
  let shortcuts = { ...defaultShortcuts };
  let name = '';

  if (override !== null && (typeof override !== 'object' || Array.isArray(override))) {
    problems.push('The keymap file is not a JSON object.');
  } else if (override) {
    if (override.version !== undefined && override.version !== keymapVersion) problems.push(`Unsupported keymap version ${override.version}.`);
    if (typeof override.name === 'string') name = override.name.slice(0, 80);
    const entries = override.actions && typeof override.actions === 'object' ? Object.entries(override.actions) : [];
    for (const [id, value] of entries) {
      const action = actions.get(id);
      if (!action || !value || typeof value !== 'object') {
        problems.push(`Unknown action "${String(id).slice(0, 40)}".`);
        continue;
      }
      const keys = clean(value.keys);
      const extra = clean(value.addKeys);
      if (value.keys !== undefined && !keys) problems.push(`"${id}.keys" must be a list of key names.`);
      if (keys) action.keys = keys;
      if (extra) action.keys = [...new Set([...action.keys, ...extra])].slice(0, maxKeysPerAction);
      if (typeof value.label === 'string' && value.label.trim()) action.label = value.label.trim().slice(0, 40);
      if (keys || extra) changed.add(id);
    }
    if (override.shortcuts && typeof override.shortcuts === 'object') {
      for (const [color, app] of Object.entries(override.shortcuts)) {
        if (!['red', 'green', 'yellow', 'blue'].includes(color)) problems.push(`Unknown shortcut "${String(color).slice(0, 40)}".`);
        else if (typeof app === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(app)) shortcuts[color] = app;
        else if (app === null) delete shortcuts[color];
        else problems.push(`Shortcut "${color}" must be an app id.`);
      }
    }
  }

  // Defaults first, then the actions the override changed, so overridden keys win.
  const index = new Map();
  const ordered = [...actions.values()].sort((a, b) => Number(changed.has(a.id)) - Number(changed.has(b.id)));
  for (const action of ordered) {
    for (const key of action.keys) index.set(key, action.id);
  }
  for (const action of actions.values()) action.keys = action.keys.filter((key) => index.get(key) === action.id);
  shortcuts = Object.freeze(shortcuts);

  return {
    source,
    name,
    problems,
    shortcuts,
    custom: changed.size > 0 || source !== 'default',
    // The logical action for a keydown, or null. editingText leaves typing keys to the text field.
    actionFor(event, editingText = false) {
      const key = event?.key;
      if (typeof key !== 'string') return null;
      const id = index.get(key) ?? (key.length === 1 ? index.get(key.toLowerCase()) : undefined);
      if (!id) return null;
      // Everything typed stays in the field. (The remote still treats Backspace in an empty
      // search field as Back.)
      if (editingText && (key.length === 1 || editingKeys.has(key))) return null;
      return id;
    },
    keysFor: (id) => [...(actions.get(id)?.keys ?? [])],
    list: () => [...actions.values()].map((action) => ({ ...action, keys: [...action.keys] })),
  };
}

let active = createKeymap();
const listeners = new Set();

export function currentKeymap() {
  return active;
}

export function setKeymap(keymap) {
  active = keymap;
  for (const listener of listeners) listener(active);
}

export function onKeymapChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Where the override comes from:
// - On a Control OS device the session adds ?keymap=1 when a keymap file exists, and the launch bridge
//   serves it at GET /keymap (it reads $CONTROL_KEYMAP, /etc/control-os/keymap.json,
//   ~/.config/control-os/keymap.json, then configs/keymap.json in the installation).
// - Anywhere else, ?keymap=1 fetches ./configs/keymap.json next to the interface, and
//   ?keymap=<relative path>.json fetches that file from the same site.
// Without the keymap parameter nothing is fetched and the defaults apply.
export function keymapLocation(location = globalThis.location, bridge = null) {
  const value = new URLSearchParams(location?.search ?? '').get('keymap');
  if (!value) return null;
  if (value === '1') return bridge ? { url: bridge, kind: 'bridge' } : { url: './configs/keymap.json', kind: 'file' };
  if (/^(?!.*\.\.)(?!\/\/)[\w./-]{1,200}\.json$/.test(value)) return { url: value, kind: 'file' };
  return null;
}

export async function loadKeymap({ location = globalThis.location, bridge = null, timeout = 1500 } = {}) {
  const target = keymapLocation(location, bridge);
  if (!target) return active;
  try {
    const response = await fetch(target.url, { cache: 'no-store', signal: AbortSignal.timeout(timeout) });
    if (!response.ok) throw new Error(String(response.status));
    const body = await response.json();
    const override = target.kind === 'bridge' ? body?.keymap ?? null : body;
    const source = target.kind === 'bridge' ? body?.source ?? 'bridge' : target.url;
    if (target.kind === 'bridge' && body?.error) {
      const fallback = createKeymap(null);
      fallback.problems.push(`${source}: ${String(body.error).slice(0, 120)}. Using the default keys.`);
      setKeymap(fallback);
      return active;
    }
    if (override === null) return active;
    setKeymap(createKeymap(override, source));
  } catch {
    const fallback = createKeymap(null);
    fallback.problems.push(`Could not load the keymap from ${target.url}; using the default keys.`);
    setKeymap(fallback);
  }
  return active;
}

// How a key value reads on screen. Remote-only values (BrowserHome, MediaPlayPause, ColorF0Red, ...)
// are named by the button label instead, so the guide lists keyboard keys.
const keyNames = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', ' ': 'Space', ContextMenu: 'Menu', PageUp: 'Page Up', PageDown: 'Page Down' };
const keyboardKeys = /^(.|F\d{1,2}|Enter|Escape|Backspace|Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|ContextMenu|Pause|Insert|Delete)$/u;

export function keyLabel(key) {
  return keyNames[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

export function isKeyboardKey(key) {
  return keyboardKeys.test(key);
}

// The keyboard keys for one action, without case duplicates.
export function displayKeys(keys) {
  const seen = new Set();
  return keys.filter(isKeyboardKey).filter((key) => {
    const label = keyLabel(key);
    if (seen.has(label)) return false;
    seen.add(label);
    return true;
  }).map(keyLabel);
}
