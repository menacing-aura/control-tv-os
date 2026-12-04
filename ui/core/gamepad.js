// 0.8.5 Game controllers: any controller the browser sees (USB or Bluetooth, "standard" layout) moves around
// Control Room TV OS like the remote. A = OK, B = Back, X = Info, Y = Search, View/Select = Recent apps,
// Menu/Start = Menu, Guide = Home, the D-pad and left stick move, LB/RB jump a page. Settings › Game Mode
// turns it off, swaps A and B, and sets how far the stick must move.

export const padKey = 'control-os.gamepad.v1';
export const padDefaults = Object.freeze({ enabled: true, swapAB: false, deadzone: 0.5 });
export const deadzones = Object.freeze({ 0.7: 'Low', 0.5: 'Medium', 0.3: 'High' });

const buttonKeys = { 0: 'ok', 1: 'back', 2: 'info', 3: 'search', 4: 'channelUp', 5: 'channelDown', 8: 'recent', 9: 'menu',
  12: 'up', 13: 'down', 14: 'left', 15: 'right', 16: 'home' };
const repeating = new Set(['up', 'down', 'left', 'right', 'channelUp', 'channelDown']);

export function readPadSettings(storage = globalThis.localStorage) {
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(padKey) ?? '{}') ?? {}; } catch { saved = {}; }
  return {
    enabled: saved.enabled !== false,
    swapAB: saved.swapAB === true,
    deadzone: Object.hasOwn(deadzones, String(saved.deadzone)) ? Number(saved.deadzone) : padDefaults.deadzone,
  };
}

export function savePadSettings(patch, storage = globalThis.localStorage) {
  const next = { ...readPadSettings(storage), ...patch };
  try { storage?.setItem(padKey, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

// The remote keys a controller is holding right now, in a fixed order.
export function readPad(pad, settings = padDefaults) {
  const held = [];
  pad.buttons.forEach((button, index) => {
    if (!button?.pressed || !buttonKeys[index]) return;
    let key = buttonKeys[index];
    if (settings.swapAB && (index === 0 || index === 1)) key = index === 0 ? 'back' : 'ok';
    held.push(key);
  });
  const [x = 0, y = 0] = pad.axes ?? [];
  if (Math.abs(x) >= settings.deadzone || Math.abs(y) >= settings.deadzone) {
    if (Math.abs(x) > Math.abs(y)) held.push(x > 0 ? 'right' : 'left');
    else held.push(y > 0 ? 'down' : 'up');
  }
  return [...new Set(held)];
}

// Polls connected controllers each frame and calls press(key) on a new press, repeating directions held down.
export function createGamepad({ press, notify = () => {}, settings = readPadSettings }) {
  const state = new Map();
  let frame = 0;

  function poll(now) {
    frame = 0;
    const pads = [...(globalThis.navigator?.getGamepads?.() ?? [])].filter(Boolean);
    if (!pads.length) return;
    const options = settings();
    if (options.enabled && globalThis.document?.hasFocus?.() !== false) {
      for (const pad of pads) {
        const before = state.get(pad.index) ?? new Map();
        const after = new Map();
        for (const key of readPad(pad, options)) {
          const since = before.get(key);
          if (!since) { press(key); after.set(key, { at: now, last: now }); continue; }
          if (repeating.has(key) && now - since.at > 400 && now - since.last > 110) {
            press(key);
            since.last = now;
          }
          after.set(key, since);
        }
        state.set(pad.index, after);
      }
    }
    frame = requestAnimationFrame(poll);
  }

  function start() { if (!frame && globalThis.requestAnimationFrame) frame = requestAnimationFrame(poll); }

  globalThis.addEventListener?.('gamepadconnected', ({ gamepad }) => {
    notify('Controller connected', { detail: `${gamepad.id.replace(/\s*\(.*$/, '').slice(0, 60)} · A selects, B goes back`, icon: 'gamepad', key: 'gamepad' });
    start();
  });
  globalThis.addEventListener?.('gamepaddisconnected', ({ gamepad }) => {
    state.delete(gamepad.index);
    notify('Controller disconnected', { detail: gamepad.id.replace(/\s*\(.*$/, '').slice(0, 60), icon: 'gamepad', key: 'gamepad' });
  });
  return {
    start,
    pads: () => [...(globalThis.navigator?.getGamepads?.() ?? [])].filter(Boolean)
      .map((pad) => ({ index: pad.index, name: pad.id.replace(/\s*\(.*$/, '').slice(0, 60), held: readPad(pad, settings()), standard: pad.mapping === 'standard' })),
  };
}
