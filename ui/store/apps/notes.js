import { actionButton, button, escapeHTML } from '../../components/markup.js';
import { icon } from '../../scripts/icons.js';
import { renderKeyboard } from '../../scripts/views.js';
import { appendKey } from '../../apps/utility.js';

const limit = 12;

function noteList(notes) {
  if (!notes.length) return '<p class="library-empty">No notes yet. Type a note and choose Save note.</p>';
  return notes.map((note) => `<div class="note-row" data-focus-row>
    <p class="note-card"><span>${escapeHTML(note.text)}</span>
      <small>${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(note.time)}</small></p>
    ${button('note-delete', note.id, icon('trash'), 'icon-button', `aria-label="Delete note · ${escapeHTML(note.text)}" title="Delete note"`)}
  </div>`).join('');
}

export function render({ data }) {
  const notes = Array.isArray(data.notes) ? data.notes : [];
  return `<div class="notes-app">
    <form class="utility-panel store-panel" data-notes-form>
      <label for="note-text">New note</label>
      <div class="search-input-wrap notes-input" data-focus-row>${icon('notes')}
        <input id="note-text" type="text" maxlength="140" placeholder="Pick up groceries" autocomplete="off"
          spellcheck="false" data-focus data-empty-back data-initial-focus>
      </div>
      <div class="action-row" data-focus-row>
        <button type="submit" class="action-button primary" data-focus>${icon('check')}<span>Save note</span></button>
        ${button('notes-keyboard', 'toggle', icon('keyboard'), 'icon-button',
          'aria-label="On-screen keyboard" title="On-screen keyboard" aria-expanded="false" aria-controls="notes-keyboard"')}
        ${actionButton('notes-clear', 'all', 'Clear all', 'trash')}
      </div>
      <div id="notes-keyboard" class="search-keyboard" aria-label="On-screen keyboard" hidden>
        ${renderKeyboard('note-key', 'notes-keyboard', ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM', '.,!?\'-:'])}
      </div>
      <p class="panel-note" data-notes-status>${notes.length} of ${limit} notes</p>
    </form>
    <section class="notes-list" aria-label="Saved notes" data-notes-list>${noteList(notes)}</section>
  </div>`;
}

export function mount({ root, on, focus, load, save, notify }) {
  const input = root.querySelector('#note-text');
  const keyboard = root.querySelector('#notes-keyboard');
  const toggle = root.querySelector('[data-action="notes-keyboard"]');
  let notes = Array.isArray(load().notes) ? load().notes : [];

  function redraw() {
    root.querySelector('[data-notes-list]').innerHTML = noteList(notes);
    root.querySelector('[data-notes-status]').textContent = `${notes.length} of ${limit} notes`;
    save({ notes });
  }

  function setKeyboard(open) {
    keyboard.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) focus(keyboard.querySelector('[data-focus]'));
    else focus(input);
  }

  on(root.querySelector('[data-notes-form]'), 'submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return focus(input);
    if (notes.length >= limit) {
      notify('Notes is full', { detail: `Delete a note to add another.`, icon: 'notes', key: 'notes' });
      return;
    }
    notes = [{ id: `note-${Date.now().toString(36)}`, text, time: Date.now() }, ...notes];
    input.value = '';
    redraw();
    notify('Note saved', { detail: text, icon: 'notes', key: 'notes' });
  });

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'notes-keyboard') setKeyboard(id !== 'done' && keyboard.hidden);
    else if (action === 'note-key') appendKey(input, id);
    else if (action === 'notes-clear') {
      if (!notes.length) return;
      notes = [];
      redraw();
      notify('Notes cleared', { icon: 'trash', key: 'notes' });
    } else if (action === 'note-delete') {
      const index = notes.findIndex((note) => note.id === id);
      notes = notes.filter((note) => note.id !== id);
      redraw();
      const remaining = root.querySelectorAll('[data-action="note-delete"]');
      focus(remaining[Math.min(index, remaining.length - 1)] ?? input);
    }
  });

  return {};
}
