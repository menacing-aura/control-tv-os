import { actionButton, button } from '../../components/markup.js';

const columns = 24;
const rows = 14;
const speed = 125;
const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export function render({ data }) {
  return `<section class="utility-panel store-panel game-app snake-app" aria-label="Snake">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Score <strong data-snake-score>0</strong></span>
        <span>Best <strong data-snake-best>${Number(data.best) || 0}</strong></span>
      </div>
      ${actionButton('snake-new', 'new', 'New game', 'refresh')}
    </div>
    <div class="game-stage-row" data-focus-row>
      ${button('snake-board', 'board', `<canvas width="${columns * 20}" height="${rows * 20}" aria-hidden="true"></canvas>
        <span class="game-overlay" data-snake-overlay><strong>Snake</strong><span>Press Enter to play</span></span>`,
      'game-board snake-board', 'aria-label="Snake board. Press Enter to play, arrows to steer, Enter to pause." data-initial-focus')}
    </div>
    <p class="panel-note">Enter starts or pauses. While playing, the arrow keys steer and Esc pauses.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const board = root.querySelector('[data-action="snake-board"]');
  const canvas = board.querySelector('canvas');
  const context = canvas.getContext('2d');
  const overlay = root.querySelector('[data-snake-overlay]');
  const scoreLabel = root.querySelector('[data-snake-score]');
  const bestLabel = root.querySelector('[data-snake-best]');
  const styles = getComputedStyle(document.documentElement);
  let best = Number(load().best) || 0;
  let game;
  let loop;

  function newGame() {
    game = { snake: [[8, 7], [7, 7], [6, 7]], direction: [1, 0], queue: [], food: null, score: 0, over: false };
    placeFood();
  }

  function placeFood() {
    const free = [];
    for (let x = 0; x < columns; x += 1) {
      for (let y = 0; y < rows; y += 1) {
        if (!game.snake.some(([sx, sy]) => sx === x && sy === y)) free.push([x, y]);
      }
    }
    game.food = free[Math.floor(Math.random() * free.length)];
  }

  function draw() {
    const cell = canvas.width / columns;
    context.fillStyle = '#0c1018';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#ffffff0a';
    for (let x = 0; x < columns; x += 1) {
      for (let y = 0; y < rows; y += 1) context.fillRect(x * cell + cell / 2 - 1, y * cell + cell / 2 - 1, 2, 2);
    }
    const accent = styles.getPropertyValue('--accent').trim() || '#e3ff9a';
    context.fillStyle = '#ffb6bf';
    context.beginPath();
    context.arc(game.food[0] * cell + cell / 2, game.food[1] * cell + cell / 2, cell * 0.34, 0, Math.PI * 2);
    context.fill();
    game.snake.forEach(([x, y], index) => {
      context.globalAlpha = index === 0 ? 1 : Math.max(0.45, 1 - index / (game.snake.length + 6));
      context.fillStyle = accent;
      context.beginPath();
      context.roundRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4, 5);
      context.fill();
    });
    context.globalAlpha = 1;
    scoreLabel.textContent = String(game.score);
  }

  function setOverlay(title, detail) {
    overlay.hidden = !title;
    if (title) overlay.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
  }

  function stop(title = 'Paused', detail = 'Press Enter to continue') {
    clearInterval(loop);
    loop = null;
    board.classList.remove('playing');
    setOverlay(title, detail);
  }

  function start() {
    if (game.over) newGame();
    setOverlay('');
    board.classList.add('playing');
    clearInterval(loop);
    loop = setInterval(step, speed);
  }

  function step() {
    const next = game.queue.shift();
    if (next) game.direction = next;
    const [dx, dy] = game.direction;
    const head = [game.snake[0][0] + dx, game.snake[0][1] + dy];
    const hitWall = head[0] < 0 || head[1] < 0 || head[0] >= columns || head[1] >= rows;
    const eating = head[0] === game.food[0] && head[1] === game.food[1];
    const body = eating ? game.snake : game.snake.slice(0, -1);
    if (hitWall || body.some(([x, y]) => x === head[0] && y === head[1])) {
      game.over = true;
      if (game.score > best) {
        best = game.score;
        bestLabel.textContent = String(best);
        save({ best });
      }
      stop('Game over', `Score ${game.score} · Press Enter to play again`);
      return;
    }
    game.snake = [head, ...body];
    if (eating) {
      game.score += 1;
      placeFood();
    }
    draw();
  }

  on(board, 'click', () => (loop ? stop() : start()));
  on(root.querySelector('[data-action="snake-new"]'), 'click', () => {
    stop('Snake', 'Press Enter to play');
    newGame();
    draw();
    focus(board);
  });
  on(board, 'blur', () => { if (loop) stop(); });
  on(window, 'keydown', (event) => {
    if (!loop || document.activeElement !== board || !directions[event.key]) return;
    event.preventDefault();
    const last = game.queue.at(-1) ?? game.direction;
    const next = directions[event.key];
    if (next[0] !== -last[0] || next[1] !== -last[1]) game.queue = [...game.queue, next].slice(-3);
  }, { capture: true });

  newGame();
  draw();
  return {
    unmount: () => clearInterval(loop),
    pause: () => { if (loop) stop(); },
    back() {
      if (!loop) return false;
      stop();
      return true;
    },
  };
}
