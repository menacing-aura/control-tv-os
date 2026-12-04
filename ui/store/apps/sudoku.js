import { actionButton, button } from '../../components/markup.js';

// Sudoku: a new puzzle with one solution every game, at Easy, Medium, or Hard.
// Arrows move between cells. Number keys 1-9 enter a digit, 0, Backspace, or Delete clear it.
// With only a remote, press Enter on a cell, then pick a digit on the number pad.
// Notes mode writes small pencil marks instead. Check marks wrong digits. The game in progress and
// the best time for each level are saved per profile.

const levels = {
  easy: { label: 'Easy', clues: 40 },
  medium: { label: 'Medium', clues: 32 },
  hard: { label: 'Hard', clues: 26 },
};

function shuffle(list) {
  const result = [...list];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

const peersOf = Array.from({ length: 81 }, (_, index) => {
  const row = Math.floor(index / 9);
  const column = index % 9;
  const boxRow = row - (row % 3);
  const boxColumn = column - (column % 3);
  const set = new Set();
  for (let step = 0; step < 9; step += 1) {
    set.add(row * 9 + step);
    set.add(step * 9 + column);
    set.add((boxRow + Math.floor(step / 3)) * 9 + boxColumn + (step % 3));
  }
  set.delete(index);
  return [...set];
});

const allowed = (grid, index, digit) => peersOf[index].every((peer) => grid[peer] !== digit);

function fill(grid) {
  const index = grid.indexOf(0);
  if (index < 0) return true;
  for (const digit of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (allowed(grid, index, digit)) {
      grid[index] = digit;
      if (fill(grid)) return true;
    }
  }
  grid[index] = 0;
  return false;
}

// Counts solutions up to limit, always trying the most constrained cell first.
export function countSolutions(grid, limit = 2) {
  let best = -1;
  let options = null;
  for (let index = 0; index < 81; index += 1) {
    if (grid[index]) continue;
    const choices = [];
    for (let digit = 1; digit <= 9; digit += 1) if (allowed(grid, index, digit)) choices.push(digit);
    if (!choices.length) return 0;
    if (!options || choices.length < options.length) { best = index; options = choices; }
    if (choices.length === 1) break;
  }
  if (best < 0) return 1;
  let total = 0;
  for (const digit of options) {
    grid[best] = digit;
    total += countSolutions(grid, limit - total);
    if (total >= limit) break;
  }
  grid[best] = 0;
  return total;
}

export function generate(level) {
  const solution = Array(81).fill(0);
  fill(solution);
  const puzzle = [...solution];
  let clues = 81;
  for (const index of shuffle([...Array(81).keys()])) {
    if (clues <= levels[level].clues) break;
    const kept = puzzle[index];
    puzzle[index] = 0;
    if (countSolutions([...puzzle]) === 1) clues -= 1;
    else puzzle[index] = kept;
  }
  return { puzzle, solution };
}

function time(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export function render({ data }) {
  const level = levels[data.game?.level] ? data.game.level : 'easy';
  const rows = Array.from({ length: 9 }, (_, row) => `<div class="sudoku-row" data-focus-row>${Array.from({ length: 9 }, (__, column) => {
    const index = row * 9 + column;
    return button('sudoku-cell', index, '<span class="sudoku-value"></span><span class="sudoku-notes"></span>', 'sudoku-cell',
      `data-row="${row}" data-column="${column}" ${index === 0 ? 'data-initial-focus' : ''}`);
  }).join('')}</div>`).join('');
  return `<section class="utility-panel store-panel game-app sudoku-app" aria-label="Sudoku">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Time <strong data-sudoku-time>0:00</strong></span>
        <span>Best <strong data-sudoku-best>—</strong></span>
      </div>
      <div class="pong-modes" role="group" aria-label="Difficulty">
        ${Object.entries(levels).map(([id, { label }]) => button('sudoku-level', id, label, 'sudoku-level', `aria-pressed="${id === level}"`)).join('')}
      </div>
      ${actionButton('sudoku-new', 'new', 'New puzzle', 'refresh')}
    </div>
    <div class="sudoku-layout">
      <div class="sudoku-board" role="grid" aria-label="Sudoku board">${rows}</div>
      <div class="sudoku-side">
        <div class="sudoku-pad" role="group" aria-label="Number pad">
          ${[0, 3, 6].map((start) => `<div class="sudoku-pad-row" data-focus-row>${[1, 2, 3].map((offset) => button('sudoku-digit', start + offset, String(start + offset), 'sudoku-digit', `aria-label="Enter ${start + offset}"`)).join('')}</div>`).join('')}
          <div class="sudoku-pad-row" data-focus-row>${button('sudoku-digit', 0, 'Erase', 'sudoku-digit sudoku-erase', 'aria-label="Erase"')}</div>
        </div>
        <div class="sudoku-tools" data-focus-row>
          ${actionButton('sudoku-notes', 'notes', 'Notes off', 'notes', false, 'aria-pressed="false"')}
          ${actionButton('sudoku-check', 'check', 'Check', 'check', true)}
        </div>
        <p class="panel-note" data-sudoku-note>Number keys fill a cell. With a remote, press Enter on a cell, then pick a number.</p>
      </div>
    </div>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const cells = [...root.querySelectorAll('[data-action="sudoku-cell"]')];
  const digits = [...root.querySelectorAll('[data-action="sudoku-digit"]')];
  const levelButtons = [...root.querySelectorAll('[data-action="sudoku-level"]')];
  const notesButton = root.querySelector('[data-action="sudoku-notes"]');
  const timeLabel = root.querySelector('[data-sudoku-time]');
  const bestLabel = root.querySelector('[data-sudoku-best]');
  const note = root.querySelector('[data-sudoku-note]');
  const stored = load();
  let best = { ...(stored.best ?? {}) };
  let game;
  let selected = 0;
  let notesMode = false;
  let clock = 0;
  let started = 0;

  const elapsed = () => game.elapsed + (game.solved || !started ? 0 : Math.floor((Date.now() - started) / 1000));

  function persist() {
    save({ best, game: { ...game, elapsed: elapsed(), notes: game.notes.map((set) => [...set]) } });
  }

  function restore(saved) {
    if (!saved || !Array.isArray(saved.puzzle) || saved.puzzle.length !== 81 || !levels[saved.level]) return null;
    return { ...saved, notes: (saved.notes ?? []).map((list) => new Set(list)), wrong: new Set(), elapsed: Number(saved.elapsed) || 0 };
  }

  function newGame(level) {
    const { puzzle, solution } = generate(level);
    game = { level, puzzle, solution, entries: [...puzzle], notes: Array.from({ length: 81 }, () => new Set()), wrong: new Set(), elapsed: 0, solved: false };
    started = Date.now();
    selected = puzzle.findIndex((value) => !value);
    note.textContent = 'Number keys fill a cell. With a remote, press Enter on a cell, then pick a number.';
    levelButtons.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.id === level)));
    paintAll();
    persist();
  }

  function paintCell(index) {
    const cell = cells[index];
    const value = game.entries[index];
    const given = Boolean(game.puzzle[index]);
    cell.toggleAttribute('data-given', given);
    cell.classList.toggle('is-wrong', game.wrong.has(index));
    cell.classList.toggle('is-selected', index === selected);
    const peer = peersOf[selected].includes(index);
    cell.classList.toggle('is-peer', peer);
    cell.classList.toggle('is-same', Boolean(value) && value === game.entries[selected] && index !== selected);
    cell.querySelector('.sudoku-value').textContent = value ? String(value) : '';
    const marks = game.notes[index];
    cell.querySelector('.sudoku-notes').innerHTML = value ? '' : Array.from({ length: 9 }, (_, digit) => `<i>${marks.has(digit + 1) ? digit + 1 : ''}</i>`).join('');
    const row = Math.floor(index / 9) + 1;
    const column = (index % 9) + 1;
    cell.setAttribute('aria-label', `Row ${row}, column ${column}, ${value ? value : 'empty'}${given ? ', given' : ''}${marks.size && !value ? `, notes ${[...marks].sort().join(' ')}` : ''}`);
  }

  function paintAll() {
    cells.forEach((_, index) => paintCell(index));
    bestLabel.textContent = best[game.level] ? time(best[game.level]) : '—';
    timeLabel.textContent = time(elapsed());
  }

  function select(index) {
    selected = index;
    paintAll();
  }

  function enter(digit) {
    if (game.solved || game.puzzle[selected]) return;
    game.wrong.delete(selected);
    if (digit === 0) {
      game.entries[selected] = 0;
      game.notes[selected].clear();
    } else if (notesMode) {
      if (game.entries[selected]) return;
      const marks = game.notes[selected];
      if (marks.has(digit)) marks.delete(digit); else marks.add(digit);
    } else {
      game.entries[selected] = game.entries[selected] === digit ? 0 : digit;
      if (game.entries[selected]) peersOf[selected].forEach((peer) => game.notes[peer].delete(digit));
    }
    paintAll();
    if (game.entries.every((value, index) => value === game.solution[index])) finish();
    else persist();
  }

  function finish() {
    game.elapsed = elapsed();
    game.solved = true;
    started = 0;
    const record = !best[game.level] || game.elapsed < best[game.level];
    if (record) best[game.level] = game.elapsed;
    paintAll();
    persist();
    note.textContent = `Solved in ${time(game.elapsed)}${record ? ' · New best!' : ''}. Select New puzzle to play again.`;
    root.querySelector('.sudoku-board').classList.add('is-solved');
    focus(root.querySelector('[data-action="sudoku-new"]'));
  }

  function check() {
    game.wrong = new Set(game.entries.map((value, index) => (value && value !== game.solution[index] ? index : -1)).filter((index) => index >= 0));
    const empty = game.entries.filter((value) => !value).length;
    note.textContent = game.wrong.size
      ? `${game.wrong.size} ${game.wrong.size === 1 ? 'cell needs' : 'cells need'} another look. They’re marked in red.`
      : `No mistakes so far. ${empty} ${empty === 1 ? 'cell' : 'cells'} to go.`;
    paintAll();
  }

  function setNotes(value) {
    notesMode = value;
    notesButton.setAttribute('aria-pressed', String(value));
    notesButton.querySelector('span').textContent = value ? 'Notes on' : 'Notes off';
    root.classList.toggle('sudoku-notes-mode', value);
  }

  cells.forEach((cell, index) => {
    on(cell, 'focus', () => select(index));
    on(cell, 'click', () => {
      select(index);
      if (game.puzzle[index] || game.solved) return;
      const value = game.entries[index];
      focus(digits.find((item) => Number(item.dataset.id) === (value || 1)) ?? digits[0]);
    });
  });
  digits.forEach((item) => on(item, 'click', () => {
    enter(Number(item.dataset.id));
    focus(cells[selected]);
  }));
  levelButtons.forEach((item) => on(item, 'click', () => {
    root.querySelector('.sudoku-board').classList.remove('is-solved');
    newGame(item.dataset.id);
  }));
  on(root.querySelector('[data-action="sudoku-new"]'), 'click', () => {
    root.querySelector('.sudoku-board').classList.remove('is-solved');
    newGame(game.level);
    focus(cells[selected]);
  });
  on(notesButton, 'click', () => setNotes(!notesMode));
  on(root.querySelector('[data-action="sudoku-check"]'), 'click', check);
  on(window, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || document.body.classList.contains('modal-open')) return;
    if (!root.contains(document.activeElement) || document.activeElement?.matches?.('input, textarea')) return;
    const onCell = cells.includes(document.activeElement);
    if (/^[0-9]$/.test(event.key) && onCell) {
      event.preventDefault();
      enter(Number(event.key));
    } else if (['Backspace', 'Delete'].includes(event.key) && onCell) {
      event.preventDefault();
      enter(0);
    } else if (event.key.toLowerCase() === 'n' && onCell) {
      event.preventDefault();
      setNotes(!notesMode);
    }
  }, { capture: true });

  game = restore(stored.game);
  if (game && !game.solved) {
    started = Date.now();
    selected = Math.max(0, game.puzzle.findIndex((value) => !value));
    levelButtons.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.id === game.level)));
    paintAll();
  } else newGame(game?.level ?? 'easy');
  clock = setInterval(() => { if (!game.solved) timeLabel.textContent = time(elapsed()); }, 1000);

  return {
    unmount: () => {
      clearInterval(clock);
      if (!game.solved) persist();
    },
    pause: () => {},
    back() {
      if (digits.includes(document.activeElement)) {
        focus(cells[selected]);
        return true;
      }
      return false;
    },
  };
}
