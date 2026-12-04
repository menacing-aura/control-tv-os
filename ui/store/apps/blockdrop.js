import { actionButton, button } from '../../components/markup.js';

// Block Drop: a falling-block puzzle for the remote. Left and Right move the piece, Up rotates it,
// Down drops it faster, and Enter starts or pauses. Clear full rows to score; every ten rows the
// level rises and pieces fall faster. The best score is saved per profile.

const columns = 10;
const rows = 20;
const cell = 30;
const shapes = {
  bar: { color: '#38e1ff', cells: [[0, 1], [1, 1], [2, 1], [3, 1]], size: 4 },
  square: { color: '#ffd166', cells: [[0, 0], [1, 0], [0, 1], [1, 1]], size: 2 },
  tee: { color: '#c0abff', cells: [[1, 0], [0, 1], [1, 1], [2, 1]], size: 3 },
  hookLeft: { color: '#4f8dff', cells: [[0, 0], [0, 1], [1, 1], [2, 1]], size: 3 },
  hookRight: { color: '#ffa15c', cells: [[2, 0], [0, 1], [1, 1], [2, 1]], size: 3 },
  stepLeft: { color: '#5ef2b3', cells: [[1, 0], [2, 0], [0, 1], [1, 1]], size: 3 },
  stepRight: { color: '#ff7f8e', cells: [[0, 0], [1, 0], [1, 1], [2, 1]], size: 3 },
};
const names = Object.keys(shapes);
const lineScores = [0, 100, 300, 500, 800];

export function render({ data }) {
  return `<section class="utility-panel store-panel game-app blockdrop-app" aria-label="Block Drop">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Score <strong data-bd-score>0</strong></span>
        <span>Lines <strong data-bd-lines>0</strong></span>
        <span>Level <strong data-bd-level>1</strong></span>
        <span>Best <strong data-bd-best>${Number(data.best) || 0}</strong></span>
      </div>
      ${actionButton('bd-new', 'new', 'New game', 'refresh')}
    </div>
    <div class="blockdrop-stage game-stage-row" data-focus-row>
      ${button('bd-board', 'board', `<canvas width="${columns * cell}" height="${rows * cell}" aria-hidden="true"></canvas>
        <span class="game-overlay" data-bd-overlay><strong>Block Drop</strong><span>Press Enter to play</span></span>`,
      'game-board blockdrop-board', 'aria-label="Block Drop board. Press Enter to play. Left and Right move, Up rotates, Down drops faster, Enter pauses." data-initial-focus')}
      <aside class="blockdrop-side" aria-label="Next piece">
        <p class="bj-label">Next</p>
        <canvas class="blockdrop-next" width="120" height="120" aria-hidden="true" data-bd-next></canvas>
        <dl class="blockdrop-keys">
          <div><dt>← →</dt><dd>Move</dd></div>
          <div><dt>↑</dt><dd>Rotate</dd></div>
          <div><dt>↓</dt><dd>Drop faster</dd></div>
          <div><dt>Enter</dt><dd>Pause</dd></div>
        </dl>
      </aside>
    </div>
    <p class="panel-note">Fill a whole row to clear it. Every ten rows the level rises and the blocks fall faster.</p>
  </section>`;
}

function rotated(piece) {
  const { size } = shapes[piece.name];
  return piece.cells.map(([x, y]) => [size - 1 - y, x]);
}

function chamfer(context, x, y, size, color, alpha = 1) {
  const cut = size * 0.22;
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(x + cut, y);
  context.lineTo(x + size, y);
  context.lineTo(x + size, y + size - cut);
  context.lineTo(x + size - cut, y + size);
  context.lineTo(x, y + size);
  context.lineTo(x, y + cut);
  context.closePath();
  context.fill();
  context.fillStyle = '#ffffff38';
  context.fillRect(x + cut, y + 2, size - cut - 3, 3);
  context.globalAlpha = 1;
}

export function mount({ root, on, load, save, focus }) {
  const board = root.querySelector('[data-action="bd-board"]');
  const canvas = board.querySelector('canvas');
  const context = canvas.getContext('2d');
  const nextCanvas = root.querySelector('[data-bd-next]');
  const nextContext = nextCanvas.getContext('2d');
  const overlay = root.querySelector('[data-bd-overlay]');
  const labels = {
    score: root.querySelector('[data-bd-score]'),
    lines: root.querySelector('[data-bd-lines]'),
    level: root.querySelector('[data-bd-level]'),
    best: root.querySelector('[data-bd-best]'),
  };
  let best = Number(load().best) || 0;
  let game;
  let loop = 0;
  let flash = 0;
  let bag = [];

  const motion = () => document.documentElement.dataset.motion || 'full';
  const speed = () => Math.max(90, 720 - (game.level - 1) * 65);

  function draw() {
    const next = () => {
      if (!bag.length) bag = [...names].sort(() => Math.random() - 0.5);
      return bag.pop();
    };
    return next();
  }

  function spawn() {
    const name = game.next;
    game.next = draw();
    const { cells, size } = shapes[name];
    game.piece = { name, cells: cells.map((point) => [...point]), x: Math.floor((columns - size) / 2), y: name === 'bar' ? -1 : 0 };
    if (!fits(game.piece.cells, game.piece.x, game.piece.y)) end();
  }

  function newGame() {
    bag = [];
    game = { grid: Array.from({ length: rows }, () => Array(columns).fill(null)), score: 0, lines: 0, level: 1, over: false, next: draw(), piece: null, clearing: null };
    spawn();
  }

  function fits(cells, px, py) {
    return cells.every(([x, y]) => {
      const gx = px + x;
      const gy = py + y;
      return gx >= 0 && gx < columns && gy < rows && (gy < 0 || !game.grid[gy][gx]);
    });
  }

  function ghostY() {
    let y = game.piece.y;
    while (fits(game.piece.cells, game.piece.x, y + 1)) y += 1;
    return y;
  }

  function paint() {
    context.fillStyle = '#070d15';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#38e1ff12';
    context.lineWidth = 1;
    for (let x = 1; x < columns; x += 1) { context.beginPath(); context.moveTo(x * cell + 0.5, 0); context.lineTo(x * cell + 0.5, canvas.height); context.stroke(); }
    for (let y = 1; y < rows; y += 1) { context.beginPath(); context.moveTo(0, y * cell + 0.5); context.lineTo(canvas.width, y * cell + 0.5); context.stroke(); }
    game.grid.forEach((line, y) => line.forEach((color, x) => {
      if (!color) return;
      const clearing = game.clearing?.includes(y);
      chamfer(context, x * cell + 2, y * cell + 2, cell - 4, clearing ? '#ffffff' : color, clearing ? 0.85 : 1);
    }));
    if (game.piece && !game.over) {
      const { color } = shapes[game.piece.name];
      const ghost = ghostY();
      game.piece.cells.forEach(([x, y]) => {
        if (ghost + y >= 0) {
          context.strokeStyle = `${color}88`;
          context.lineWidth = 2;
          context.strokeRect((game.piece.x + x) * cell + 3, (ghost + y) * cell + 3, cell - 6, cell - 6);
        }
      });
      game.piece.cells.forEach(([x, y]) => {
        if (game.piece.y + y >= 0) chamfer(context, (game.piece.x + x) * cell + 2, (game.piece.y + y) * cell + 2, cell - 4, color);
      });
    }
    nextContext.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    const preview = shapes[game.next];
    const unit = 24;
    const xs = preview.cells.map(([x]) => x);
    const ys = preview.cells.map(([, y]) => y);
    const offsetX = (nextCanvas.width - (Math.max(...xs) - Math.min(...xs) + 1) * unit) / 2 - Math.min(...xs) * unit;
    const offsetY = (nextCanvas.height - (Math.max(...ys) - Math.min(...ys) + 1) * unit) / 2 - Math.min(...ys) * unit;
    preview.cells.forEach(([x, y]) => chamfer(nextContext, offsetX + x * unit + 1, offsetY + y * unit + 1, unit - 2, preview.color));
    labels.score.textContent = String(game.score);
    labels.lines.textContent = String(game.lines);
    labels.level.textContent = String(game.level);
  }

  function setOverlay(title, detail) {
    overlay.hidden = !title;
    if (title) overlay.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
  }

  function stop(title = 'Paused', detail = 'Press Enter to continue') {
    clearTimeout(loop);
    loop = 0;
    board.classList.remove('playing');
    setOverlay(title, detail);
  }

  function schedule() {
    clearTimeout(loop);
    loop = setTimeout(tick, speed());
  }

  function start() {
    if (game.over) newGame();
    setOverlay('');
    board.classList.add('playing');
    paint();
    schedule();
  }

  function lock() {
    const { color } = shapes[game.piece.name];
    for (const [x, y] of game.piece.cells) {
      if (game.piece.y + y < 0) { end(); return; }
      game.grid[game.piece.y + y][game.piece.x + x] = color;
    }
    const full = game.grid.map((line, y) => (line.every(Boolean) ? y : -1)).filter((y) => y >= 0);
    game.piece = null;
    if (!full.length) { spawn(); return; }
    game.lines += full.length;
    game.score += lineScores[full.length] * game.level;
    game.level = Math.floor(game.lines / 10) + 1;
    const collapse = () => {
      game.clearing = null;
      game.grid = [...full.map(() => Array(columns).fill(null)), ...game.grid.filter((_, y) => !full.includes(y))];
      spawn();
    };
    if (motion() === 'off') { collapse(); return; }
    game.clearing = full;
    paint();
    clearTimeout(flash);
    flash = setTimeout(() => { collapse(); paint(); }, motion() === 'full' ? 220 : 120);
  }

  function end() {
    game.over = true;
    game.piece = null;
    if (game.score > best) {
      best = game.score;
      labels.best.textContent = String(best);
      save({ ...load(), best });
    }
    paint();
    stop('Game over', `Score ${game.score} · Press Enter to play again`);
  }

  function tick() {
    if (!game.piece) { schedule(); return; }
    if (fits(game.piece.cells, game.piece.x, game.piece.y + 1)) game.piece.y += 1;
    else lock();
    if (game.over) return;
    paint();
    schedule();
  }

  function move(dx) {
    if (game.piece && fits(game.piece.cells, game.piece.x + dx, game.piece.y)) game.piece.x += dx;
  }

  function rotate() {
    if (!game.piece || game.piece.name === 'square') return;
    const cells = rotated(game.piece);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (fits(cells, game.piece.x + kick, game.piece.y)) {
        game.piece.cells = cells;
        game.piece.x += kick;
        return;
      }
    }
  }

  function softDrop() {
    if (!game.piece) return;
    if (fits(game.piece.cells, game.piece.x, game.piece.y + 1)) {
      game.piece.y += 1;
      game.score += 1;
      schedule();
    } else {
      lock();
      if (!game.over) schedule();
    }
  }

  function hardDrop() {
    if (!game.piece) return;
    const target = ghostY();
    game.score += (target - game.piece.y) * 2;
    game.piece.y = target;
    lock();
    if (!game.over) schedule();
  }

  on(board, 'click', () => (loop ? stop() : start()));
  on(root.querySelector('[data-action="bd-new"]'), 'click', () => {
    stop('Block Drop', 'Press Enter to play');
    newGame();
    paint();
    focus(board);
  });
  on(board, 'blur', () => { if (loop) stop(); });
  on(window, 'keydown', (event) => {
    if (!loop || document.activeElement !== board) return;
    const actions = { ArrowLeft: () => move(-1), ArrowRight: () => move(1), ArrowUp: rotate, ArrowDown: softDrop, ' ': hardDrop };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
    if (!game.over) paint();
  }, { capture: true });

  newGame();
  paint();
  return {
    unmount: () => { clearTimeout(loop); clearTimeout(flash); },
    pause: () => { if (loop) stop(); },
    back() {
      if (!loop) return false;
      stop();
      return true;
    },
  };
}
