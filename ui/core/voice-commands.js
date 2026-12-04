// 0.8 Voice Assistant: turns a spoken or typed sentence into one Control Room TV OS command. Pure and offline,
// so the same parser serves the TV microphone, the phone remote's command box, and typed commands.
//
//   parseCommand('open YouTube', { apps }) -> { type: 'open', id: 'store-youtube', name: 'YouTube' }
//   'volume 30' -> { type: 'volume', value: 30 }      'volume up' -> { type: 'volume-step', value: 10 }
//   'play my movie' -> { type: 'resume' }              'play Beyond the Blue' -> { type: 'play', id }
//   'mute' / 'unmute', 'go home', 'open settings', 'search cats', 'sleep in 30 minutes', 'cancel sleep',
//   'brightness 40', 'show recent apps', 'screensaver', 'pause' / 'resume playback'
//   0.8.5: 'open file manager', 'network shares', 'game mode on' / 'turn off game mode', 'show fps',
//   'accessibility center', 'developer mode'
const numbers = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };

export function normalize(text) {
  return String(text ?? '').toLocaleLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}%+ ]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function number(text) {
  const digits = text.match(/\d{1,3}/);
  if (digits) return Number(digits[0]);
  let total = null;
  for (const word of text.split(' ')) {
    if (Object.hasOwn(numbers, word)) total = (total ?? 0) + numbers[word];
  }
  return total;
}

function bestMatch(phrase, items, nameOf) {
  if (!phrase) return null;
  let best = null;
  for (const item of items) {
    const names = nameOf(item).map(normalize).filter(Boolean);
    for (const name of names) {
      const score = name === phrase ? 3 : name.startsWith(phrase) || phrase.startsWith(name) ? 2
        : name.split(' ').includes(phrase) || (phrase.length >= 4 && name.includes(phrase)) ? 1 : 0;
      if (score && (!best || score > best.score)) best = { item, score };
    }
  }
  return best?.item ?? null;
}

const clamp = (value) => Math.max(0, Math.min(100, value));

export function parseCommand(text, { apps = [], titles = [] } = {}) {
  const words = normalize(text).replace(/^(hey control|ok control|control) /, '').replace(/ please$/, '');
  if (!words) return { type: 'unknown', text: '' };
  if (/^(go )?(back )?home$|^go to home( screen)?$/.test(words)) return { type: 'home' };
  if (/^(un ?mute|sound on)$/.test(words)) return { type: 'mute', value: false };
  if (/^(mute|silence|sound off)$/.test(words)) return { type: 'mute', value: true };
  if (/^(turn (the )?)?(volume|sound) (up|louder)$|^louder$/.test(words)) return { type: 'volume-step', value: 10 };
  if (/^(turn (the )?)?(volume|sound) (down|lower|quieter)$|^quieter$/.test(words)) return { type: 'volume-step', value: -10 };
  if (/^(set )?(the )?volume( to| at)? /.test(words)) {
    const value = number(words);
    if (value !== null) return { type: 'volume', value: clamp(value) };
  }
  if (/^(set )?(the )?brightness( to| at)? /.test(words)) {
    const value = number(words);
    if (value !== null) return { type: 'brightness', value: clamp(value) };
  }
  if (/^(cancel|stop|turn off) (the )?sleep( timer)?$/.test(words)) return { type: 'sleep', minutes: 0 };
  if (/^(sleep|turn off|go to sleep)( in| after)? /.test(words) || /^sleep timer/.test(words)) {
    const value = number(words);
    if (value) return { type: 'sleep', minutes: /hour/.test(words) ? value * 60 : value };
  }
  if (/^(show )?(recent|recent apps|switch apps?|app switcher)$/.test(words)) return { type: 'recent' };
  if (/^(start )?(the )?screensaver$/.test(words)) return { type: 'screensaver' };
  if (/^(picture in picture|pip|mini player)$/.test(words)) return { type: 'pip' };
  if (/^split( the)? screen$/.test(words)) return { type: 'split' };
  // 0.8.5
  const game = words.match(/^(?:turn |switch )?(on|off)? ?game mode ?(on|off)?$/);
  if (game && (game[1] || game[2])) return { type: 'game', value: (game[1] || game[2]) === 'on' };
  if (/^(start|enter|turn on) game mode$|^game mode$/.test(words)) return { type: 'game', value: true };
  if (/^(show|hide|toggle) (the )?(fps|frame rate|performance overlay|stats)( overlay)?$|^fps$/.test(words)) return { type: 'overlay' };
  const panel = words.match(/^(?:open |show |go to )?(?:the )?(file manager|files|my files|network shares?|shares|nas|accessibility( center| centre)?|developer( mode| options)?|dev mode|game mode settings)$/);
  if (panel) {
    const name = panel[1];
    const id = /^(file manager|files|my files)$/.test(name) ? 'files' : /shares?$|^nas$/.test(name) ? 'shares'
      : name.startsWith('accessibility') ? 'accessibility-center' : name.startsWith('game') ? 'game' : 'developer';
    return { type: 'panel', id };
  }
  if (/^(pause|stop)( playback| it| the video)?$/.test(words)) return { type: 'media', action: 'pause' };
  if (/^(resume|continue|keep playing)( playback| watching)?$/.test(words)) return { type: 'resume' };
  if (/^play (my|the last|what i was watching)( movie| show| video)?$/.test(words) || words === 'play') return { type: 'resume' };
  const search = words.match(/^(search( for)?|find|look for) (.+)$/);
  if (search) return { type: 'search', query: search[3] };
  const play = words.match(/^(play|watch|put on) (.+)$/);
  if (play) {
    const title = bestMatch(play[2], titles, (item) => [item.title]);
    if (title) return { type: 'play', id: title.id, name: title.title };
    const app = bestMatch(play[2].replace(/^on /, ''), apps, (item) => [item.name, ...(item.keywords ?? '').split(' ')]);
    if (app) return { type: 'open', id: app.id, name: app.name };
    return { type: 'search', query: play[2] };
  }
  const open = words.match(/^(open|launch|start|go to|show|run) (the )?(.+?)( app)?$/);
  if (open) {
    const target = open[3];
    if (/^settings?$/.test(target)) return { type: 'open', id: 'app-settings', name: 'Settings' };
    const app = bestMatch(target, apps, (item) => [item.name, ...(item.keywords ?? '').split(' ').filter((word) => word.length > 3)]);
    if (app) return { type: 'open', id: app.id, name: app.name };
    return { type: 'unknown', text: words };
  }
  const app = bestMatch(words, apps, (item) => [item.name]);
  if (app) return { type: 'open', id: app.id, name: app.name };
  return { type: 'unknown', text: words };
}

export const examples = ['Open YouTube', 'Volume 30', 'Play my movie', 'Go home', 'Sleep in 30 minutes', 'Search nature'];
