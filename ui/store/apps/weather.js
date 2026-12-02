import { actionButton, button, escapeHTML } from '../../components/markup.js';
import { icon } from '../../scripts/icons.js';

const cities = [
  { id: 'new-york', name: 'New York', latitude: 40.71, longitude: -74.01 },
  { id: 'london', name: 'London', latitude: 51.51, longitude: -0.13 },
  { id: 'tokyo', name: 'Tokyo', latitude: 35.68, longitude: 139.69 },
  { id: 'sydney', name: 'Sydney', latitude: -33.87, longitude: 151.21 },
  { id: 'toronto', name: 'Toronto', latitude: 43.65, longitude: -79.38 },
  { id: 'cape-town', name: 'Cape Town', latitude: -33.92, longitude: 18.42 },
];

const codes = [
  [[0], 'Clear', 'sun'], [[1, 2], 'Partly cloudy', 'weather'], [[3], 'Cloudy', 'cloud'], [[45, 48], 'Fog', 'fog'],
  [[51, 53, 55, 56, 57], 'Drizzle', 'rain'], [[61, 63, 65, 66, 67, 80, 81, 82], 'Rain', 'rain'],
  [[71, 73, 75, 77, 85, 86], 'Snow', 'snow'], [[95, 96, 99], 'Thunderstorm', 'storm'],
];

function condition(code) {
  const match = codes.find(([list]) => list.includes(code));
  return match ? { label: match[1], glyph: match[2] } : { label: 'Unknown', glyph: 'weather' };
}

function endpoint(city, unit) {
  const query = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min',
    temperature_unit: unit === 'f' ? 'fahrenheit' : 'celsius',
    wind_speed_unit: unit === 'f' ? 'mph' : 'kmh',
    timezone: 'auto',
    forecast_days: '5',
  });
  return `https://api.open-meteo.com/v1/forecast?${query}`;
}

function cityRow(selected) {
  return `<div class="library-tabs weather-cities" data-focus-row>
    ${cities.map(({ id, name }) => button('weather-city', id, name, 'media-tab',
      `aria-pressed="${id === selected}" ${id === selected ? 'data-initial-focus' : ''}`)).join('')}
  </div>`;
}

function forecastView(entry, unit) {
  const { forecast, time } = entry;
  const now = forecast.current;
  const current = condition(now.weather_code);
  const degree = unit === 'f' ? '°F' : '°C';
  const wind = unit === 'f' ? 'mph' : 'km/h';
  const day = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const days = forecast.daily.time.map((date, index) => {
    const item = condition(forecast.daily.weather_code[index]);
    return `<div class="weather-day">
      <span class="card-meta">${index === 0 ? 'Today' : day.format(new Date(`${date}T12:00`))}</span>
      ${icon(item.glyph, 'weather-day-icon')}
      <strong>${Math.round(forecast.daily.temperature_2m_max[index])}°</strong>
      <span class="card-meta">${Math.round(forecast.daily.temperature_2m_min[index])}°</span>
    </div>`;
  }).join('');
  const updated = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(time);
  return `<div class="weather-now">
      ${icon(current.glyph, 'weather-now-icon')}
      <div>
        <p class="weather-temp">${Math.round(now.temperature_2m)}<span>${degree}</span></p>
        <p class="weather-condition">${current.label}</p>
      </div>
      <dl class="store-facts weather-facts">
        <div><dt>Humidity</dt><dd>${Math.round(now.relative_humidity_2m)}%</dd></div>
        <div><dt>Wind</dt><dd>${Math.round(now.wind_speed_10m)} ${wind}</dd></div>
        <div><dt>Updated</dt><dd>${updated}</dd></div>
      </dl>
    </div>
    <div class="weather-days">${days}</div>`;
}

function message(text, glyph = 'weather') {
  return `<div class="weather-message">${icon(glyph)}<p>${escapeHTML(text)}</p></div>`;
}

export function render({ data }) {
  const city = cities.some(({ id }) => id === data.city) ? data.city : cities[0].id;
  const unit = data.unit === 'f' ? 'f' : 'c';
  return `<section class="utility-panel store-panel weather-app" aria-label="Weather">
    ${cityRow(city)}
    <div class="weather-body" data-weather-body aria-live="polite">${message('Loading forecast…')}</div>
    <div class="action-row" data-focus-row>
      ${actionButton('weather-unit', 'c', '°C', '', false, `aria-pressed="${unit === 'c'}" aria-label="Celsius"`)}
      ${actionButton('weather-unit', 'f', '°F', '', false, `aria-pressed="${unit === 'f'}" aria-label="Fahrenheit"`)}
      ${actionButton('weather-refresh', 'refresh', 'Refresh', 'refresh')}
    </div>
    <p class="panel-note" data-weather-note>Forecast data from Open-Meteo.</p>
  </section>`;
}

export function mount({ root, on, load, save, signal }) {
  const saved = load();
  const settings = {
    city: cities.some(({ id }) => id === saved.city) ? saved.city : cities[0].id,
    unit: saved.unit === 'f' ? 'f' : 'c',
  };
  const cache = saved.cache && typeof saved.cache === 'object' ? saved.cache : {};
  const body = root.querySelector('[data-weather-body]');
  const note = root.querySelector('[data-weather-note]');
  let request;

  function persist() {
    save({ ...settings, cache });
  }

  async function refresh() {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    const key = `${settings.city}:${settings.unit}`;
    const city = cities.find(({ id }) => id === settings.city);
    const cached = cache[key];
    body.innerHTML = cached ? forecastView(cached, settings.unit) : message('Loading forecast…');
    note.textContent = 'Forecast data from Open-Meteo.';
    if (!navigator.onLine) {
      if (!cached) body.innerHTML = message('Weather needs an internet connection. Connect and choose Refresh.', 'wifi');
      note.textContent = cached ? 'Offline · Showing the last forecast loaded.' : 'Offline';
      return;
    }
    const timeout = setTimeout(() => controller.abort(), 8000);
    const stop = () => controller.abort();
    signal.addEventListener('abort', stop, { once: true });
    try {
      const response = await fetch(endpoint(city, settings.unit), { signal: controller.signal });
      if (!response.ok) throw new Error('Forecast request failed');
      const forecast = await response.json();
      if (!forecast.current || !forecast.daily?.time) throw new Error('Unexpected forecast');
      cache[key] = { forecast, time: Date.now() };
      persist();
      if (request === controller) body.innerHTML = forecastView(cache[key], settings.unit);
    } catch {
      if (request !== controller || signal.aborted) return;
      body.innerHTML = cached ? forecastView(cached, settings.unit)
        : message('The forecast could not be loaded. Check the connection and choose Refresh.', 'wifi');
      note.textContent = cached ? 'Could not refresh · Showing the last forecast loaded.' : 'Forecast unavailable';
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', stop);
    }
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'weather-city') settings.city = id;
    else if (action === 'weather-unit') settings.unit = id;
    else if (action !== 'weather-refresh') return;
    for (const button of root.querySelectorAll('[data-action="weather-city"]')) button.setAttribute('aria-pressed', String(button.dataset.id === settings.city));
    for (const button of root.querySelectorAll('[data-action="weather-unit"]')) button.setAttribute('aria-pressed', String(button.dataset.id === settings.unit));
    persist();
    void refresh();
  });
  on(window, 'online', () => void refresh());
  on(window, 'offline', () => void refresh());

  void refresh();
  return { unmount: () => request?.abort() };
}
