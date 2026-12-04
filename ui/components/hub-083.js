// 0.8.3 system panels: Ambient Mode, Parental ratings & viewing hours, and User Accounts. The Sleep timer
// (Control Center › Sleep timer) and Screensaver styles (Settings › Screensaver) live in their own panels.
import { escapeHTML } from './markup.js';
import { field, hubButton, hubCard, note, row, stat } from '../core/hub.js';
import { sceneNames } from '../core/scenes.js';
import { colors } from '../core/people.js';
import { ratings } from '../store/catalog.js';

export const ambientKey = 'control-os.ambient.v1';
export const ambientDefaults = Object.freeze({ scene: 'aurora', info: 'clock', dim: 100 });
const scenes = ['aurora', 'ocean', 'embers', 'sakura-night', 'rail-sunset', 'starry-hill', 'photos', 'my-photos'];

export function readAmbient(storage = globalThis.localStorage) {
  try {
    const saved = JSON.parse(storage?.getItem(ambientKey) ?? '{}') ?? {};
    return {
      scene: scenes.includes(saved.scene) ? saved.scene : ambientDefaults.scene,
      info: ['clock', 'weather', 'none'].includes(saved.info) ? saved.info : ambientDefaults.info,
      dim: [100, 70, 40].includes(saved.dim) ? saved.dim : ambientDefaults.dim,
    };
  } catch {
    return { ...ambientDefaults };
  }
}

function saveAmbient(values) {
  try { globalThis.localStorage?.setItem(ambientKey, JSON.stringify(values)); } catch { /* private mode */ }
}

const choice = (feature, op, value, label, current) => hubButton(feature, op, value, label, value === current ? 'check' : '', false, `aria-pressed="${value === current}"`);

export const ambient = {
  id: 'ambient',
  title: 'Ambient Mode',
  glyph: 'sparkle',
  description: 'Art, scenes, your photos, the time, and the weather while you are not watching.',
  render(ctx) {
    const values = readAmbient();
    const saverIsAmbient = ctx.host.saverStyle() === 'ambient';
    const rows = [];
    for (let start = 0; start < scenes.length; start += 4) {
      rows.push(row(...scenes.slice(start, start + 4).map((scene) => choice('ambient', 'scene', scene, sceneNames[scene], values.scene))));
    }
    return `<p class="panel-copy">A calm full-screen scene with the time or weather. Original art, soft animated light, or your own pictures from Pictures and USB drives.</p>
      ${row(hubButton('ambient', 'start', '', 'Start Ambient Mode', 'sparkle', true, 'data-initial-focus'),
        hubButton('ambient', 'saver', '', `Use when idle: ${saverIsAmbient ? 'On' : 'Off'}`, 'robot', false, `aria-pressed="${saverIsAmbient}"`))}
      <h3 class="hub-heading">Scene</h3>${rows.join('')}
      <h3 class="hub-heading">Show</h3>
      ${row(choice('ambient', 'info', 'clock', 'Clock', values.info), choice('ambient', 'info', 'weather', 'Clock and weather', values.info),
        choice('ambient', 'info', 'none', 'Nothing', values.info))}
      <h3 class="hub-heading">Brightness</h3>
      ${row(choice('ambient', 'dim', '100', 'Full', String(values.dim)), choice('ambient', 'dim', '70', 'Dim', String(values.dim)),
        choice('ambient', 'dim', '40', 'Very dim', String(values.dim)))}`;
  },
  actions: {
    scene(value) { saveAmbient({ ...readAmbient(), scene: value }); },
    info(value) { saveAmbient({ ...readAmbient(), info: value }); },
    dim(value) { saveAmbient({ ...readAmbient(), dim: Number(value) }); },
    saver(_, ctx) { ctx.host.setSaverStyle(ctx.host.saverStyle() === 'ambient' ? 'robot' : 'ambient'); },
    start(_, ctx) { ctx.host.close(); ctx.host.startAmbient(readAmbient()); },
  },
};

export const parentalPlus = {
  id: 'parental-plus',
  title: 'Ratings & viewing hours',
  glyph: 'lock',
  render(ctx) {
    const parental = ctx.host.parental;
    if (!parental.enabled()) {
      return `${note('Set up a Parental controls PIN first. Ratings and viewing hours use the same PIN.')}
        ${row(hubButton('parental-plus', 'open', '', 'Parental controls', 'lock', true, 'data-initial-focus'))}`;
    }
    if (!parental.isUnlocked()) {
      return `${note('Enter the PIN in Parental controls to change these.')}
        ${row(hubButton('parental-plus', 'open', '', 'Parental controls', 'lock', true, 'data-initial-focus'))}`;
    }
    const limit = parental.rating();
    const hours = parental.hours();
    const left = ctx.host.kidsMinutesLeft();
    return `<h3 class="hub-heading">App ratings</h3>
      <p class="panel-copy">Apps rated above this level ask for the PIN on every profile. Kids, learning, and the built-in games and tools are rated Everyone; streaming services are rated Teen.</p>
      ${row(choice('parental-plus', 'rating', 'E', `Up to ${ratings.E}`, limit), choice('parental-plus', 'rating', 'T', `Up to ${ratings.T}`, limit),
        choice('parental-plus', 'rating', 'M', 'No limit', limit))}
      <h3 class="hub-heading">Kids viewing hours</h3>
      <dl class="hub-stats">${stat('Allowed', hours.on ? `${hours.from}–${hours.to}` : 'Any time')}${stat('Screen time left today', left === null ? 'No daily limit' : `${left} min`)}</dl>
      ${row(hubButton('parental-plus', 'hours', 'toggle', hours.on ? 'Turn hours off' : 'Turn hours on', 'clock', !hours.on, `aria-pressed="${hours.on}"`),
        hubButton('parental-plus', 'shift', 'from:-60', 'Start earlier', 'chevron-left'), hubButton('parental-plus', 'shift', 'from:60', 'Start later', 'chevron-right'),
        hubButton('parental-plus', 'shift', 'to:-60', 'End earlier', 'chevron-left'), hubButton('parental-plus', 'shift', 'to:60', 'End later', 'chevron-right'))}
      ${note('Outside these hours the Kids profile can stay on Home but cannot open apps or videos. The daily screen-time limit is in Parental controls.')}`;
  },
  actions: {
    open(_, ctx) { ctx.host.close(); ctx.host.openParental(); },
    rating(value, ctx) { ctx.host.parental.setRating(value); },
    hours(_, ctx) { ctx.host.parental.setHours({ on: !ctx.host.parental.hours().on }); },
    shift(value, ctx) {
      const [key, step] = value.split(':');
      const hours = ctx.host.parental.hours();
      const [h, m] = hours[key].split(':').map(Number);
      const total = (h * 60 + m + Number(step) + 1440) % 1440;
      ctx.host.parental.setHours({ [key]: `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}` });
    },
  },
};

export const accounts = {
  id: 'accounts',
  title: 'People',
  glyph: 'profile',
  description: 'Each person gets their own apps, Home, settings, watch history, and recommendations.',
  render(ctx) {
    const { people } = ctx.host;
    const list = people.list();
    const active = people.active();
    const { apps, titles, history } = ctx.host.forYou();
    return `<p class="panel-copy">Everyone in the house can have their own Main profile: apps, Home, favorites, settings, watch history, and suggestions.
        Switching restarts the interface with that person's things.</p>
      ${row(...list.map((person) => hubCard('accounts', person.active ? 'noop' : 'switch', person.id, person.name,
        person.active ? 'Using now' : 'OK to switch', person.color, person.active)))}
      <form class="hub-form" data-hub-submit="accounts:add">${field('person', 'New person’s name', '', 'maxlength="24"')}</form>
      ${row(hubButton('accounts', 'add', '', 'Add person', 'profile'),
        ...list.filter((person) => !person.active).map((person) => hubButton('accounts', 'remove', person.id, `Remove ${person.name}`, 'trash')))}
      <h3 class="hub-heading">For ${escapeHTML(active.name)}</h3>
      ${apps.length ? row(...apps.slice(0, 4).map((app) => hubCard('accounts', 'app', app.id, app.name, app.meta ?? '', 'apps'))) : ''}
      ${titles.length ? row(...titles.slice(0, 4).map((item) => hubCard('accounts', 'play', item.id, item.title, item.meta ?? '', 'media'))) : ''}
      <h3 class="hub-heading">Watch history</h3>
      ${history.length ? history.slice(0, 6).map((item) => row(hubCard('accounts', 'play', item.id, item.title,
        item.progress ? `${item.progress}% watched` : 'Watched', 'media'))).join('') + row(hubButton('accounts', 'clear', '', 'Clear watch history', 'trash'))
        : note('Nothing watched yet.')}`;
  },
  actions: {
    noop() {},
    switch(id, ctx) {
      if (ctx.host.people.switchTo(id)) {
        ctx.notify('Switching person', { detail: 'Restarting with their apps and settings', icon: 'profile', key: 'people' });
        setTimeout(() => globalThis.location.reload(), 400);
      }
    },
    add(_, ctx) {
      const name = ctx.field('person').trim();
      const id = ctx.host.people.add(name, colors[ctx.host.people.list().length % colors.length]);
      ctx.notify(id ? `${name} added` : 'Could not add', { detail: id ? 'Choose their name to switch to them' : 'Names are 1 to 24 characters; up to 6 people', icon: 'profile', key: 'people' });
      const input = ctx.root()?.querySelector('[data-hub-field="person"]');
      if (input && id) input.value = '';
    },
    remove(id, ctx) { ctx.host.people.remove(id); },
    app(id, ctx) { ctx.host.close(); ctx.host.launchApp(id); },
    play(id, ctx) { ctx.host.close(); ctx.host.openMedia(id); },
    clear(_, ctx) { ctx.host.clearWatchHistory(); },
  },
};

export const features083 = [ambient, parentalPlus, accounts];
