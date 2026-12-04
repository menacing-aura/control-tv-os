// Easter eggs (Settings › System › Easter eggs, on by default).
//
// "What's 9 + 10?" "21." Calculator answers 9 + 10 with 21 (and a button for the real answer),
// Search shows a 21 card for "9+10", and pressing 9, 1, 0 quickly on Home makes the robot core
// flash 21. With animations Reduced or Off the flash is a still card.

const sequence = '910';
const sequenceWindow = 1200;
const showFor = 2600;

export const nineTenToast = 'What’s 9 + 10? 21.';

// "9+10", "9 + 10", "9 plus 10", "9+10=", "910" and the like.
export function isNineTen(query) {
  return /^\s*9\s*(\+|plus|and)?\s*10\s*(=|\?)?\s*$/i.test(String(query ?? ''));
}

export function eggsEnabled(settings) {
  return settings?.easterEggs !== false;
}

// Collects number presses on Home. Returns true when it took the key. Keys that turn out not to be
// 9-1-0 are handed back through flush(keys) so quick search still gets them, in order.
export function createDigitSequence({ onMatch, flush }) {
  let buffer = '';
  let timer = 0;

  function release() {
    clearTimeout(timer);
    const keys = buffer;
    buffer = '';
    if (keys) flush(keys);
  }

  return {
    press(key) {
      if (!buffer && key !== sequence[0]) return false;
      buffer += key;
      clearTimeout(timer);
      if (buffer === sequence) {
        buffer = '';
        onMatch();
        return true;
      }
      if (!sequence.startsWith(buffer)) {
        release();
        return true;
      }
      timer = setTimeout(release, sequenceWindow);
      return true;
    },
    cancel() {
      clearTimeout(timer);
      buffer = '';
    },
  };
}

// The robot core flashes 21 over Home. coreMarkup is views.robotCore() so the art matches the theme.
export function showTwentyOne(document, coreMarkup) {
  document.querySelector('.egg-21')?.remove();
  const node = document.createElement('div');
  node.className = 'egg-21';
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', '21');
  node.innerHTML = `<div class="egg-21-core">${coreMarkup.replaceAll('core-eye-gradient', 'egg-eye-gradient').replace(/<p class="core-readout">[\s\S]*?<\/p>/, '')}
      <strong class="egg-21-number">21</strong></div>
    <p class="egg-21-caption">9 + 10 = 21 <small>(nineteen, actually)</small></p>`;
  document.body.append(node);
  const motion = document.documentElement.dataset.motion;
  const leave = () => {
    if (motion === 'off' || !node.isConnected) { node.remove(); return; }
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 300);
  };
  setTimeout(leave, showFor);
  return node;
}
