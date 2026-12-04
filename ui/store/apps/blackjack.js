import { actionButton, button } from '../../components/markup.js';

// Blackjack 21: one player against the dealer, played with the remote. Left and Right move between
// Hit, Stand, and Double; Enter presses. Chips are pretend chips with no money value. The chip count,
// the highest chip count, and the longest winning streak are saved per profile.
// Dealer stands on all 17s, blackjack pays 3:2, Double takes one card for twice the bet.

const startingChips = 500;
const bets = [10, 25, 50, 100];
const suits = {
  spades: { color: 'dark', path: '<path d="M12 2.5s-8 6-8 11a4 4 0 0 0 7 2.7L10 21.5h4l-1-5.3a4 4 0 0 0 7-2.7c0-5-8-11-8-11z"/>' },
  hearts: { color: 'red', path: '<path d="M12 21s-7.5-4.6-9.3-9.4C1.4 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.5 4.3 7.1C19.5 16.4 12 21 12 21z"/>' },
  diamonds: { color: 'red', path: '<path d="M12 2.5 19.5 12 12 21.5 4.5 12z"/>' },
  clubs: { color: 'dark', path: '<circle cx="12" cy="7.2" r="3.7"/><circle cx="7" cy="13.6" r="3.7"/><circle cx="17" cy="13.6" r="3.7"/><path d="M10.8 13h2.4l1.3 8.5h-5z"/>' },
};
const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const rankNames = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };

function suitArt(suit, className) {
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true">${suits[suit].path}</svg>`;
}

function newShoe() {
  const cards = [];
  for (let deck = 0; deck < 4; deck += 1) {
    for (const suit of Object.keys(suits)) for (const rank of ranks) cards.push({ suit, rank });
  }
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [cards[index], cards[swap]] = [cards[swap], cards[index]];
  }
  return cards;
}

export function total(hand) {
  let sum = 0;
  let aces = 0;
  for (const { rank } of hand) {
    if (rank === 'A') { aces += 1; sum += 11; } else sum += ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank);
  }
  while (sum > 21 && aces) { sum -= 10; aces -= 1; }
  return { sum, soft: aces > 0 };
}

const isBlackjack = (hand) => hand.length === 2 && total(hand).sum === 21;

function cardMarkup(card, hidden, index) {
  const delay = `style="--deal:${index}"`;
  if (hidden) return `<div class="bj-card bj-back" ${delay} role="img" aria-label="Face-down card"><span></span></div>`;
  const { suit, rank } = card;
  const pips = `${suitArt(suit, 'bj-pip')}`;
  return `<div class="bj-card bj-${suits[suit].color}" ${delay} role="img" aria-label="${rankNames[rank] ?? rank} of ${suit}">
    <span class="bj-corner">${rank}${suitArt(suit, 'bj-mini')}</span>
    <span class="bj-center">${pips}</span>
    <span class="bj-corner bj-corner-end">${rank}${suitArt(suit, 'bj-mini')}</span>
  </div>`;
}

export function render({ data }) {
  const chips = Number.isFinite(data.chips) && data.chips > 0 ? data.chips : startingChips;
  return `<section class="utility-panel store-panel game-app blackjack-app" aria-label="Blackjack 21">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Chips <strong data-bj-chips>${chips}</strong></span>
        <span>Streak <strong data-bj-streak>0</strong></span>
        <span>Best streak <strong data-bj-best-streak>${Number(data.bestStreak) || 0}</strong></span>
        <span>High chips <strong data-bj-high>${Math.max(Number(data.highChips) || 0, chips)}</strong></span>
      </div>
      ${actionButton('bj-reset', 'reset', 'Reset chips', 'refresh')}
    </div>
    <div class="bj-table">
      <div class="bj-seat" data-bj-seat="dealer">
        <p class="bj-label">Dealer <strong data-bj-total="dealer"></strong></p>
        <div class="bj-hand" data-bj-hand="dealer"></div>
      </div>
      <p class="bj-message" data-bj-message role="status" aria-live="polite">Choose a bet and press Deal.</p>
      <div class="bj-seat" data-bj-seat="player">
        <p class="bj-label">You <strong data-bj-total="player"></strong></p>
        <div class="bj-hand" data-bj-hand="player"></div>
      </div>
    </div>
    <div class="bj-controls" data-focus-row data-bj-betting>
      <span class="bj-bet-label">Bet</span>
      ${bets.map((bet) => button('bj-bet', bet, `<i aria-hidden="true"></i>${bet}`, 'bj-chip', `aria-pressed="${bet === 25}" aria-label="Bet ${bet} chips"`)).join('')}
      ${actionButton('bj-deal', 'deal', 'Deal', 'play', true, 'data-initial-focus')}
    </div>
    <div class="bj-controls" data-focus-row data-bj-playing hidden>
      ${actionButton('bj-hit', 'hit', 'Hit', 'download', true)}
      ${actionButton('bj-stand', 'stand', 'Stand', 'pause')}
      ${actionButton('bj-double', 'double', 'Double', 'check')}
    </div>
    <p class="panel-note">Pretend chips only, no money. Dealer stands on 17, blackjack pays 3:2. Left and Right choose, Enter plays.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus }) {
  const saved = load();
  const $ = (selector) => root.querySelector(selector);
  const hands = { dealer: $('[data-bj-hand="dealer"]'), player: $('[data-bj-hand="player"]') };
  const totals = { dealer: $('[data-bj-total="dealer"]'), player: $('[data-bj-total="player"]') };
  const message = $('[data-bj-message]');
  const betting = $('[data-bj-betting]');
  const playing = $('[data-bj-playing]');
  const doubleButton = $('[data-action="bj-double"]');
  let chips = Number.isFinite(saved.chips) && saved.chips > 0 ? saved.chips : startingChips;
  let highChips = Math.max(Number(saved.highChips) || 0, chips);
  let bestStreak = Number(saved.bestStreak) || 0;
  let streak = 0;
  let bet = 25;
  let shoe = newShoe();
  let round = null;

  function persist() {
    save({ chips, highChips, bestStreak });
  }

  function draw() {
    if (shoe.length < 20) shoe = newShoe();
    return shoe.pop();
  }

  function status() {
    $('[data-bj-chips]').textContent = String(chips);
    $('[data-bj-streak]').textContent = String(streak);
    $('[data-bj-best-streak]').textContent = String(bestStreak);
    $('[data-bj-high]').textContent = String(highChips);
    for (const chip of root.querySelectorAll('[data-action="bj-bet"]')) {
      const value = Number(chip.dataset.id);
      chip.setAttribute('aria-pressed', String(value === bet));
      chip.disabled = value > chips;
    }
  }

  function paint(reveal) {
    for (const seat of ['dealer', 'player']) {
      const hand = round?.[seat] ?? [];
      const hide = seat === 'dealer' && !reveal && hand.length > 1;
      hands[seat].innerHTML = hand.map((card, index) => cardMarkup(card, hide && index === 1, index)).join('');
      totals[seat].textContent = !hand.length ? '' : hide ? String(total([hand[0]]).sum) : String(total(hand).sum);
    }
  }

  function setPhase(phase) {
    betting.hidden = phase !== 'bet';
    playing.hidden = phase !== 'play';
    if (phase === 'play') doubleButton.disabled = round.player.length !== 2 || chips < bet * 2;
  }

  function deal() {
    if (bet > chips) bet = bets.filter((value) => value <= chips).at(-1) ?? bets[0];
    round = { bet, player: [draw()], dealer: [draw()] };
    round.player.push(draw());
    round.dealer.push(draw());
    paint(false);
    if (isBlackjack(round.player) || isBlackjack(round.dealer)) return finish();
    message.textContent = `Bet ${bet}. Hit, Stand, or Double?`;
    setPhase('play');
    focus($('[data-action="bj-hit"]'));
  }

  function hit() {
    round.player.push(draw());
    paint(false);
    const { sum } = total(round.player);
    if (sum > 21) return finish();
    if (sum === 21) return stand();
    message.textContent = `You have ${sum}.`;
    setPhase('play');
  }

  function stand() {
    while (total(round.dealer).sum < 17) round.dealer.push(draw());
    finish();
  }

  function double() {
    if (round.player.length !== 2 || chips < round.bet * 2) return;
    round.bet *= 2;
    round.player.push(draw());
    if (total(round.player).sum > 21) finish();
    else stand();
  }

  function finish() {
    paint(true);
    const player = total(round.player).sum;
    const dealer = total(round.dealer).sum;
    let change;
    let text;
    if (isBlackjack(round.player) && !isBlackjack(round.dealer)) { change = Math.floor(round.bet * 1.5); text = `Blackjack! +${change} chips.`; }
    else if (isBlackjack(round.dealer) && !isBlackjack(round.player)) { change = -round.bet; text = `Dealer blackjack. −${round.bet} chips.`; }
    else if (player > 21) { change = -round.bet; text = `Bust with ${player}. −${round.bet} chips.`; }
    else if (dealer > 21) { change = round.bet; text = `Dealer busts with ${dealer}. +${round.bet} chips.`; }
    else if (player > dealer) { change = round.bet; text = `${player} beats ${dealer}. +${round.bet} chips.`; }
    else if (player < dealer) { change = -round.bet; text = `Dealer wins, ${dealer} to ${player}. −${round.bet} chips.`; }
    else { change = 0; text = `Push at ${player}. Your bet comes back.`; }
    chips += change;
    if (change > 0) streak += 1; else if (change < 0) streak = 0;
    const records = [];
    if (streak > bestStreak) { bestStreak = streak; records.push('best streak'); }
    if (chips > highChips) { highChips = chips; records.push('high chips'); }
    if (chips < bets[0]) {
      chips = startingChips;
      text += ' Out of chips: the robot bank refills you to 500.';
    }
    message.textContent = `${text}${records.length ? ` New ${records.join(' and ')}!` : ''} Press Deal for the next hand.`;
    message.dataset.result = change > 0 ? 'win' : change < 0 ? 'lose' : 'push';
    persist();
    status();
    setPhase('bet');
    focus($('[data-action="bj-deal"]'));
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target || target.disabled) return;
    const { action, id } = target.dataset;
    if (action === 'bj-bet') { bet = Number(id); status(); }
    else if (action === 'bj-deal') { delete message.dataset.result; deal(); }
    else if (action === 'bj-hit' && round) hit();
    else if (action === 'bj-stand' && round) stand();
    else if (action === 'bj-double' && round) double();
    else if (action === 'bj-reset') {
      chips = startingChips;
      streak = 0;
      round = null;
      paint(false);
      persist();
      setPhase('bet');
      status();
      message.textContent = 'Chips reset to 500. Choose a bet and press Deal.';
      delete message.dataset.result;
    }
  });

  status();
  setPhase('bet');
  return {
    unmount: () => {},
    pause: () => {},
    back: () => false,
  };
}
