import { actionButton, button } from '../../components/markup.js';

const size = 4;
const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

function emptyBoard() {
  return Array.from({ length: size * size }, () => 0);
}

function addTile(board) {
  const free = board.flatMap((value, index) => (value ? [] : [index]));
  if (!free.length) return board;
  const next = [...board];
  next[free[Math.floor(Math.random() * free.length)]] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slide([dx, dy], board) {
  const next = emptyBoard();
  let gained = 0;
  for (let line = 0; line < size; line += 1) {
    const cells = [];
    for (let offset = 0; offset < size; offset += 1) {
      const position = dx ? (dx > 0 ? size - 1 - offset : offset) : line;
      const row = dy ? (dy > 0 ? size - 1 - offset : offset) : line;
      cells.push(dx ? row * size + position : row * size + line);
    }
    const values = cells.map((index) => board[index]).filter(Boolean);
    const merged = [];
    for (let index = 0; index < values.length; index += 1) {
      if (values[index] === values[index + 1]) {
        merged.push(values[index] * 2);
        gained += values[index] * 2;
        index += 1;
      } else merged.push(values[index]);
    }
    merged.forEach((value, index) => { next[cells[index]] = value; });
  }
  return { board: next, gained, moved: next.some((value, index) => value !== board[index]) };
}

function canMove(board) {
  return Object.values(vectors).some((vector) => slide(vector, board).moved);
}

function tiles(board) {
  return board.map((value) => `<span class="merge-tile" data-value="${value > 2048 ? 'max' : value}">${value || ''}</span>`).join('');
}

export function render({ data }) {
  return `<section class="utility-panel store-panel game-app merge-app" aria-label="Tile Merge">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Score <strong data-merge-score>0</strong></span>
        <span>Best <strong data-merge-best>${Number(data.best) || 0}</strong></span>
      </div>
      ${actionButton('merge-new', 'new', 'New game', 'refresh')}
    </div>
    <div class="game-stage-row" data-focus-row>
      ${button('merge-board', 'board', `<span class="merge-grid" data-merge-grid aria-hidden="true">${tiles(emptyBoard())}</span>
        <span class="game-overlay" data-merge-overlay><strong>Tile Merge</strong><span>Press Enter to play</span></span>`,
      'game-board merge-board', 'aria-label="Tile Merge board. Press Enter to play, arrows to slide, Enter to pause." data-initial-focus')}
    </div>
    <p class="panel-note">Enter starts or pauses. While playing, the arrow keys slide the tiles and Esc pauses.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const board = root.querySelector('[data-action="merge-board"]');
  const grid = root.querySelector('[data-merge-grid]');
  const overlay = root.querySelector('[data-merge-overlay]');
  const scoreLabel = root.querySelector('[data-merge-score]');
  const bestLabel = root.querySelector('[data-merge-best]');
  let best = Number(load().best) || 0;
  let game;
  let playing = false;

  function newGame() {
    game = { board: addTile(addTile(emptyBoard())), score: 0, over: false, won: false };
    draw();
  }

  function draw() {
    grid.innerHTML = tiles(game.board);
    scoreLabel.textContent = String(game.score);
    board.setAttribute('aria-description', `Score ${game.score}. Highest tile ${Math.max(...game.board)}.`);
  }

  function setPlaying(value, title = 'Paused', detail = 'Press Enter to continue') {
    playing = value;
    board.classList.toggle('playing', value);
    overlay.hidden = value;
    if (!value) overlay.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
  }

  function move(vector) {
    const result = slide(vector, game.board);
    if (!result.moved) return;
    game.board = addTile(result.board);
    game.score += result.gained;
    if (game.score > best) {
      best = game.score;
      bestLabel.textContent = String(best);
      save({ best });
    }
    draw();
    if (!game.won && game.board.includes(2048)) {
      game.won = true;
      setPlaying(false, 'You reached 2048', 'Press Enter to keep going');
    } else if (!canMove(game.board)) {
      game.over = true;
      setPlaying(false, 'No moves left', `Score ${game.score} · Press Enter to play again`);
    }
  }

  on(board, 'click', () => {
    if (playing) return setPlaying(false);
    if (game.over) newGame();
    setPlaying(true);
  });
  on(root.querySelector('[data-action="merge-new"]'), 'click', () => {
    newGame();
    setPlaying(false, 'Tile Merge', 'Press Enter to play');
    focus(board);
  });
  on(board, 'blur', () => { if (playing) setPlaying(false); });
  on(window, 'keydown', (event) => {
    if (!playing || document.activeElement !== board || !vectors[event.key]) return;
    event.preventDefault();
    if (!event.repeat) move(vectors[event.key]);
  }, { capture: true });

  newGame();
  return {
    pause: () => { if (playing) setPlaying(false); },
    back() {
      if (!playing) return false;
      setPlaying(false);
      return true;
    },
  };
}
