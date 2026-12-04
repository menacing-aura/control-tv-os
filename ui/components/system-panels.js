import { getApp, listApps } from '../core/app-registry.js';
import { currentKeymap, displayKeys } from '../core/keymap.js';
import { canExitSession } from '../core/launcher.js';
import { getStoreApp } from '../store/catalog.js';
import { inputs, settingsCategories } from '../scripts/catalog.js';
import { icon } from '../scripts/icons.js';
import { logoLockup, logoMark } from '../scripts/brand.js';
import { actionButton, actions, button, escapeHTML, panel } from './markup.js';
import { accents } from '../core/prefs.js';
import {
  accentGroup, backgroundGroup, bedtimePanel, brightnessGroup, folderPanel, kidsAppsPanel, moveToFolderPanel,
  newFolderPanel, notificationCenter, quickPanel, resolve, whatsNewPanel,
} from './v07-panels.js';
import {
  accessibilityExtras, extraLabels, homeScreenPanel, kidsTimeGroup, kidsTimeUpPanel, powerSavingPanel, remoteExtras, saverExtras, soundExtras,
} from './v074-panels.js';
import { wifiAvailable, wifiPanelBody } from './wifi-panel.js';

const controls = [
  { id: 'wifi', title: 'Wi-Fi', icon: 'wifi' },
  { id: 'bluetooth', title: 'Bluetooth', icon: 'bluetooth' },
  { id: 'audio', title: 'Audio', icon: 'audio' },
  { id: 'display', title: 'Display', icon: 'display' },
  { id: 'sleep', title: 'Sleep timer', icon: 'clock' },
  { id: 'inputs', title: 'Inputs', icon: 'input' },
  { id: 'settings', title: 'Settings', icon: 'settings' },
  { id: 'power', title: 'Power', icon: 'power' },
];

function selectedInput(state) {
  return state.selectedInput ?? state.settings.selectedInput;
}

function labelsFor(state) {
  const { settings, profile } = state;
  const source = inputs.find(({ id }) => id === selectedInput(state));
  const volume = settings.muted ? `Muted · ${settings.volume}%` : `${settings.volume}%`;
  const themes = { control: 'Control', midnight: 'Classic', dusk: 'Classic Dusk' };
  const modes = { standard: 'Standard', cinema: 'Cinema' };
  return {
    'control-wifi': wifiAvailable() ? 'Networks and connection' : `${settings.wifiEnabled ? 'On' : 'Off'} · Simulated`,
    'control-bluetooth': wifiAvailable() ? 'Devices and pairing' : `${settings.bluetoothEnabled ? 'On' : 'Off'} · Simulated`,
    'control-audio': volume,
    'control-display': `${themes[settings.theme]} · ${modes[settings.displayMode]}`,
    'control-sleep': state.sleepLabel || 'Off',
    'control-inputs': source ? `${source.title} · Simulated` : 'Choose a source',
    'control-settings': 'Open Settings',
    'control-power': 'Sleep, restart, or power off',
    network: `Browser connection is ${state.online ? 'online' : 'offline'}.`,
    volume,
    timer: state.sleepLabel ? `${state.sleepLabel}.` : 'Timer is off.',
    'profile-main': profile === 'main' ? 'Active · History saved' : 'History saved in this browser',
    'profile-guest': profile === 'guest' ? 'Active · Guest Mode' : 'Temporary activity',
    'profile-kids': profile === 'kids' ? 'Active · Kids' : 'Only apps a parent ticks',
    ...prefLabels(state),
    ...extraLabels(state),
    ...Object.fromEntries(inputs.map(({ id, meta }) => [
      `source-${id}`, source?.id === id ? 'Selected in preview' : meta,
    ])),
  };
}

const animationNames = { full: 'Full', reduced: 'Reduced', off: 'Off' };

// 0.7.0 labels: Quick settings, brightness, and Bedtime mode.
function prefLabels(state) {
  const prefs = state.prefs;
  if (!prefs) return {};
  const bed = prefs.bedtime;
  return {
    brightness: `${prefs.brightness}%`,
    'quick-animations': animationNames[state.settings.animations],
    'quick-sleep': state.sleepLabel || 'Off',
    'quick-accent': accents[prefs.accent].label,
    'quick-eggs': state.settings.easterEggs ? 'On' : 'Off',
    'quick-network': state.online ? 'Online · open details' : 'Offline · open details',
    'quick-bedtime': bed.enabled ? `${bed.start}–${bed.end}${state.bedtimeActive ? ' · now' : ''}` : 'Off',
    'bedtime-start': bed.start,
    'bedtime-end': bed.end,
    'bedtime-status': !bed.enabled ? 'Bedtime mode is off.'
      : state.bedtimeActive ? `Active now, until ${bed.end}.` : `Next starts at ${bed.start}.`,
  };
}

function boundText(values, key, classes = '') {
  return `<span class="${classes}" data-system-value="${key}">${escapeHTML(values[key])}</span>`;
}

function isPressed(state, key) {
  const [name, value] = key.split(':');
  if (name.startsWith('pref.')) return String(resolve(state.prefs, name.slice(5))) === value;
  if (name === 'profile') return state.profile === value;
  if (name === 'input') return selectedInput(state) === value;
  return value === undefined ? state.settings[name] === true : state.settings[name] === value;
}

function pressed(state, key) {
  return `data-system-pressed="${key}" aria-pressed="${isPressed(state, key)}"`;
}

function detail(title, glyph, body, options = {}) {
  const kind = options.kind ? `system-panel ${options.kind}` : 'system-panel';
  return panel(title, body, { ...options, glyph, kind });
}

function twoColumns(items, render) {
  const rows = [];
  for (let index = 0; index < items.length; index += 2) {
    rows.push(`<div class="quick-panel-row" data-focus-row>${items.slice(index, index + 2).map(render).join('')}</div>`);
  }
  return `<div class="quick-panel-grid">${rows.join('')}</div>`;
}

function center(values) {
  return detail('Control Center', 'quick', twoColumns(controls, ({ id, title, icon: glyph }) => button(
    'control', id, `${icon(glyph)}
      <span><strong class="card-title">${title}</strong>${boundText(values, `control-${id}`, 'card-meta')}</span>`,
    'quick-card', id === 'wifi' ? 'data-initial-focus' : '',
  )), { kind: 'quick-panel system-center' });
}

function account(state, values) {
  return detail('Profiles', 'profile', twoColumns([
    { id: 'main', title: 'Main Profile' },
    { id: 'guest', title: 'Guest' },
    { id: 'kids', title: 'Kids' },
  ], ({ id, title }) => button(
    'profile-select', id, `${icon('profile', 'setting-icon')}
      <span><strong class="card-title">${title}</strong>${boundText(values, `profile-${id}`, 'card-meta')}</span>`,
    'setting-card system-profile', `${pressed(state, `profile:${id}`)} ${state.profile === id ? 'data-initial-focus' : ''}`,
  )) + (state.profile === 'kids' ? '' : actions(actionButton('kids-apps', 'edit', 'Choose Kids apps', 'kids')))
    + '<p class="panel-note">Guest activity clears when the session ends or the preview reloads. Kids apps and leaving Kids need the parental PIN.</p>',
  { width: 'wide-panel' });
}

function toggle(state, key, title, glyph) {
  return actionButton('setting-toggle', key, title, glyph, false, pressed(state, key));
}

function choice(state, field, value, title) {
  const key = `${field}:${value}`;
  return actionButton('setting-choice', key, title, '', false, pressed(state, key));
}

function optionGroup(title, ...buttons) {
  return `<section class="system-option-group" aria-label="${title}">
    <h3>${title}</h3>${actions(...buttons)}
  </section>`;
}

function volumeControls(state, values, focusVolume = false) {
  return `<div class="system-level">
    <strong>Media volume</strong>
    ${boundText(values, 'volume', 'volume-readout')}
    <meter min="0" max="100" value="${state.settings.volume}" aria-label="Media volume" data-system-meter></meter>
  </div>
  ${actions(
    actionButton('adjust-volume', '-10', 'Volume −', '', false, 'aria-label="Volume down"'),
    actionButton('adjust-volume', '10', 'Volume +', '', false,
      `aria-label="Volume up" ${focusVolume ? 'data-initial-focus' : ''}`),
    toggle(state, 'muted', 'Mute', 'audio'),
  )}`;
}

function audio(state, values) {
  return detail('Audio', 'audio', volumeControls(state, values, true));
}

// Animations: Full, Reduced (fades only, no moving background), or Off. Reduced motion and the
// system's reduced-motion preference also limit Full to Reduced.
function animationGroup(state) {
  return optionGroup('Animations', choice(state, 'animations', 'full', 'Full'),
    choice(state, 'animations', 'reduced', 'Reduced'), choice(state, 'animations', 'off', 'Off'));
}

function display(state, values, includeAudio) {
  return detail(includeAudio ? 'Display & Sound' : 'Display', 'display',
    optionGroup('Theme', choice(state, 'theme', 'control', 'Control'), choice(state, 'theme', 'midnight', 'Classic'), choice(state, 'theme', 'dusk', 'Classic Dusk'))
    + optionGroup('Display mode', choice(state, 'displayMode', 'standard', 'Standard'), choice(state, 'displayMode', 'cinema', 'Cinema'))
    + animationGroup(state)
    + (state.prefs ? accentGroup(state) + backgroundGroup(state) + brightnessGroup(state) : '')
    + (includeAudio ? volumeControls(state, values) : '')
    + (includeAudio && state.prefs ? soundExtras(state) : ''), { width: 'guide-panel', kind: 'display-panel' });
}

function wireless(id, state, values) {
  const wifi = id === 'network';
  // On a Control Room TV OS device the launch bridge manages real Wi-Fi (ui/components/wifi-panel.js).
  if (wifi && wifiAvailable()) return detail('Wi-Fi', 'wifi', wifiPanelBody(), { width: 'guide-panel', kind: 'wifi-panel' });
  return detail(wifi ? 'Network' : 'Bluetooth', wifi ? 'wifi' : 'bluetooth', `
    <p class="panel-copy">${wifi
      ? 'Wi-Fi is a simulated preference. The browser connection is reported separately.'
      : 'Bluetooth is a simulated preference that sets the indicator in Control Room TV OS.'}</p>
    ${wifi ? `<p class="panel-note">${boundText(values, 'network')}</p>` : ''}
    ${actions(wifi ? toggle(state, 'wifiEnabled', 'Wi-Fi', 'wifi')
      : toggle(state, 'bluetoothEnabled', 'Bluetooth', 'bluetooth'))}`);
}

const guideColors = { red: '#ff6b6b', green: '#7ee081', yellow: '#f5d76e', blue: '#6fa8ff' };

// The Remote guide: every remote button, the keyboard keys that do the same, and what it does.
// It reads the active keymap, so a TV maker's remapping shows here too.
function guideEntries(keymap) {
  const all = keymap.list();
  const arrows = all.filter(({ id }) => ['up', 'down', 'left', 'right'].includes(id));
  const entries = [{
    id: 'arrows', label: 'Arrows', does: 'Move focus',
    keys: arrows.every(({ keys }) => keys.length === 1 && keys[0].startsWith('Arrow')) ? ['↑ ↓ ← →']
      : arrows.flatMap(({ keys }) => displayKeys(keys)),
  }];
  for (const action of all) {
    if (arrows.includes(action)) continue;
    let does = action.does;
    if (action.group === 'color') {
      const target = keymap.shortcuts[action.id];
      const app = target && (getApp(target) ?? getStoreApp(target));
      does = app ? `Opens ${app.name}` : 'Not set';
    }
    const keys = action.id === 'digit' ? ['0–9'] : displayKeys(action.keys);
    entries.push({ id: action.id, label: action.label, does, keys, color: guideColors[action.id] });
  }
  return entries;
}

function remoteGuide() {
  const keymap = currentKeymap();
  const entries = guideEntries(keymap);
  const items = entries.map(({ id, label, does, keys, color }) => `<li class="guide-item" data-guide-action="${id}">
      <span class="guide-button"${color ? ` style="--guide-color:${color}"` : ''}>${color ? '<i aria-hidden="true"></i>' : ''}${escapeHTML(label)}</span>
      <span class="guide-keys">${keys.length ? keys.slice(0, 3).map((key) => `<kbd>${escapeHTML(key)}</kbd>`).join('')
        : '<span class="guide-remote-only">Remote button</span>'}</span>
      <span class="guide-does">${escapeHTML(does)}</span>
    </li>`).join('');
  const source = keymap.custom
    ? `Keymap: ${escapeHTML(keymap.name || 'Custom')} · ${escapeHTML(keymap.source)}`
    : 'Default keymap. TV makers can remap buttons with configs/keymap.json (see docs/REMOTE.md).';
  const problems = keymap.problems.length
    ? `<p class="panel-note guide-problems" role="status">${keymap.problems.slice(0, 3).map(escapeHTML).join(' ')}</p>` : '';
  return detail('Remote guide', 'remote', `
    <p class="panel-copy guide-intro">Press <kbd>Home</kbd> or <kbd>H</kbd> on any screen to come back to the start. Keyboard keys are listed next to each button.</p>
    <ul class="remote-guide" aria-label="Remote buttons">${items}</ul>
    <p class="panel-note guide-source" data-keymap-source>${source}</p>${problems}
    ${actions(actionButton('close', 'done', 'Done', 'check', true, 'data-initial-focus'),
      actionButton('control', 'settings', 'All settings', 'settings'))}`, { width: 'guide-panel', kind: 'guide' });
}

function settings(id, state, values) {
  if (id === 'controllers' || id === 'remote-guide') return remoteGuide();
  if (id === 'network' || id === 'bluetooth') return wireless(id, state, values);
  if (id === 'display' || id === 'display-sound') return display(state, values, id === 'display-sound');

  if (id === 'accessibility') {
    return detail('Accessibility', 'accessibility', `
      <p class="panel-copy">Apply text, motion, and contrast preferences across the preview.</p>
      ${actions(toggle(state, 'largeText', 'Larger text', ''),
        toggle(state, 'reducedMotion', 'Reduced motion', ''),
        toggle(state, 'highContrast', 'High contrast', ''))}
      ${state.prefs ? accessibilityExtras(state) : ''}
      ${animationGroup(state)}
      ${actions(actionButton('setting', 'hub:accessibility-center', 'Accessibility Center: captions, text size, voice', 'accessibility'))}`, { width: 'guide-panel' });
  }
  if (id === 'bedtime') return bedtimePanel(state);
  if (id === 'remote') {
    return detail('Remote', 'cursor', `
      <p class="panel-copy">Web pages you open from Control Room TV OS, such as Conake and the Browser app, show a cursor. Arrows move it and speed up while held, <kbd>OK</kbd> clicks, and holding <kbd>OK</kbd> switches to Scroll mode, where the arrows scroll the page. Press <kbd>OK</kbd> or <kbd>Back</kbd> to leave Scroll mode. On sites that use the arrow keys themselves, such as video players, press <kbd>Menu</kbd> or <kbd>C</kbd> to turn the cursor off and on. With the on-screen keyboard on, pressing <kbd>OK</kbd> on a text field opens a TV keyboard: arrows pick a key, <kbd>OK</kbd> types it, and <kbd>Back</kbd> closes it. Typing on a real keyboard hides it.</p>
      ${actions(toggle(state, 'cursorEnabled', 'Cursor on web pages', 'cursor'), toggle(state, 'cursorKeyboard', 'On-screen keyboard', 'keyboard'))}
      ${optionGroup('Cursor speed', choice(state, 'cursorSpeed', 'slow', 'Slow'), choice(state, 'cursorSpeed', 'normal', 'Normal'),
        choice(state, 'cursorSpeed', 'fast', 'Fast'))}
      ${optionGroup('Hold OK to scroll', choice(state, 'cursorHold', '400', '0.4 s'), choice(state, 'cursorHold', '600', '0.6 s'),
        choice(state, 'cursorHold', '800', '0.8 s'), choice(state, 'cursorHold', '1000', '1 s'))}
      ${state.prefs ? remoteExtras(state) : ''}
      <p class="panel-note">The cursor follows Animations (${escapeHTML({ full: 'Full', reduced: 'Reduced', off: 'Off' }[state.settings.animations])}): Off scrolls a step at a time. Changes apply to the next page you open.</p>
      ${actions(actionButton('cursor-try', 'try', 'Try the cursor', 'cursor', true, 'data-initial-focus'),
        actionButton('close', 'done', 'Done', 'check'))}`,
    { width: 'guide-panel' });
  }
  if (id === 'home-screen' && state.prefs) return homeScreenPanel(state);
  if (id === 'power-saving' && state.prefs) return powerSavingPanel(state);
  if (id === 'screensaver') {
    return detail('Screensaver', 'robot', `
      <p class="panel-copy">After a while with no remote presses, the robot core drifts across the screen with the clock, so a still picture never sits on the panel. Any button wakes it. With animations Reduced or Off it stays still.</p>
      ${optionGroup('Start after', choice(state, 'screensaver', 'off', 'Off'), choice(state, 'screensaver', '2', '2 min'),
        choice(state, 'screensaver', '5', '5 min'), choice(state, 'screensaver', '10', '10 min'))}
      ${state.prefs ? saverExtras(state) : ''}
      ${actions(actionButton('screensaver-preview', 'preview', 'Preview', 'robot'), actionButton('close', 'done', 'Done', 'check'))}`,
    { width: 'wide-panel' });
  }
  if (id === 'about') {
    return detail('About Control Room TV OS', 'info', `
      <div class="about"><span class="about-logo" role="img" aria-label="Control Room TV OS by Conake Studio">${logoLockup()}</span>
        <strong>Control Room TV OS</strong><p>by Conake Studios</p><p>Version 0.8.5 Development Preview</p>
        <p class="about-credit">© 2026 Conake Studios. All rights reserved.</p>
        <p class="about-credit">Control Room TV OS design by Conake Studio</p>
      </div>
      ${actions(actionButton('whats-new', '0.8.5', "What's New", 'sparkle', true, 'data-initial-focus'), actionButton('close', 'done', 'Done', 'check'))}`);
  }

  const item = settingsCategories.find(({ id: key }) => key === id);
  if (!item) return detail('Settings', 'settings', actions(actionButton('section', 'settings', 'Open Settings', 'chevron-right')));

  const help = {
    'app-management': {
      message: 'The launcher lists the apps included with Control Room TV OS and apps you install from the App Store.',
      buttons: [actionButton('section', 'apps', 'Browse apps', 'apps'), actionButton('app', 'app-store', 'Open App Store', 'store')],
    },
    storage: {
      message: 'Media you choose stays on your device. Imported files remain available during this session.',
      buttons: [actionButton('app', 'app-files', 'Open Files', 'folder')],
    },
    privacy: {
      message: 'Main Profile activity is saved in this browser. Guest activity resets with the session. Clear recently used empties the Continue row on Home: recent apps, titles in progress, and resume positions. Favorites stay pinned.',
      buttons: [actionButton('clear-recent', 'recent', 'Clear recently used', 'trash', true), actionButton('profile', 'profile', 'Open profiles', 'profile')],
    },
    system: {
      message: 'The clock follows your device’s local time. Easter eggs adds a few small surprises, such as asking Calculator or Search what 9 + 10 is.',
      buttons: [toggle(state, 'easterEggs', 'Easter eggs', 'robot'), actionButton('control', 'sleep', 'Sleep timer', 'clock'), actionButton('control', 'power', 'Power', 'power')],
    },
  }[id];
  return detail(item.title, item.icon, `<p class="panel-copy">${help?.message ?? item.description}</p>
    ${actions(...(help?.buttons ?? []), actionButton('close', 'done', 'Done', 'check'))}`);
}

function sleep(values) {
  return detail('Sleep timer', 'clock', `<p class="panel-copy">The preview enters standby when the timer ends.</p>
    <p class="panel-note">${boundText(values, 'timer')}</p>
    ${actions(...[15, 30, 60, 120].map((minutes) => actionButton('set-sleep', minutes, minutes === 120 ? '2 hours' : `${minutes} min`, 'clock')))}
    ${actions(actionButton('set-sleep', 'extend', 'Add 15 min', 'clock'), actionButton('set-sleep', 'off', 'Turn off', 'close'))}
    <p class="panel-note">A notification appears one minute before standby.</p>`, { width: 'wide-panel' });
}

function power() {
  const session = canExitSession();
  const copy = session
    ? 'Sleep, restart, and power off affect Control Room TV OS only. Exit Control Room TV OS closes it.'
    : 'These actions affect this preview session only.';
  return detail('Power', 'power', `<p class="panel-copy">${copy}</p>
    ${actions(
      actionButton('power-action', 'sleep', 'Sleep', 'clock', true),
      actionButton('power-action', 'restart', 'Restart', ''),
      actionButton('power-action', 'off', 'Power off', 'power'),
      ...(session ? [] : [actionButton('close', 'cancel', 'Cancel')]),
    )}
    ${session ? actions(actionButton('power-action', 'exit', 'Exit Control Room TV OS', ''), actionButton('close', 'cancel', 'Cancel')) : ''}`,
  { width: 'wide-panel' });
}

function standby(id) {
  const off = id === 'off';
  return `<section class="panel standby-panel" role="dialog" aria-modal="true" aria-labelledby="panel-title">
    <span class="brand-mark standby-mark">${logoMark()}</span>
    <h2 id="panel-title">${off ? 'Powered off' : 'Standby'}</h2>
    <p>${off ? 'Control Room TV OS is powered off in this preview.' : 'The preview is sleeping.'} Press Enter or Back to ${off ? 'turn it on' : 'wake it'}.</p>
    ${actions(actionButton('close', 'wake', off ? 'Turn on' : 'Wake', 'power', true))}
  </section>`;
}

function sourcePicker(state, values) {
  return detail('Inputs', 'input', `<p class="panel-note">Source selection is simulated.</p>
    ${twoColumns(inputs, (item) => button('input', item.id, `
      <span class="input-icon">${icon(item.icon)}</span>
      <span><strong class="card-title">${item.title}</strong>${boundText(values, `source-${item.id}`, 'card-meta')}</span>
      ${icon('chevron-right', 'card-end')}`, 'input-card system-source',
      `${pressed(state, `input:${item.id}`)} ${item.id === (selectedInput(state) ?? inputs[0].id) ? 'data-initial-focus' : ''}`,
    ))}`, { width: 'wide-panel' });
}

function sourceConfirmation(id, state, values) {
  const item = inputs.find((source) => source.id === id);
  if (!item) return sourcePicker(state, values);
  return detail(item.title, item.icon, `<p class="panel-copy">${item.description}</p>
    <p class="panel-note">Source selection is simulated.</p>
    ${actions(actionButton('select-input', id, 'Select input', 'check', true),
      actionButton('close', 'cancel', 'Cancel'))}`);
}

const pinCopy = {
  unlock: ['Enter PIN', 'This app is locked by parental controls.'],
  settings: ['Enter PIN', 'Enter the parental controls PIN to change its settings.'],
  create: ['Choose a PIN', 'Choose a 4-digit PIN. You will need it to open locked apps.'],
  confirm: ['Confirm PIN', 'Enter the same 4 digits again.'],
};

// The PIN pad: number keys on the remote type digits, or use the on-screen pad.
function pinPad(mode, state) {
  const [title, copy] = pinCopy[mode] ?? pinCopy.unlock;
  const target = mode === 'unlock' && state.pinTarget ? `<p class="pin-target">${icon('lock')}<span>${escapeHTML(state.pinTarget)}</span></p>` : '';
  const key = (id, label, extra = '') => button('pin-key', id, label, `pin-key${extra}`, id === '5' ? 'data-initial-focus' : '');
  const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']].map((row) =>
    `<div class="pin-row" data-focus-row>${row.map((digit) => key(digit, digit)).join('')}</div>`).join('');
  return detail(title, 'lock', `${target}
    <p class="panel-copy pin-copy">${copy}</p>
    <div class="pin-dots" data-pin-dots aria-label="0 of 4 digits entered" role="img">${'<span></span>'.repeat(4)}</div>
    <p class="pin-error" data-pin-error role="alert"></p>
    <div class="pin-pad">${rows}
      <div class="pin-row" data-focus-row>${key('clear', 'Clear', ' pin-key-text')}${key('0', '0')}${key('delete', `${icon('back')}<span class="sr-only">Delete</span>`, ' pin-key-text')}</div>
    </div>
    <p class="panel-note pin-note">Number buttons on the remote type the PIN too.</p>`, { kind: 'pin-panel' });
}

function lockToggle(id, title, glyph, on) {
  return actionButton('parental-toggle', id, title, glyph, false, `aria-pressed="${on}"`);
}

function parentalPanel(state) {
  const config = state.parental;
  const note = '<p class="panel-note parental-note">This is a convenience lock to keep casual hands out. It is not security: the PIN is kept in this browser, so anyone with access to the device’s files or site data can remove it.</p>';
  if (!config.hash) {
    return detail('Parental controls', 'lock', `
      <p class="panel-copy">Set a 4-digit PIN, then choose which apps need it. The App Store and Terminal are locked by default. Once you enter the PIN, locked apps stay open until you press Home or the TV goes to standby.</p>
      ${actions(actionButton('parental-setup', 'create', 'Set up a PIN', 'lock', true, 'data-initial-focus'), actionButton('close', 'done', 'Not now'))}
      ${note}`, { width: 'wide-panel' });
  }
  const lockable = listApps().filter(({ id }) => !['app-settings', 'app-store', 'store-terminal'].includes(id));
  const rows = [];
  for (let index = 0; index < lockable.length; index += 4) {
    rows.push(`<div class="action-row parental-apps" data-focus-row>${lockable.slice(index, index + 4)
      .map((app) => lockToggle(app.id, app.name, app.icon, config.apps.includes(app.id))).join('')}</div>`);
  }
  return detail('Parental controls', 'lock', `
    <p class="panel-copy">Locked apps ask for the PIN. Entering it unlocks them until you press Home or the TV goes to standby.</p>
    <section class="system-option-group" aria-label="Always ask for the PIN"><h3>System</h3>
      <div class="action-row" data-focus-row>${lockToggle('store', 'App Store', 'store', config.store)}${lockToggle('terminal', 'Terminal', 'terminal', config.terminal)}</div>
    </section>
    <section class="system-option-group" aria-label="Lock apps"><h3>Apps</h3>
      <div class="parental-grid">${rows.join('')}</div>
    </section>
    ${kidsTimeGroup(state)}
    ${actions(actionButton('hub-open', 'parental-plus', 'Ratings & viewing hours', 'clock', false))}
    ${actions(actionButton('parental-change', 'change', 'Change PIN', 'refresh'), actionButton('parental-off', 'off', 'Turn off', 'close'),
      actionButton('close', 'done', 'Done', 'check', true))}
    ${note}`, { width: 'guide-panel', kind: 'parental-panel' });
}

// Menu on a tile: Open, Pin or Unpin, and Move left or right in Favorites.
function tileOptions(id, state) {
  const tile = state.tile;
  if (!tile) return detail('Options', 'apps', actions(actionButton('close', 'done', 'Done', 'check', true)));
  const pinned = state.activity.pinned;
  const index = pinned.indexOf(id);
  const name = tile.item.name ?? tile.item.title;
  const disabled = (off) => (off ? 'disabled aria-disabled="true"' : '');
  return detail(name, tile.kind === 'app' ? tile.item.icon : 'media', `
    <p class="panel-copy">${escapeHTML(tile.kind === 'app' ? tile.item.description ?? '' : tile.item.meta ?? '')}</p>
    ${actions(
      actionButton('tile-open', id, 'Open', 'play', true, 'data-initial-focus'),
      actionButton('pin-toggle', id, index >= 0 ? 'Unpin from Home' : 'Pin to Home', 'pin', false, `aria-pressed="${index >= 0}"`),
    )}
    ${tile.kind === 'app' && state.profile !== 'kids' && state.prefs ? actions(
      actionButton('folder-pick', id, 'Move to folder', 'folder'),
    ) : ''}
    ${index >= 0 ? actions(
      actionButton('pin-move', `left:${id}`, 'Move left', 'chevron-left', false, disabled(index === 0)),
      actionButton('pin-move', `right:${id}`, 'Move right', 'chevron-right', false, disabled(index === pinned.length - 1)),
    ) : ''}
    <p class="panel-note">${index >= 0 ? `Position ${index + 1} of ${pinned.length} in Favorites.` : 'Pinned tiles appear in Favorites on Home.'}</p>`);
}

export function renderSystemPanel(entry, state) {
  const values = labelsFor(state);
  const { type, id } = entry;
  const render = {
    quick: () => (state.prefs ? quickPanel(state, values) : center(values)),
    notifications: () => notificationCenter(state.notifications ?? []),
    folder: () => folderPanel(state.prefs.folders.find(({ id: folderId }) => folderId === id)),
    'folder-new': () => newFolderPanel(state.prefs),
    'folder-move': () => moveToFolderPanel(id, state.prefs),
    'kids-apps': () => kidsAppsPanel(state.kidsApps ?? [], state.allApps),
    'whats-new': whatsNewPanel,
    'kids-timeup': kidsTimeUpPanel,
    profile: () => account(state, values),
    setting: () => settings(id, state, values),
    sleep: () => sleep(values),
    power,
    standby: () => standby(id),
    input: () => sourceConfirmation(id, state, values),
    'input-switcher': () => sourcePicker(state, values),
    control: () => id === 'display' ? display(state, values, false) : audio(state, values),
    pin: () => pinPad(id, state),
    parental: () => parentalPanel(state),
    tile: () => tileOptions(id, state),
  }[type];
  return render?.();
}

export function syncSystemPanel(panelNode, _entry, state) {
  if (!panelNode) return;
  const values = labelsFor(state);

  for (const label of panelNode.querySelectorAll('[data-system-value]')) {
    const value = values[label.dataset.systemValue];
    if (label.textContent !== value) label.textContent = value;
  }
  for (const control of panelNode.querySelectorAll('[data-system-pressed]')) {
    const value = String(isPressed(state, control.dataset.systemPressed));
    if (control.getAttribute('aria-pressed') !== value) control.setAttribute('aria-pressed', value);
  }
  for (const meter of panelNode.querySelectorAll('[data-system-meter]')) {
    if (meter.value !== state.settings.volume) meter.value = state.settings.volume;
  }
  for (const meter of panelNode.querySelectorAll('[data-pref-meter]')) {
    const value = state.prefs?.[meter.dataset.prefMeter];
    if (Number.isFinite(value) && meter.value !== value) meter.value = value;
  }
}
