import { actionButton, button, escapeHTML } from '../../components/markup.js';
import { listApps } from '../../core/app-registry.js';
import { hasBridge, openTerminal } from '../../core/launcher.js';
import { icon } from '../../scripts/icons.js';
import { renderKeyboard } from '../../scripts/views.js';
import { appendKey } from '../../apps/utility.js';

// Terminal. On a Control OS device the launch bridge opens the system's own terminal emulator full
// screen (POST /terminal, a fixed action: the interface never sends a command). Everywhere else, and
// whenever someone chooses it, Control Shell runs instead: a small sandboxed shell drawn in the
// interface that only knows its own commands and never touches the real system.

const promptText = 'control@tv:~$';
const scrollbackLimit = 200;
const historyLimit = 50;
const keyboardRows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM', '-_./~'];

// Kept for the page's lifetime, so the screen is still there after opening an app and coming Back.
let scrollback = [];

const deviceCopy = {
  opening: { label: 'Opening', title: 'Opening Terminal…', note: 'Starting the terminal on this device.' },
  native: { label: 'Open', title: 'Terminal is on screen', note: 'Type exit, or press Home on the remote, to come back to Control OS.' },
  unavailable: { label: 'Not available', title: 'No terminal on this device', note: 'This device has no terminal emulator, or its maker turned it off. Control Shell still works.' },
};

const commands = {
  help: 'List the commands',
  ls: 'List installed apps (ls -l for details)',
  apps: 'Installed apps with their category',
  open: 'Open an app by name, for example: open weather',
  about: 'Control OS and device details',
  date: 'Today’s date and time',
  echo: 'Print some text',
  whoami: 'The active profile',
  history: 'Commands you ran',
  uname: 'System name (uname -a for everything)',
  settings: 'Open Settings',
  home: 'Go to the start screen',
  clear: 'Clear the screen',
  exit: 'Leave Control Shell',
};
const aliases = { neofetch: 'about', '?': 'help', cls: 'clear', quit: 'exit', logout: 'exit' };
const refused = new Set(['sudo', 'su', 'rm', 'cd', 'cat', 'sh', 'bash', 'zsh', 'apt', 'curl', 'wget', 'ssh', 'nano', 'vim', 'vi',
  'kill', 'reboot', 'shutdown', 'chmod', 'chown', 'mv', 'cp', 'mkdir', 'python', 'python3', 'node']);

function version() {
  const el = document.querySelector('.version');
  return el?.dataset.version || el?.textContent.match(/\d+\.\d+\.\d+/)?.[0] || 'Unknown';
}

function slug(text) {
  return String(text).toLowerCase().replace(/\+/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function motionLevel() {
  return document.documentElement.dataset.motion || 'full';
}

function lineMarkup({ kind, text }, fresh = false) {
  const body = kind === 'cmd' && text.startsWith(promptText)
    ? `<span class="terminal-prompt">${promptText}</span>${escapeHTML(text.slice(promptText.length))}`
    : escapeHTML(text);
  return `<div class="terminal-out terminal-${kind}${fresh ? ' is-new' : ''}">${body}</div>`;
}

function shellMarkup() {
  return `<div class="terminal-window" data-terminal-window>
      <div class="terminal-bar" aria-hidden="true">
        <span class="terminal-dots"><i></i><i></i><i></i></span>
        <span class="terminal-bar-title">control@tv: ~ · Control Shell</span>
        <span class="terminal-badge">Sandbox</span>
      </div>
      <div class="terminal-screen" data-terminal-screen>
        <div class="terminal-log" role="log" aria-live="polite" aria-label="Control Shell output" data-terminal-log>
          ${scrollback.map((line) => lineMarkup(line)).join('')}
        </div>
        <form class="terminal-line" data-terminal-form data-focus-row autocomplete="off">
          <label for="terminal-input" class="terminal-prompt">${promptText}</label>
          <input id="terminal-input" class="terminal-input" type="text" maxlength="240" autocomplete="off"
            autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-describedby="terminal-help"
            data-focus data-empty-back data-initial-focus>
        </form>
      </div>
    </div>
    <div class="action-row" data-focus-row>
      ${actionButton('terminal-run', 'run', 'Run', 'chevron-right', true)}
      ${actionButton('terminal-complete', 'tab', 'Complete', 'apps')}
      ${button('terminal-keyboard', 'toggle', icon('keyboard'), 'icon-button',
        'aria-label="On-screen keyboard" title="On-screen keyboard" aria-expanded="false" aria-controls="terminal-keyboard"')}
      ${actionButton('terminal-clear', 'clear', 'Clear', 'trash')}
    </div>
    <div id="terminal-keyboard" class="search-keyboard terminal-keyboard" aria-label="On-screen keyboard" hidden>
      ${renderKeyboard('terminal-key', 'terminal-keyboard', keyboardRows)}
    </div>
    <p class="panel-note" id="terminal-help">Control Shell is a sandbox: it runs only its own commands and never touches
      the system. Type <b>help</b> to start. Up and Down recall commands, Tab completes, Esc clears the line,
      and Back on an empty line leaves. No keyboard? Use the on-screen keyboard.</p>`;
}

function deviceMarkup(app) {
  const text = deviceCopy.opening;
  return `<div class="streaming-app terminal-device" data-stream-state="opening" aria-busy="true">
      <div class="streaming-stage ${app.artwork ?? 'art-night'}">
        <span class="streaming-tile" aria-hidden="true">${icon(app.icon)}</span>
        <div class="streaming-copy" role="status">
          <p class="hero-label"><span></span> <b data-term-label>${text.label}</b></p>
          <h2 class="streaming-title" data-term-title>${text.title}</h2>
          <p class="panel-note" data-term-note>${text.note}</p>
          <span class="streaming-progress" aria-hidden="true"><span></span></span>
        </div>
      </div>
      <p class="terminal-keyboard-note">${icon('keyboard')}<span><b>Terminal needs a keyboard.</b> Connect a USB or
        Bluetooth keyboard before you open it. With only a remote, choose Control Shell, which has an on-screen keyboard.</span></p>
      <div class="action-row" data-focus-row>
        ${actionButton('close', 'terminal-back', 'Back', 'back', false, 'data-term-back')}
        ${actionButton('terminal-open', 'open', 'Open again', 'chevron-right', true, 'data-term-open disabled')}
        ${actionButton('terminal-shell', 'shell', 'Control Shell', 'apps', false, 'data-initial-focus')}
      </div>
    </div>`;
}

// On a device every open tries the system terminal first; elsewhere Control Shell opens.
export function render({ app }) {
  const mode = hasBridge() ? 'native' : 'shell';
  return `<section class="utility-panel store-panel terminal-app tone-${app.tone}" aria-label="Terminal" data-terminal-mode="${mode}">
    <div class="terminal-host" data-terminal-host>${mode === 'native' ? deviceMarkup(app) : shellMarkup()}</div>
  </section>`;
}

export function mount({ app, root, on, focus, load, save, notify, store, signal, openApp, goHome, exit }) {
  const host = root.querySelector('[data-terminal-host]');
  const section = root.querySelector('.terminal-app');
  let history = Array.isArray(load().history) ? load().history.filter((item) => typeof item === 'string') : [];
  let browse = -1; // Position while recalling history with Up and Down; -1 is the line being typed.
  let draft = '';
  let launching = false;

  // ── On a Control OS device: the system terminal ───────────────────────────────────────────
  function showDevice(state) {
    const panel = host.querySelector('.terminal-device');
    if (!panel) return;
    const text = deviceCopy[state];
    panel.dataset.streamState = state === 'unavailable' ? 'blocked' : state;
    panel.setAttribute('aria-busy', String(state === 'opening'));
    panel.querySelector('[data-term-label]').textContent = text.label;
    panel.querySelector('[data-term-title]').textContent = text.title;
    panel.querySelector('[data-term-note]').textContent = text.note;
    const open = panel.querySelector('[data-term-open]');
    open.disabled = state === 'opening' || state === 'unavailable';
    if (state === 'unavailable') focus(panel.querySelector('[data-action="terminal-shell"]'));
  }

  function launch() {
    if (launching) return;
    launching = true;
    showDevice('opening');
    void openTerminal({ signal }).then((result) => {
      launching = false;
      if (signal.aborted || result === 'aborted') return;
      if (result === 'native') showDevice('native');
      else {
        showDevice('unavailable');
        notify('Terminal not available', { detail: 'Control Shell still works.', icon: 'terminal', key: 'terminal' });
      }
    });
  }

  // ── Control Shell ──────────────────────────────────────────────────────────────────────────
  const input = () => host.querySelector('#terminal-input');
  const log = () => host.querySelector('[data-terminal-log]');

  function print(text, kind = 'out') {
    const lines = String(text).split('\n').map((line) => ({ kind, text: line }));
    scrollback.push(...lines);
    if (scrollback.length > scrollbackLimit) scrollback = scrollback.slice(-scrollbackLimit);
    const target = log();
    if (!target) return;
    const animate = motionLevel() !== 'off';
    target.insertAdjacentHTML('beforeend', lines.map((line) => lineMarkup(line, animate)).join(''));
    while (target.children.length > scrollbackLimit) target.firstElementChild.remove();
    scrollToEnd();
  }

  function scrollToEnd() {
    const screen = host.querySelector('[data-terminal-screen]');
    if (screen) screen.scrollTop = screen.scrollHeight;
  }

  function apps() {
    return listApps();
  }

  function findApps(query) {
    const wanted = slug(query);
    if (!wanted) return [];
    const all = apps();
    const exact = all.filter((item) => slug(item.name) === wanted || item.id === query || slug(item.id.replace(/^(app|store)-/, '')) === wanted);
    if (exact.length) return exact;
    return all.filter((item) => slug(item.name).startsWith(wanted) || slug(item.name).split('-').includes(wanted));
  }

  function columns(names) {
    const width = Math.max(...names.map((name) => name.length)) + 2;
    const perRow = Math.max(1, Math.floor(56 / width));
    const rows = [];
    for (let index = 0; index < names.length; index += perRow) {
      rows.push(names.slice(index, index + perRow).map((name) => name.padEnd(width)).join('').trimEnd());
    }
    return rows.join('\n');
  }

  function about() {
    const { profile, settings } = store.get();
    const installed = apps();
    const fromStore = installed.filter((item) => item.store).length;
    const minutes = Math.floor(performance.now() / 60_000);
    const logo = [
      '   ╭──────────╮ ',
      '   │ ▶ ▁▁▁▁   │ ',
      '   │  ╲       │ ',
      '   │  ╱  ▁▁▁  │ ',
      '   ╰───┬──┬───╯ ',
      '     ──┴──┴──   ',
    ];
    const facts = [
      `${profile === 'guest' ? 'guest' : 'control'}@tv`,
      '──────────────',
      `OS: Control OS ${version()}`,
      `Shell: control-sh 1.0 (sandbox)`,
      `Mode: ${hasBridge() ? 'Control OS device' : 'Browser preview'}`,
      `Apps: ${installed.length} (${fromStore} from App Store)`,
      `Display: ${Math.round(screen.width * (devicePixelRatio || 1))}×${Math.round(screen.height * (devicePixelRatio || 1))}`,
      `Theme: ${({ control: 'Control', midnight: 'Classic', dusk: 'Classic Dusk' })[settings.theme] ?? 'Control'} · Animations: ${({ full: 'Full', reduced: 'Reduced', off: 'Off' })[settings.animations] ?? 'Full'}`,
      `Uptime: ${minutes} min`,
    ];
    const rows = Math.max(logo.length, facts.length);
    const out = [];
    for (let index = 0; index < rows; index += 1) out.push(`${(logo[index] ?? '').padEnd(18)}${facts[index] ?? ''}`);
    print(out.join('\n'), 'about');
  }

  function run(raw) {
    const line = raw.trim();
    print(`${promptText} ${raw}`, 'cmd');
    if (!line) return;
    if (history.at(-1) !== line) history = [...history, line].slice(-historyLimit);
    save({ ...load(), history });
    const [word, ...rest] = line.split(/\s+/);
    const name = aliases[word.toLowerCase()] ?? word.toLowerCase();
    const argument = line.slice(word.length).trim();

    switch (name) {
      case 'help':
        print(['Control Shell commands:', ...Object.entries(commands).map(([command, text]) => `  ${command.padEnd(10)}${text}`)].join('\n'));
        return;
      case 'clear':
        clear();
        return;
      case 'ls': {
        const list = apps();
        if (rest.includes('-l') || rest.includes('-la') || rest.includes('-al')) {
          print(list.map((item) => `${item.store ? 'app' : 'sys'}  ${slug(item.name).padEnd(18)}${item.name}`).join('\n'));
        } else print(columns(list.map((item) => slug(item.name))));
        return;
      }
      case 'apps': {
        const list = apps();
        print([`${list.length} apps installed`, ...list.map((item) =>
          `  ${item.name.padEnd(18)}${(item.category ?? '').padEnd(15)}${item.store ? 'App Store' : 'Built in'}`)].join('\n'));
        return;
      }
      case 'open': {
        if (!argument) {
          print('usage: open <app>   for example: open weather. Type ls to see app names.', 'err');
          return;
        }
        const matches = findApps(argument);
        if (!matches.length) {
          print(`open: ${argument}: no installed app has that name. Type ls, or get more apps: open app-store`, 'err');
          return;
        }
        if (matches.length > 1) {
          print(`open: ${argument} could be: ${matches.map((item) => slug(item.name)).join(', ')}`, 'err');
          return;
        }
        if (matches[0].id === app.id) {
          print('open: Terminal is already open.');
          return;
        }
        print(`Opening ${matches[0].name}…`);
        openApp(matches[0].id);
        return;
      }
      case 'about':
        about();
        return;
      case 'date':
        print(new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'long' }).format(new Date()));
        return;
      case 'echo':
        print(argument.replace(/^(["'])(.*)\1$/, '$2'));
        return;
      case 'whoami':
        print(store.get().profile === 'guest' ? 'guest' : 'control');
        return;
      case 'pwd':
        print('/home/control');
        return;
      case 'history':
        print(history.length ? history.map((item, index) => `${String(index + 1).padStart(4)}  ${item}`).join('\n') : 'No history yet.');
        return;
      case 'uname':
        print(rest.includes('-a')
          ? `ControlOS tv ${version()} control-sh ${hasBridge() ? 'device' : 'web-preview'} ${navigator.userAgentData?.platform || navigator.platform || 'unknown'}`
          : 'ControlOS');
        return;
      case 'settings':
        print('Opening Settings…');
        openApp('app-settings');
        return;
      case 'home':
        goHome();
        return;
      case 'exit':
        exit();
        return;
      default:
        if (name === 'sudo') print('sudo: Control Shell is a sandbox, so there is nothing to be root of. Nice try.', 'err');
        else if (refused.has(name)) print(`control-sh: ${word}: not available. Control Shell is a sandbox and never touches the system.`, 'err');
        else print(`control-sh: ${word}: command not found. Type help for the list.`, 'err');
    }
  }

  function clear() {
    scrollback = [];
    const target = log();
    if (target) target.innerHTML = '';
  }

  function complete() {
    const field = input();
    if (!field) return;
    const value = field.value;
    const parts = value.replace(/^\s+/, '').split(/\s+/);
    let candidates;
    let stem;
    let prefix;
    if (parts.length <= 1) {
      stem = (parts[0] ?? '').toLowerCase();
      prefix = '';
      candidates = Object.keys(commands).filter((command) => command.startsWith(stem));
    } else if (['open'].includes(parts[0].toLowerCase()) && parts.length === 2) {
      stem = parts[1].toLowerCase();
      prefix = `${parts[0]} `;
      candidates = apps().map((item) => slug(item.name)).filter((name) => name.startsWith(stem));
    } else return;
    if (!candidates.length) return;
    if (candidates.length === 1) {
      field.value = `${prefix}${candidates[0]} `;
      return;
    }
    let common = candidates[0];
    for (const candidate of candidates) while (!candidate.startsWith(common)) common = common.slice(0, -1);
    if (common.length > stem.length) field.value = `${prefix}${common}`;
    else {
      print(`${promptText} ${value}`, 'cmd');
      print(columns(candidates));
    }
  }

  function recall(step) {
    const field = input();
    if (!history.length) return false;
    if (step < 0) {
      if (browse === -1) {
        draft = field.value;
        browse = history.length - 1;
      } else if (browse > 0) browse -= 1;
      field.value = history[browse];
    } else {
      if (browse === -1) return false;
      browse += 1;
      if (browse >= history.length) {
        browse = -1;
        field.value = draft;
      } else field.value = history[browse];
    }
    const end = field.value.length;
    field.setSelectionRange(end, end);
    return true;
  }

  function submit() {
    const field = input();
    if (!field) return;
    const value = field.value;
    field.value = '';
    browse = -1;
    draft = '';
    run(value);
  }

  function setKeyboard(open) {
    const keyboard = host.querySelector('#terminal-keyboard');
    const toggle = host.querySelector('[data-action="terminal-keyboard"]');
    keyboard.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    section.classList.toggle('has-keyboard', open);
    if (open) focus(keyboard.querySelector('[data-focus]'));
    else focus(input());
  }

  function showShell({ rerender = true } = {}) {
    if (rerender) {
      section.dataset.terminalMode = 'shell';
      host.innerHTML = shellMarkup();
    }
    if (!scrollback.length) {
      print([
        `Control Shell 1.0 on Control OS ${version()}`,
        hasBridge()
          ? 'A sandbox: nothing here runs on the device. Choose Back, then open Terminal again for the system terminal.'
          : 'A sandboxed preview: nothing here touches your computer. Type help to see what it can do.',
      ].join('\n'), 'about');
    }
    scrollToEnd();
    if (rerender) focus(input());
  }

  on(host, 'submit', (event) => {
    if (!event.target.matches('[data-terminal-form]')) return;
    event.preventDefault();
    submit();
  });

  on(host, 'keydown', (event) => {
    if (event.target.id !== 'terminal-input' || event.altKey || event.metaKey || event.isComposing) return;
    const field = event.target;
    if (event.ctrlKey) {
      const key = event.key.toLowerCase();
      if (key === 'l') clear();
      else if (key === 'c') {
        print(`${promptText} ${field.value}^C`, 'cmd');
        field.value = '';
        browse = -1;
      } else if (key === 'u') field.value = '';
      else return;
      event.preventDefault();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      complete();
    } else if (event.key === 'ArrowUp') {
      // With no history yet, Up moves focus like any other field.
      if (recall(-1)) event.preventDefault();
    } else if (event.key === 'ArrowDown') {
      // Down leaves the line for the Run button unless it is stepping back through history.
      if (!recall(1)) focus(host.querySelector('[data-action="terminal-run"]'));
      event.preventDefault();
    } else if (event.key === 'Backspace' && !field.value) {
      // Only Esc or the remote's Back leave; an extra Backspace never closes the shell.
      event.preventDefault();
    } else if (event.key === 'Escape' && field.value) {
      // Esc clears the line first; on an empty line it goes Back (data-empty-back).
      event.preventDefault();
      field.value = '';
      browse = -1;
    }
  });

  on(host, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'terminal-open') launch();
    else if (action === 'terminal-shell') showShell();
    else if (action === 'terminal-run') {
      submit();
      focus(input());
    } else if (action === 'terminal-complete') {
      complete();
      focus(input());
    } else if (action === 'terminal-clear') {
      clear();
      focus(input());
    } else if (action === 'terminal-keyboard') setKeyboard(id !== 'done' && host.querySelector('#terminal-keyboard').hidden);
    else if (action === 'terminal-key') {
      const field = input();
      appendKey(field, id);
      browse = -1;
    }
  });

  // Clicking the screen puts the cursor on the command line, like a real terminal.
  on(host, 'pointerdown', (event) => {
    if (event.target.closest('[data-terminal-screen]') && !event.target.closest('input')) {
      event.preventDefault();
      focus(input());
    }
  });

  if (section.dataset.terminalMode === 'native') launch();
  else showShell({ rerender: false });

  return {
    back() {
      const keyboard = host.querySelector('#terminal-keyboard');
      if (keyboard && !keyboard.hidden) {
        setKeyboard(false);
        return true;
      }
      return false;
    },
  };
}

// For tests and the docs: the commands Control Shell knows.
export const shellCommands = Object.freeze(Object.keys(commands));
