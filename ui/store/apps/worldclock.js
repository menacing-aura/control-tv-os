import { actionButton, button, escapeHTML } from '../../components/markup.js';

// World Clock: up to six cities at once, each with an analog dial and a digital time, read from the
// browser's own Intl time zone data, so daylight saving changes need no updates here.
// Edit cities toggles cities on and off. The chosen cities are saved per profile.

const maxCities = 6;
const cities = [
  { id: 'new-york', name: 'New York', zone: 'America/New_York' },
  { id: 'los-angeles', name: 'Los Angeles', zone: 'America/Los_Angeles' },
  { id: 'chicago', name: 'Chicago', zone: 'America/Chicago' },
  { id: 'denver', name: 'Denver', zone: 'America/Denver' },
  { id: 'toronto', name: 'Toronto', zone: 'America/Toronto' },
  { id: 'mexico-city', name: 'Mexico City', zone: 'America/Mexico_City' },
  { id: 'sao-paulo', name: 'São Paulo', zone: 'America/Sao_Paulo' },
  { id: 'honolulu', name: 'Honolulu', zone: 'Pacific/Honolulu' },
  { id: 'london', name: 'London', zone: 'Europe/London' },
  { id: 'paris', name: 'Paris', zone: 'Europe/Paris' },
  { id: 'berlin', name: 'Berlin', zone: 'Europe/Berlin' },
  { id: 'moscow', name: 'Moscow', zone: 'Europe/Moscow' },
  { id: 'cairo', name: 'Cairo', zone: 'Africa/Cairo' },
  { id: 'lagos', name: 'Lagos', zone: 'Africa/Lagos' },
  { id: 'johannesburg', name: 'Johannesburg', zone: 'Africa/Johannesburg' },
  { id: 'dubai', name: 'Dubai', zone: 'Asia/Dubai' },
  { id: 'mumbai', name: 'Mumbai', zone: 'Asia/Kolkata' },
  { id: 'singapore', name: 'Singapore', zone: 'Asia/Singapore' },
  { id: 'hong-kong', name: 'Hong Kong', zone: 'Asia/Hong_Kong' },
  { id: 'seoul', name: 'Seoul', zone: 'Asia/Seoul' },
  { id: 'tokyo', name: 'Tokyo', zone: 'Asia/Tokyo' },
  { id: 'sydney', name: 'Sydney', zone: 'Australia/Sydney' },
  { id: 'auckland', name: 'Auckland', zone: 'Pacific/Auckland' },
  { id: 'reykjavik', name: 'Reykjavík', zone: 'Atlantic/Reykjavik' },
];
const defaults = ['new-york', 'los-angeles', 'london', 'paris', 'tokyo', 'sydney'];
const perRow = 6;

function chosen(data) {
  const list = Array.isArray(data.cities) ? data.cities.filter((id) => cities.some((city) => city.id === id)) : defaults;
  return list.slice(0, maxCities);
}

// Wall-clock parts for a zone, from Intl, so the dial matches the digital time exactly.
function partsIn(zone, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return { hour: Number(parts.hour) % 24, minute: Number(parts.minute), second: Number(parts.second), day: Date.UTC(parts.year, parts.month - 1, parts.day) };
}

function localDay(now = new Date()) {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function offsetLabel(zone, now = new Date()) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(now)
    .find(({ type }) => type === 'timeZoneName')?.value ?? '';
  return name.replace('GMT', 'UTC') || 'UTC';
}

function dial(id) {
  const ticks = Array.from({ length: 12 }, (_, index) => {
    const major = index % 3 === 0;
    return `<line x1="50" y1="${major ? 7 : 9}" x2="50" y2="${major ? 15 : 13}" transform="rotate(${index * 30} 50 50)" class="${major ? 'wclock-major' : ''}"/>`;
  }).join('');
  return `<svg class="wclock-dial" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" class="wclock-rim"/>
    <g class="wclock-ticks">${ticks}</g>
    <line x1="50" y1="50" x2="50" y2="27" class="wclock-hour" data-wclock-hand="hour" data-city="${id}"/>
    <line x1="50" y1="50" x2="50" y2="17" class="wclock-minute" data-wclock-hand="minute" data-city="${id}"/>
    <line x1="50" y1="56" x2="50" y2="13" class="wclock-second" data-wclock-hand="second" data-city="${id}"/>
    <circle cx="50" cy="50" r="3" class="wclock-hub"/>
  </svg>`;
}

function cards(list) {
  if (!list.length) return '<p class="panel-note wclock-empty">No cities chosen. Select Edit cities to add up to six.</p>';
  return list.map((id) => {
    const city = cities.find((item) => item.id === id);
    return `<article class="wclock-card" data-city="${id}" aria-label="${escapeHTML(city.name)}">
      ${dial(id)}
      <div class="wclock-copy">
        <h3>${escapeHTML(city.name)}</h3>
        <strong class="wclock-time" data-wclock-time="${id}"></strong>
        <span class="wclock-meta" data-wclock-meta="${id}"></span>
      </div>
    </article>`;
  }).join('');
}

function picker(list) {
  const rows = [];
  for (let start = 0; start < cities.length; start += perRow) {
    rows.push(`<div class="wclock-picker-row" data-focus-row>${cities.slice(start, start + perRow).map((city) => button('wclock-city', city.id, escapeHTML(city.name), 'wclock-city',
      `aria-pressed="${list.includes(city.id)}"`)).join('')}</div>`);
  }
  return rows.join('');
}

export function render({ data }) {
  const list = chosen(data);
  return `<section class="utility-panel store-panel wclock-app" aria-label="World Clock">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Here <strong data-wclock-local></strong></span>
        <span data-wclock-count>${list.length} of ${maxCities} cities</span>
      </div>
      ${actionButton('wclock-edit', 'edit', 'Edit cities', 'globe', false, 'aria-expanded="false" data-initial-focus')}
    </div>
    <div class="wclock-grid" data-wclock-grid>${cards(list)}</div>
    <div class="wclock-picker" data-wclock-picker hidden>
      <p class="panel-note" data-wclock-hint>Choose up to six cities. Press Enter to add or remove one, then select Done.</p>
      ${picker(list)}
      <div class="action-row" data-focus-row>${actionButton('wclock-edit', 'done', 'Done', 'check', true)}</div>
    </div>
  </section>`;
}

export function mount({ root, on, save, load, focus, notify }) {
  const grid = root.querySelector('[data-wclock-grid]');
  const pickerNode = root.querySelector('[data-wclock-picker]');
  const hint = root.querySelector('[data-wclock-hint]');
  const count = root.querySelector('[data-wclock-count]');
  const local = root.querySelector('[data-wclock-local]');
  const editButton = root.querySelector('[data-action="wclock-edit"][data-id="edit"]');
  let list = chosen(load());
  let timer = 0;

  const motion = () => document.documentElement.dataset.motion || 'full';
  const timeFormat = (zone) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone });

  function tick() {
    const now = new Date();
    const today = localDay(now);
    const off = motion() === 'off';
    root.classList.toggle('wclock-no-seconds', off);
    local.textContent = timeFormat(undefined).format(now);
    for (const id of list) {
      const { zone } = cities.find((item) => item.id === id);
      const { hour, minute, second, day } = partsIn(zone, now);
      const angles = { hour: (hour % 12) * 30 + minute * 0.5, minute: minute * 6 + second * 0.1, second: second * 6 };
      if (off) angles.minute = minute * 6;
      grid.querySelectorAll(`[data-wclock-hand][data-city="${id}"]`).forEach((hand) => {
        hand.setAttribute('transform', `rotate(${angles[hand.dataset.wclockHand]} 50 50)`);
      });
      const shift = Math.round((day - today) / 86_400_000);
      const dayLabel = shift === 0 ? 'Today' : shift > 0 ? 'Tomorrow' : 'Yesterday';
      grid.querySelector(`[data-wclock-time="${id}"]`).textContent = timeFormat(zone).format(now);
      grid.querySelector(`[data-wclock-meta="${id}"]`).textContent = `${dayLabel} · ${offsetLabel(zone, now)} · ${hour >= 6 && hour < 18 ? 'Day' : 'Night'}`;
      grid.querySelector(`.wclock-card[data-city="${id}"]`).dataset.daylight = hour >= 6 && hour < 18 ? 'day' : 'night';
    }
  }

  function schedule() {
    clearTimeout(timer);
    const off = motion() === 'off';
    const now = Date.now();
    const wait = off ? 60_000 - (now % 60_000) : 1000 - (now % 1000);
    timer = setTimeout(() => { tick(); schedule(); }, wait + 20);
  }

  function redraw() {
    grid.innerHTML = cards(list);
    count.textContent = `${list.length} of ${maxCities} cities`;
    tick();
  }

  function setEditing(open) {
    pickerNode.hidden = !open;
    grid.hidden = open;
    editButton.setAttribute('aria-expanded', String(open));
    editButton.querySelector('span').textContent = open ? 'Close' : 'Edit cities';
    if (open) focus(pickerNode.querySelector('[data-action="wclock-city"]'));
    else focus(editButton);
  }

  function toggle(cityButton) {
    const { id } = cityButton.dataset;
    if (list.includes(id)) list = list.filter((item) => item !== id);
    else if (list.length >= maxCities) {
      hint.textContent = `Six cities is the most. Remove one before adding ${cities.find((item) => item.id === id).name}.`;
      notify?.('Six cities at most', { detail: 'Remove a city first', icon: 'globe', key: 'wclock-max' });
      return;
    } else list = [...list, id];
    hint.textContent = 'Choose up to six cities. Press Enter to add or remove one, then select Done.';
    cityButton.setAttribute('aria-pressed', String(list.includes(id)));
    save({ ...load(), cities: list });
    redraw();
  }

  on(editButton, 'click', () => setEditing(pickerNode.hidden));
  on(root.querySelector('[data-action="wclock-edit"][data-id="done"]'), 'click', () => setEditing(false));
  root.querySelectorAll('[data-action="wclock-city"]').forEach((cityButton) => on(cityButton, 'click', () => toggle(cityButton)));

  tick();
  schedule();
  return {
    unmount: () => clearTimeout(timer),
    pause: () => {},
    back() {
      if (pickerNode.hidden) return false;
      setEditing(false);
      return true;
    },
  };
}
