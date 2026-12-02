import { sections } from './catalog.js';
import { createRemote } from './remote.js';
import { renderHeader, renderPage, renderPanel, searchResults } from './views.js';

const shell = document.querySelector('#shell');
const topBar = document.querySelector('#top-bar');
const view = document.querySelector('#view');
const overlay = document.querySelector('#overlay');
const sleepStatus = document.querySelector('#sleep-status');

const state = {
  section: 'home',
  selectedInput: null,
  online: navigator.onLine,
  sleepUntil: 0,
  sleepLabel: '',
};

const panels = [];
const remote = createRemote({
  getScope: () => panels.length ? overlay.firstElementChild : shell,
  onBack: goBack,
});

topBar.innerHTML = renderHeader();
const clock = document.querySelector('#clock');
const connection = document.querySelector('#connection');
const clockFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const navButtons = [...topBar.querySelectorAll('[data-action="section"]')];

function setPage(section) {
  if (!sections.some(({ id }) => id === section)) return;

  closeAllPanels();
  state.section = section;
  view.innerHTML = renderPage(section, state);
  for (const button of navButtons) {
    if (button.dataset.id === section) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  remote.focus(navButtons.find(({ dataset }) => dataset.id === section));
}

function rememberFocus() {
  const element = document.activeElement;
  return { element, action: element.dataset.action, id: element.dataset.id, elementId: element.id };
}

function rememberedElement(scope, target) {
  if (!target) return null;
  if (scope.contains(target.element)) return target.element;
  if (target.elementId) {
    const element = document.getElementById(target.elementId);
    if (scope.contains(element)) return element;
  }
  return [...scope.querySelectorAll('[data-focus][data-action]')]
    .find(({ dataset }) => dataset.action === target.action && dataset.id === target.id);
}

function openPanel(type, id) {
  panels.push({ type, id, opener: rememberFocus(), query: '', keyboardOpen: false });
  showPanel();
}

function showPanel(restoreTo) {
  const entry = panels.at(-1);
  shell.inert = true;
  document.body.classList.toggle('standby', entry.type === 'standby');
  document.body.classList.add('modal-open');
  overlay.hidden = false;
  overlay.innerHTML = renderPanel(entry, state);
  const panel = overlay.firstElementChild;
  panel.scrollTop = 0;

  if (entry.type === 'search') {
    panel.querySelector('#search-query').value = entry.query;
    panel.querySelector('#search-results').innerHTML = searchResults(entry.query);
    updateKeyboard(entry);
  }

  const preferred = {
    search: '#search-query',
    quick: '[data-action="control"]',
  }[entry.type] ?? '.panel-actions [data-focus]';
  const focusTarget = rememberedElement(panel, restoreTo) ?? panel.querySelector(preferred);
  if (!remote.focus(focusTarget)) remote.focusFirst(panel);
}

function closeAllPanels() {
  panels.length = 0;
  overlay.hidden = true;
  overlay.replaceChildren();
  shell.inert = false;
  document.body.classList.remove('modal-open', 'standby');
}

function closePanel() {
  const entry = panels.pop();
  if (!entry) return;
  if (panels.length) {
    showPanel(entry.opener);
    return;
  }
  closeAllPanels();
  if (!remote.focus(rememberedElement(shell, entry.opener))) {
    remote.focus(navButtons.find(({ dataset }) => dataset.id === state.section));
  }
}

function goBack() {
  if (panels.length) closePanel();
  else if (state.section !== 'home') setPage('home');
  else {
    window.scrollTo(0, 0);
    remote.focus(navButtons[0]);
  }
}

function updateConnection() {
  state.online = navigator.onLine;
  const label = state.online ? 'Browser connection online' : 'Browser connection offline';
  connection.setAttribute('aria-label', label);
  connection.title = label;
  connection.classList.toggle('offline', !state.online);
}

let sleepTimeout;

function refreshStatus() {
  const now = new Date();
  const time = clockFormat.format(now);
  if (clock.textContent !== time) {
    clock.textContent = time;
    clock.dateTime = now.toTimeString().slice(0, 5);
  }

  const minutes = Math.max(0, Math.ceil((state.sleepUntil - Date.now()) / 60_000));
  const label = minutes ? `Standby in ${minutes} min` : '';
  if (label !== state.sleepLabel) {
    state.sleepLabel = label;
    sleepStatus.hidden = !label;
    sleepStatus.textContent = label;
    for (const summary of document.querySelectorAll('[data-action="control"][data-id="sleep"] .card-meta')) {
      summary.textContent = label || 'Set a timer';
    }
    const note = overlay.querySelector('[data-sleep-note]');
    if (note) note.textContent = label ? `${label}.` : '';
  }
}

function setSleep(minutes) {
  clearTimeout(sleepTimeout);
  state.sleepUntil = minutes ? Date.now() + minutes * 60_000 : 0;
  if (minutes) sleepTimeout = setTimeout(enterStandby, minutes * 60_000);
  refreshStatus();
}

function enterStandby() {
  setSleep(0);
  const current = panels.at(-1);
  if (current?.type === 'standby') return;
  if (current?.type === 'power') {
    current.type = 'standby';
    showPanel();
  } else openPanel('standby', 'standby');
}

function updateKeyboard(entry) {
  const keyboard = overlay.querySelector('#search-keyboard');
  keyboard.hidden = !entry.keyboardOpen;
  overlay.querySelector('[data-id="keyboard"]').setAttribute('aria-expanded', String(entry.keyboardOpen));
  return keyboard;
}

function toggleKeyboard(id) {
  const entry = panels.at(-1);
  entry.keyboardOpen = id !== 'done' && !entry.keyboardOpen;
  const keyboard = updateKeyboard(entry);
  if (entry.keyboardOpen) remote.focusFirst(keyboard);
  else remote.focus(overlay.querySelector('#search-query'));
}

function updateSearch(input) {
  panels.at(-1).query = input.value;
  overlay.querySelector('#search-results').innerHTML = searchResults(input.value);
}

function searchKey(id) {
  const input = overlay.querySelector('#search-query');
  if (id === 'delete') input.value = [...input.value].slice(0, -1).join('');
  else input.value += id === 'space' ? ' ' : id;
  updateSearch(input);
}

const openActions = ['search', 'quick', 'profile', 'details', 'content', 'app', 'input', 'setting'];
const controlTarget = { wifi: 'network', bluetooth: 'bluetooth', display: 'display-sound' };

const actions = {
  section: setPage,
  close: closePanel,
  control(id) {
    if (controlTarget[id]) openPanel('setting', controlTarget[id]);
    else openPanel(['sleep', 'power'].includes(id) ? id : 'control', id);
  },
  'select-input'(id) {
    state.selectedInput = id;
    view.innerHTML = renderPage(state.section, state);
    closePanel();
  },
  'set-sleep'(id) {
    setSleep(id === 'off' ? 0 : Number(id));
    closePanel();
  },
  standby: enterStandby,
  restart() {
    setSleep(0);
    state.selectedInput = null;
    setPage('home');
  },
  keyboard: toggleKeyboard,
  'search-key': searchKey,
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (button) {
    const { action, id } = button.dataset;
    if (openActions.includes(action)) openPanel(action, id);
    else actions[action]?.(id);
  } else if (event.target === overlay) closePanel();
});

overlay.addEventListener('input', ({ target }) => {
  if (target.id === 'search-query') updateSearch(target);
});

overlay.addEventListener('submit', (event) => {
  if (event.target.id !== 'search-form') return;
  event.preventDefault();
  const firstResult = overlay.querySelector('.search-result');
  if (firstResult) remote.focus(firstResult);
});

window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
updateConnection();
refreshStatus();
setInterval(refreshStatus, 1000);
setPage('home');
