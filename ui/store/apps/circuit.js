import { actionButton, button } from '../../components/markup.js';

// Circuit Match: a 4x4 memory game. Arrow keys move between tiles, Enter flips one.
// Eight pairs of robot and circuit symbols; the best game (fewest moves) is saved per profile.

const symbols = {
  robot: '<rect x="5" y="7" width="14" height="11" rx="2.5"/><path d="M12 7V4"/><circle cx="12" cy="3.5" r="1.2" fill="currentColor"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="15" cy="12" r="1.3" fill="currentColor"/><path d="M9.5 15.5h5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 7V4m4 3V4m-4 16v-3m4 3v-3M7 10H4m3 4H4m16-4h-3m3 4h-3"/>',
  resistor: '<path d="M2.5 12h4l1.5-4 3 8 3-8 3 8 1.5-4h4"/>',
  bolt: '<path d="M13.5 2.5 5.5 13.5h6l-1 8 8-11h-6z"/>',
  antenna: '<path d="M12 21V10m-5.5 1a7.5 7.5 0 0 1 0-8m11 8a7.5 7.5 0 0 0 0-8M9 9a3.5 3.5 0 0 1 0-4m6 4a3.5 3.5 0 0 0 0-4"/><circle cx="12" cy="7" r="1.3" fill="currentColor"/>',
  battery: '<rect x="3" y="7.5" width="16" height="9" rx="1.5"/><path d="M21 10.5v3M6.5 10.5v3m3.5-3v3m3.5-3v3"/>',
  eye: '<rect x="3" y="8" width="18" height="8" rx="4"/><rect x="9" y="10" width="6" height="4" rx="2" fill="currentColor"/>',
};
const names = Object.keys(symbols);

function drawing(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name]}</svg>`;
}

function shuffle(list) {
  const result = [...list];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export function render({ data }) {
  const best = Number(data.best) || 0;
  const rows = [0, 4, 8, 12].map((start) => `<div class="circuit-row" data-focus-row>${[0, 1, 2, 3].map((offset) => {
    const index = start + offset;
    return button('circuit-card', index, '<span class="circuit-back"></span><span data-circuit-face></span>', 'circuit-card',
      `data-state="closed" aria-label="Tile ${index + 1}, face down" ${index === 0 ? 'data-initial-focus' : ''}`);
  }).join('')}</div>`).join('');
  return `<section class="utility-panel store-panel game-app circuit-app" aria-label="Circuit Match">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Moves <strong data-circuit-moves>0</strong></span>
        <span>Pairs <strong data-circuit-pairs>0</strong>/8</span>
        <span>Best <strong data-circuit-best>${best || '—'}</strong></span>
      </div>
      ${actionButton('circuit-new', 'new', 'New game', 'refresh')}
    </div>
    <div class="circuit-board" role="group" aria-label="Circuit Match tiles">${rows}</div>
    <p class="panel-note" data-circuit-note>Arrows move, Enter flips a tile. Match all eight pairs in as few moves as you can.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const cards = [...root.querySelectorAll('[data-action="circuit-card"]')];
  const movesLabel = root.querySelector('[data-circuit-moves]');
  const pairsLabel = root.querySelector('[data-circuit-pairs]');
  const bestLabel = root.querySelector('[data-circuit-best]');
  const note = root.querySelector('[data-circuit-note]');
  let best = Number(load().best) || 0;
  let game;
  let hideTimer = 0;

  function paint(index) {
    const card = cards[index];
    const state = game.done.has(index) ? 'done' : game.open.includes(index) ? 'open' : 'closed';
    card.dataset.state = state;
    card.querySelector('[data-circuit-face]').innerHTML = state === 'closed' ? '' : drawing(game.deck[index]);
    card.setAttribute('aria-label', state === 'closed' ? `Tile ${index + 1}, face down`
      : `Tile ${index + 1}, ${game.deck[index]}${state === 'done' ? ', matched' : ''}`);
  }

  function status() {
    movesLabel.textContent = String(game.moves);
    pairsLabel.textContent = String(game.done.size / 2);
  }

  function newGame() {
    clearTimeout(hideTimer);
    game = { deck: shuffle([...names, ...names]), open: [], done: new Set(), moves: 0 };
    cards.forEach((_, index) => paint(index));
    status();
    note.textContent = 'Arrows move, Enter flips a tile. Match all eight pairs in as few moves as you can.';
  }

  function closeOpen() {
    clearTimeout(hideTimer);
    const shown = game.open;
    game.open = [];
    shown.forEach(paint);
  }

  function flip(index) {
    if (game.done.has(index) || game.open.includes(index)) return;
    if (game.open.length === 2) closeOpen();
    game.open.push(index);
    paint(index);
    if (game.open.length < 2) return;
    game.moves += 1;
    const [a, b] = game.open;
    if (game.deck[a] === game.deck[b]) {
      game.done.add(a);
      game.done.add(b);
      game.open = [];
      paint(a);
      paint(b);
      if (game.done.size === cards.length) finish();
    } else hideTimer = setTimeout(closeOpen, 900);
    status();
  }

  function finish() {
    const record = !best || game.moves < best;
    if (record) {
      best = game.moves;
      bestLabel.textContent = String(best);
      save({ best });
    }
    note.textContent = `All pairs matched in ${game.moves} moves${record ? ' · New best!' : ''}. Select New game to play again.`;
    focus(root.querySelector('[data-action="circuit-new"]'));
  }

  cards.forEach((card, index) => on(card, 'click', () => flip(index)));
  on(root.querySelector('[data-action="circuit-new"]'), 'click', () => {
    newGame();
    focus(cards[0]);
  });

  newGame();
  return {
    unmount: () => clearTimeout(hideTimer),
    pause: () => {},
    back: () => false,
  };
}
