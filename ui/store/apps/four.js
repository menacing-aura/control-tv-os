import { actionButton, button } from '../../components/markup.js';

// Four in a Row against the computer. The board is one focusable control: Left and Right choose a
// column, Enter drops a disc, and Up or Down leave the board. Number keys 1 to 7 drop straight away.
const columns = 7;
const rows = 6;
const you = 1;
const computer = 2;
const levels = {
  easy: { depth: 2, mistakes: 0.35, title: 'Easy' },
  hard: { depth: 5, mistakes: 0, title: 'Hard' },
};
const thinkDelay = 380;

function emptyBoard() {
  return Array.from({ length: rows }, () => Array(columns).fill(0));
}

function openRow(board, column) {
  for (let row = rows - 1; row >= 0; row -= 1) if (!board[row][column]) return row;
  return -1;
}

function validColumns(board) {
  return [3, 2, 4, 1, 5, 0, 6].filter((column) => !board[0][column]);
}

const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];

// The four cells of a winning line through the last disc, or null.
function winningLine(board, row, column) {
  const player = board[row][column];
  if (!player) return null;
  for (const [dr, dc] of directions) {
    const line = [[row, column]];
    for (const sign of [1, -1]) {
      let r = row + dr * sign;
      let c = column + dc * sign;
      while (r >= 0 && r < rows && c >= 0 && c < columns && board[r][c] === player) {
        line.push([r, c]);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= 4) return line;
  }
  return null;
}

function scoreWindow(cells, player) {
  const mine = cells.filter((cell) => cell === player).length;
  const theirs = cells.filter((cell) => cell === 3 - player).length;
  const empty = cells.length - mine - theirs;
  if (mine === 4) return 1000;
  if (mine === 3 && empty === 1) return 6;
  if (mine === 2 && empty === 2) return 2;
  if (theirs === 3 && empty === 1) return -5;
  return 0;
}

function evaluate(board, player) {
  let total = 0;
  for (let row = 0; row < rows; row += 1) if (board[row][3] === player) total += 3;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      for (const [dr, dc] of directions) {
        const endRow = row + dr * 3;
        const endColumn = column + dc * 3;
        if (endRow < 0 || endRow >= rows || endColumn < 0 || endColumn >= columns) continue;
        total += scoreWindow([0, 1, 2, 3].map((i) => board[row + dr * i][column + dc * i]), player);
      }
    }
  }
  return total;
}

// Minimax with alpha-beta pruning, from the computer's point of view.
function search(board, depth, alpha, beta, maximizing, last) {
  if (last && winningLine(board, last[0], last[1])) return maximizing ? -100000 - depth : 100000 + depth;
  const moves = validColumns(board);
  if (!moves.length) return 0;
  if (depth === 0) return evaluate(board, computer);
  let best = maximizing ? -Infinity : Infinity;
  for (const column of moves) {
    const row = openRow(board, column);
    board[row][column] = maximizing ? computer : you;
    const value = search(board, depth - 1, alpha, beta, !maximizing, [row, column]);
    board[row][column] = 0;
    if (maximizing) {
      best = Math.max(best, value);
      alpha = Math.max(alpha, value);
    } else {
      best = Math.min(best, value);
      beta = Math.min(beta, value);
    }
    if (alpha >= beta) break;
  }
  return best;
}

export function chooseMove(board, level = 'hard', random = Math.random) {
  const { depth, mistakes } = levels[level] ?? levels.hard;
  const moves = validColumns(board);
  if (!moves.length) return -1;
  if (random() < mistakes) return moves[Math.floor(random() * moves.length)];
  let bestColumn = moves[0];
  let bestValue = -Infinity;
  for (const column of moves) {
    const row = openRow(board, column);
    board[row][column] = computer;
    const value = search(board, depth - 1, -Infinity, Infinity, false, [row, column]);
    board[row][column] = 0;
    if (value > bestValue) {
      bestValue = value;
      bestColumn = column;
    }
  }
  return bestColumn;
}

export function render({ data }) {
  const stats = { wins: 0, losses: 0, draws: 0, level: 'easy', ...data };
  const cells = Array.from({ length: rows * columns }, (_, index) =>
    `<span class="four-cell" data-cell="${index}"><span class="four-disc"></span></span>`).join('');
  return `<section class="utility-panel store-panel game-app four-app" aria-label="Four in a Row">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>You <strong data-four-wins>${Number(stats.wins) || 0}</strong></span>
        <span>Computer <strong data-four-losses>${Number(stats.losses) || 0}</strong></span>
        <span>Draws <strong data-four-draws>${Number(stats.draws) || 0}</strong></span>
      </div>
      <div class="four-tools">
        ${Object.entries(levels).map(([id, { title }]) => actionButton('four-level', id, title, '', false,
          `aria-pressed="${stats.level === id}"`)).join('')}
        ${actionButton('four-new', 'new', 'New game', 'refresh')}
      </div>
    </div>
    <div class="game-stage-row" data-focus-row>
      ${button('four-board', 'board', `
        <span class="four-pointer" data-four-pointer aria-hidden="true"><span class="four-disc"></span></span>
        <span class="four-grid">${cells}</span>`,
      'game-board four-board', 'aria-label="Four in a Row board" data-initial-focus')}
    </div>
    <p class="four-message" data-four-message role="status">Your turn. Choose a column with Left and Right, then press Enter.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const board = root.querySelector('[data-action="four-board"]');
  const pointer = root.querySelector('[data-four-pointer]');
  const message = root.querySelector('[data-four-message]');
  const cells = [...root.querySelectorAll('[data-cell]')];
  const labels = {
    wins: root.querySelector('[data-four-wins]'),
    losses: root.querySelector('[data-four-losses]'),
    draws: root.querySelector('[data-four-draws]'),
  };
  let stats = { wins: 0, losses: 0, draws: 0, level: 'easy', ...load() };
  let game;
  let thinking;

  function newGame() {
    clearTimeout(thinking);
    game = { board: emptyBoard(), column: 3, turn: you, over: false, moves: 0 };
    for (const cell of cells) {
      delete cell.dataset.player;
      delete cell.dataset.win;
      cell.style.removeProperty('--drop');
    }
    board.classList.remove('is-over');
    say('Your turn. Choose a column with Left and Right, then press Enter.');
    movePointer();
  }

  function say(text) {
    message.textContent = text;
  }

  function movePointer() {
    pointer.style.setProperty('--column', String(game.column));
    pointer.hidden = game.over || game.turn !== you;
    board.setAttribute('aria-label', game.over ? `Four in a Row. ${message.textContent}`
      : `Four in a Row board, column ${game.column + 1} of ${columns}. Press Enter to drop a disc.`);
  }

  function record(result) {
    stats = { ...stats, [result]: (Number(stats[result]) || 0) + 1 };
    for (const [key, label] of Object.entries(labels)) label.textContent = String(Number(stats[key]) || 0);
    save(stats);
  }

  function drop(column, player) {
    const row = openRow(game.board, column);
    if (row < 0) return false;
    game.board[row][column] = player;
    game.moves += 1;
    const cell = cells[row * columns + column];
    cell.style.setProperty('--drop', String(row + 1));
    cell.dataset.player = String(player);
    const line = winningLine(game.board, row, column);
    if (line) {
      game.over = true;
      board.classList.add('is-over');
      for (const [r, c] of line) cells[r * columns + c].dataset.win = 'true';
      say(player === you ? 'You win! Press New game to play again.' : 'The computer wins. Press New game to try again.');
      record(player === you ? 'wins' : 'losses');
    } else if (game.moves === rows * columns) {
      game.over = true;
      say('A draw. Press New game to play again.');
      record('draws');
    }
    return true;
  }

  function play(column) {
    if (game.over || game.turn !== you) return;
    if (!drop(column, you)) {
      say('That column is full. Choose another one.');
      return;
    }
    if (game.over) return movePointer();
    game.turn = computer;
    say('The computer is thinking…');
    movePointer();
    thinking = setTimeout(() => {
      const choice = chooseMove(game.board.map((line) => [...line]), stats.level);
      if (choice >= 0) drop(choice, computer);
      if (!game.over) {
        game.turn = you;
        say('Your turn.');
      }
      movePointer();
    }, thinkDelay);
  }

  on(board, 'click', () => play(game.column));
  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || target === board) return;
    if (target.dataset.action === 'four-new') {
      newGame();
      focus(board);
    } else if (target.dataset.action === 'four-level') {
      stats = { ...stats, level: target.dataset.id };
      save(stats);
      for (const option of root.querySelectorAll('[data-action="four-level"]')) {
        option.setAttribute('aria-pressed', String(option.dataset.id === stats.level));
      }
      newGame();
    }
  });
  on(window, 'keydown', (event) => {
    if (document.activeElement !== board || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      // At the edge, Left and Right still move focus out of the board, like any other control.
      const next = game.column + (event.key === 'ArrowLeft' ? -1 : 1);
      if (next < 0 || next >= columns) return;
      event.preventDefault();
      game.column = next;
      movePointer();
    } else if (/^[1-7]$/.test(event.key)) {
      event.preventDefault();
      game.column = Number(event.key) - 1;
      movePointer();
      play(game.column);
    }
  }, { capture: true });

  newGame();
  return { unmount: () => clearTimeout(thinking), pause: () => {} };
}
