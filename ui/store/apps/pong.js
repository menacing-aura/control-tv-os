import { actionButton, button } from '../../components/markup.js';

// Mech Pong: paddle tennis against a robot or a second player on the same remote or keyboard.
// Against the robot, Up and Down (or W and S) move your paddle on the left.
// With two players, the left player uses W and S or Channel + and −, and the right player uses
// Up and Down. First to 7 wins. Wins and losses against the robot are saved per profile.

const width = 960;
const height = 540;
const paddle = { width: 16, height: 96, speed: 520 };
const target = 7;
const levels = {
  easy: { label: 'Easy', speed: 250, reaction: 0.32, error: 70 },
  normal: { label: 'Normal', speed: 360, reaction: 0.18, error: 38 },
  hard: { label: 'Hard', speed: 470, reaction: 0.08, error: 14 },
};
const modes = [
  { id: 'robot-easy', label: 'Robot · Easy' },
  { id: 'robot-normal', label: 'Robot · Normal' },
  { id: 'robot-hard', label: 'Robot · Hard' },
  { id: 'two', label: '2 players' },
];

export function render({ data }) {
  const mode = modes.some(({ id }) => id === data.mode) ? data.mode : 'robot-normal';
  return `<section class="utility-panel store-panel game-app pong-app" aria-label="Mech Pong">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Robot record <strong data-pong-record>${Number(data.wins) || 0}–${Number(data.losses) || 0}</strong></span>
        <span>Best streak <strong data-pong-streak>${Number(data.bestStreak) || 0}</strong></span>
      </div>
      <div class="pong-modes" role="group" aria-label="Opponent">
        ${modes.map(({ id, label }) => button('pong-mode', id, label, 'pong-mode', `aria-pressed="${id === mode}"`)).join('')}
      </div>
    </div>
    <div class="game-stage-row" data-focus-row>
      ${button('pong-board', 'board', `<canvas width="${width}" height="${height}" aria-hidden="true"></canvas>
        <span class="game-overlay" data-pong-overlay><strong>Mech Pong</strong><span>Press Enter to serve</span></span>`,
      'game-board pong-board', 'aria-label="Mech Pong court. Press Enter to play or pause." data-initial-focus')}
    </div>
    <p class="panel-note" data-pong-note></p>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const board = root.querySelector('[data-action="pong-board"]');
  const canvas = board.querySelector('canvas');
  const context = canvas.getContext('2d');
  const overlay = root.querySelector('[data-pong-overlay]');
  const note = root.querySelector('[data-pong-note]');
  const recordLabel = root.querySelector('[data-pong-record]');
  const streakLabel = root.querySelector('[data-pong-streak]');
  const modeButtons = [...root.querySelectorAll('[data-action="pong-mode"]')];
  const held = new Map();
  let record = { wins: 0, losses: 0, streak: 0, bestStreak: 0, mode: 'robot-normal', ...load() };
  let mode = modes.some(({ id }) => id === record.mode) ? record.mode : 'robot-normal';
  let game;
  let frame = 0;
  let last = 0;
  let serveTimer = 0;
  let trail = [];

  const motion = () => document.documentElement.dataset.motion || 'full';
  const robot = () => (mode === 'two' ? null : levels[mode.replace('robot-', '')]);

  function describe() {
    note.textContent = mode === 'two'
      ? 'Left player: W and S, or Channel + and −. Right player: Up and Down. Enter pauses. First to 7 wins.'
      : 'You play on the left: Up and Down (or W and S). Enter pauses. First to 7 wins.';
  }

  function resetBall(direction) {
    const angle = (Math.random() * 0.8 - 0.4);
    game.ball = { x: width / 2, y: height / 2, vx: Math.cos(angle) * 380 * direction, vy: Math.sin(angle) * 380, waiting: true };
    trail = [];
    clearTimeout(serveTimer);
    serveTimer = setTimeout(() => { if (game) game.ball.waiting = false; }, 700);
  }

  function newGame() {
    game = { left: { y: height / 2, score: 0 }, right: { y: height / 2, score: 0, aim: height / 2, think: 0 }, over: false, ball: null };
    resetBall(Math.random() < 0.5 ? -1 : 1);
  }

  function chamferRect(x, y, w, h, cut, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x + cut, y);
    context.lineTo(x + w, y);
    context.lineTo(x + w, y + h - cut);
    context.lineTo(x + w - cut, y + h);
    context.lineTo(x, y + h);
    context.lineTo(x, y + cut);
    context.closePath();
    context.fill();
  }

  function draw() {
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#38e1ff';
    context.fillStyle = '#070d15';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#38e1ff14';
    context.lineWidth = 1;
    for (let x = 40; x < width; x += 40) { context.beginPath(); context.moveTo(x + 0.5, 0); context.lineTo(x + 0.5, height); context.stroke(); }
    for (let y = 30; y < height; y += 40) { context.beginPath(); context.moveTo(0, y + 0.5); context.lineTo(width, y + 0.5); context.stroke(); }
    context.setLineDash([14, 14]);
    context.strokeStyle = '#38e1ff55';
    context.lineWidth = 3;
    context.beginPath(); context.moveTo(width / 2, 10); context.lineTo(width / 2, height - 10); context.stroke();
    context.setLineDash([]);
    context.font = '600 72px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillStyle = '#e7f4ff';
    context.fillText(String(game.left.score), width / 2 - 90, 92);
    context.fillText(String(game.right.score), width / 2 + 90, 92);
    context.font = '600 18px system-ui, sans-serif';
    context.fillStyle = '#8fa3bb';
    context.fillText(mode === 'two' ? 'PLAYER 1' : 'YOU', width / 2 - 90, 122);
    context.fillText(mode === 'two' ? 'PLAYER 2' : `ROBOT · ${levels[mode.replace('robot-', '')].label.toUpperCase()}`, width / 2 + 90, 122);
    chamferRect(28, game.left.y - paddle.height / 2, paddle.width, paddle.height, 6, accent);
    chamferRect(width - 28 - paddle.width, game.right.y - paddle.height / 2, paddle.width, paddle.height, 6, mode === 'two' ? '#ffd166' : '#ff7f8e');
    if (mode !== 'two') {
      context.fillStyle = '#070d15';
      context.fillRect(width - 28 - paddle.width + 5, game.right.y - 10, 6, 6);
      context.fillRect(width - 28 - paddle.width + 5, game.right.y + 4, 6, 6);
    }
    if (motion() === 'full') {
      trail.forEach(([x, y], index) => {
        context.globalAlpha = (index + 1) / (trail.length + 1) * 0.35;
        context.fillStyle = accent;
        context.fillRect(x - 7, y - 7, 14, 14);
      });
      context.globalAlpha = 1;
    }
    const { x, y } = game.ball;
    context.fillStyle = '#ffffff';
    context.save();
    context.translate(x, y);
    context.rotate(Math.PI / 4);
    context.fillRect(-9, -9, 18, 18);
    context.restore();
  }

  function setOverlay(title, detail) {
    overlay.hidden = !title;
    if (title) overlay.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
  }

  function stop(title = 'Paused', detail = 'Press Enter to continue') {
    cancelAnimationFrame(frame);
    frame = 0;
    held.clear();
    board.classList.remove('playing');
    setOverlay(title, detail);
  }

  function start() {
    if (game.over) newGame();
    setOverlay('');
    board.classList.add('playing');
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(step);
  }

  const clamp = (value) => Math.min(height - paddle.height / 2 - 6, Math.max(paddle.height / 2 + 6, value));

  function steer(side, dt) {
    const up = side === 'left'
      ? held.has('w') || held.has('PageUp') || held.has('ChannelUp') || (mode !== 'two' && held.has('ArrowUp'))
      : held.has('ArrowUp');
    const down = side === 'left'
      ? held.has('s') || held.has('PageDown') || held.has('ChannelDown') || (mode !== 'two' && held.has('ArrowDown'))
      : held.has('ArrowDown');
    game[side].y = clamp(game[side].y + ((down ? 1 : 0) - (up ? 1 : 0)) * paddle.speed * dt);
  }

  function think(dt) {
    const level = robot();
    const right = game.right;
    right.think -= dt;
    if (right.think <= 0) {
      right.think = level.reaction;
      const { ball } = game;
      if (ball.vx > 0) {
        let y = ball.y + ball.vy * ((width - 44 - ball.x) / ball.vx);
        while (y < 0 || y > height) y = y < 0 ? -y : 2 * height - y;
        right.aim = y + (Math.random() * 2 - 1) * level.error;
      } else right.aim = height / 2;
    }
    const delta = right.aim - right.y;
    right.y = clamp(right.y + Math.sign(delta) * Math.min(Math.abs(delta), level.speed * dt));
  }

  function bounce(side) {
    const { ball } = game;
    const offset = (ball.y - game[side].y) / (paddle.height / 2);
    const speed = Math.min(900, Math.hypot(ball.vx, ball.vy) * 1.05);
    const angle = offset * 0.9;
    ball.vx = Math.cos(angle) * speed * (side === 'left' ? 1 : -1);
    ball.vy = Math.sin(angle) * speed;
  }

  function point(side) {
    game[side].score += 1;
    if (game[side].score >= target) {
      finish(side);
      return;
    }
    resetBall(side === 'left' ? 1 : -1);
  }

  function finish(side) {
    game.over = true;
    let detail;
    if (mode === 'two') detail = `${side === 'left' ? 'Player 1' : 'Player 2'} wins ${game[side].score}–${game[side === 'left' ? 'right' : 'left'].score}`;
    else {
      const won = side === 'left';
      record.wins += won ? 1 : 0;
      record.losses += won ? 0 : 1;
      record.streak = won ? record.streak + 1 : 0;
      record.bestStreak = Math.max(record.bestStreak, record.streak);
      save({ ...record, mode });
      recordLabel.textContent = `${record.wins}–${record.losses}`;
      streakLabel.textContent = String(record.bestStreak);
      detail = won ? `You beat the robot ${game.left.score}–${game.right.score}` : `The robot wins ${game.right.score}–${game.left.score}`;
    }
    draw();
    stop(mode === 'two' ? 'Game over' : (side === 'left' ? 'You win' : 'Robot wins'), `${detail} · Press Enter to play again`);
  }

  function step(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    steer('left', dt);
    if (mode === 'two') steer('right', dt);
    else think(dt);
    const { ball } = game;
    if (!ball.waiting) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.y < 9 || ball.y > height - 9) {
        ball.y = ball.y < 9 ? 9 : height - 9;
        ball.vy *= -1;
      }
      const leftFace = 28 + paddle.width;
      const rightFace = width - 28 - paddle.width;
      if (ball.vx < 0 && ball.x - 9 <= leftFace && ball.x > 20 && Math.abs(ball.y - game.left.y) <= paddle.height / 2 + 9) {
        ball.x = leftFace + 9;
        bounce('left');
      } else if (ball.vx > 0 && ball.x + 9 >= rightFace && ball.x < width - 20 && Math.abs(ball.y - game.right.y) <= paddle.height / 2 + 9) {
        ball.x = rightFace - 9;
        bounce('right');
      }
      trail = [...trail, [ball.x, ball.y]].slice(-6);
      if (ball.x < -20) point('right');
      else if (ball.x > width + 20) point('left');
    }
    if (game.over) return;
    draw();
    frame = requestAnimationFrame(step);
  }

  function chooseMode(id) {
    mode = id;
    modeButtons.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.id === id)));
    save({ ...record, mode });
    describe();
    stop(modes.find((item) => item.id === id).label, 'Press Enter to serve');
    newGame();
    draw();
  }

  const controlKeys = new Set(['ArrowUp', 'ArrowDown', 'w', 's', 'PageUp', 'PageDown', 'ChannelUp', 'ChannelDown']);
  const normalize = (key) => (key.length === 1 ? key.toLowerCase() : key);

  on(board, 'click', () => (frame ? stop() : start()));
  modeButtons.forEach((item) => on(item, 'click', () => chooseMode(item.dataset.id)));
  on(board, 'blur', () => { if (frame) stop(); });
  on(window, 'keydown', (event) => {
    if (!frame || document.activeElement !== board) return;
    const key = normalize(event.key);
    if (!controlKeys.has(key)) return;
    event.preventDefault();
    held.set(key, true);
  }, { capture: true });
  on(window, 'keyup', (event) => {
    const key = normalize(event.key);
    if (held.delete(key) && frame) event.preventDefault();
  }, { capture: true });

  describe();
  newGame();
  draw();
  return {
    unmount: () => { cancelAnimationFrame(frame); clearTimeout(serveTimer); },
    pause: () => { if (frame) stop(); },
    back() {
      if (!frame) return false;
      stop();
      return true;
    },
  };
}
