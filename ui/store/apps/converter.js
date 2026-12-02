import { actionButton, button } from '../../components/markup.js';
import { icon } from '../../scripts/icons.js';

const kinds = [
  { id: 'length', title: 'Length', start: 1, units: [
    ['m', 'Meters', 1], ['km', 'Kilometers', 1000], ['cm', 'Centimeters', 0.01], ['mi', 'Miles', 1609.344],
    ['ft', 'Feet', 0.3048], ['in', 'Inches', 0.0254],
  ] },
  { id: 'weight', title: 'Weight', start: 1, units: [
    ['kg', 'Kilograms', 1], ['g', 'Grams', 0.001], ['lb', 'Pounds', 0.45359237], ['oz', 'Ounces', 0.028349523125],
  ] },
  { id: 'temperature', title: 'Temperature', start: 20, units: [
    ['°C', 'Celsius'], ['°F', 'Fahrenheit'], ['K', 'Kelvin'],
  ] },
  { id: 'volume', title: 'Volume', start: 1, units: [
    ['L', 'Liters', 1], ['mL', 'Milliliters', 0.001], ['gal', 'US gallons', 3.785411784], ['cup', 'US cups', 0.2365882365],
  ] },
];

function toCelsius(value, unit) {
  return unit === '°F' ? (value - 32) * 5 / 9 : unit === 'K' ? value - 273.15 : value;
}

function fromCelsius(value, unit) {
  return unit === '°F' ? value * 9 / 5 + 32 : unit === 'K' ? value + 273.15 : value;
}

function convert(kind, value, from, to) {
  if (kind.id === 'temperature') return fromCelsius(toCelsius(value, from[0]), to[0]);
  return value * from[2] / to[2];
}

function format(value) {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: Math.abs(value) < 1 ? 5 : 3 }).format(value);
}

const state = { kind: 0, value: 1, from: 0, to: 4 };

function unitPicker(label, side, unit) {
  return `<div class="convert-unit">
    <span class="card-meta">${label}</span>
    <div class="action-row" data-focus-row>
      ${button('convert-unit', `${side}:-1`, icon('chevron-left'), 'icon-button', `aria-label="Previous ${label.toLowerCase()} unit"`)}
      <strong class="convert-unit-name" data-convert-${side}>${unit[1]}</strong>
      ${button('convert-unit', `${side}:1`, icon('chevron-right'), 'icon-button', `aria-label="Next ${label.toLowerCase()} unit"`)}
    </div>
  </div>`;
}

function body() {
  const kind = kinds[state.kind];
  const from = kind.units[state.from];
  const to = kind.units[state.to];
  return `<div class="convert-result" role="status">
      <span class="convert-value">${format(state.value)} <small>${from[0]}</small></span>
      <span class="convert-equals" aria-hidden="true">=</span>
      <strong class="convert-value">${format(convert(kind, state.value, from, to))} <small>${to[0]}</small></strong>
    </div>
    <div class="action-row convert-steps" data-focus-row>
      ${['-10', '-1', '1', '10'].map((step) => actionButton('convert-step', step,
        `${step.startsWith('-') ? '−' : '+'}${step.replace('-', '')}`, '', false,
        `aria-label="${step.startsWith('-') ? 'Subtract' : 'Add'} ${step.replace('-', '')}" ${step === '1' ? 'data-initial-focus' : ''}`)).join('')}
      ${actionButton('convert-reset', 'reset', 'Reset', 'refresh')}
    </div>
    <div class="convert-units">
      ${unitPicker('From', 'from', from)}
      ${unitPicker('To', 'to', to)}
      <div class="action-row" data-focus-row>${actionButton('convert-swap', 'swap', 'Swap', 'convert')}</div>
    </div>`;
}

export function render() {
  return `<section class="utility-panel store-panel convert-app" aria-label="Unit converter">
    <div class="library-tabs" data-focus-row>
      ${kinds.map(({ id, title }, index) => button('convert-kind', id, title, 'media-tab',
        `aria-pressed="${index === state.kind}"`)).join('')}
    </div>
    <div data-convert-body>${body()}</div>
  </section>`;
}

export function mount({ root, on, focus }) {
  const container = root.querySelector('[data-convert-body]');

  function redraw(target) {
    container.innerHTML = body();
    if (target) focus(root.querySelector(`[data-action="${target.dataset.action}"][data-id="${CSS.escape(target.dataset.id)}"]`));
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    const kind = kinds[state.kind];
    if (action === 'convert-kind') {
      const index = kinds.findIndex((item) => item.id === id);
      Object.assign(state, { kind: index, value: kinds[index].start, from: 0, to: 1 });
      for (const tab of root.querySelectorAll('[data-action="convert-kind"]')) {
        tab.setAttribute('aria-pressed', String(tab.dataset.id === id));
      }
      redraw();
      return;
    }
    if (action === 'convert-step') state.value = Math.round((state.value + Number(id)) * 1000) / 1000;
    else if (action === 'convert-reset') state.value = kind.start;
    else if (action === 'convert-swap') [state.from, state.to] = [state.to, state.from];
    else if (action === 'convert-unit') {
      const [side, step] = id.split(':');
      const count = kind.units.length;
      state[side] = (state[side] + Number(step) + count) % count;
    } else return;
    if (kind.id !== 'temperature') state.value = Math.max(0, state.value);
    redraw(target);
  });

  return {};
}
