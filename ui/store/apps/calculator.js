import { button } from '../../components/markup.js';

const keypad = [
  [['clear', 'C'], ['sign', '±'], ['percent', '%'], ['÷', '÷']],
  [['7', '7'], ['8', '8'], ['9', '9'], ['×', '×']],
  [['4', '4'], ['5', '5'], ['6', '6'], ['−', '−']],
  [['1', '1'], ['2', '2'], ['3', '3'], ['+', '+']],
  [['0', '0'], ['.', '.'], ['delete', '⌫'], ['=', '=']],
];
const operators = ['÷', '×', '−', '+'];
const keyMap = { '*': '×', x: '×', '/': '÷', '=': '=', '%': 'percent', '.': '.', ',': '.', c: 'clear', Delete: 'clear' };
const labels = { clear: 'Clear', sign: 'Change sign', percent: 'Percent', delete: 'Delete digit', '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '=': 'Equals' };

function format(value) {
  if (!Number.isFinite(value)) return 'Error';
  const rounded = Number.parseFloat(value.toPrecision(12));
  return Math.abs(rounded) >= 1e12 ? rounded.toExponential(6) : String(rounded);
}

function compute(left, operator, right) {
  return {
    '+': left + right,
    '−': left - right,
    '×': left * right,
    '÷': right === 0 ? Number.NaN : left / right,
  }[operator];
}

export function render() {
  const rows = keypad.map((row, index) => `<div class="calc-row" data-focus-row>
    ${row.map(([id, text]) => button('calc-key', id, text,
      `calc-key${operators.includes(id) || id === '=' ? ' calc-operator' : ''}${['clear', 'sign', 'percent', 'delete'].includes(id) ? ' calc-function' : ''}`,
      `${labels[id] ? `aria-label="${labels[id]}"` : ''} ${index === 1 && id === '7' ? 'data-initial-focus' : ''}`)).join('')}
  </div>`).join('');
  return `<section class="utility-panel store-panel calc-app" aria-label="Calculator">
    <div class="calc-display" role="status" aria-live="polite">
      <span class="calc-expression" data-calc-expression></span>
      <strong data-calc-value>0</strong>
    </div>
    <div class="calc-pad">${rows}</div>
    <p class="panel-note">Number keys, *, /, and = also work. + and − keep adjusting volume.</p>
  </section>`;
}

export function mount({ root, on }) {
  const state = { display: '0', stored: null, operator: null, fresh: true };
  const value = root.querySelector('[data-calc-value]');
  const expression = root.querySelector('[data-calc-expression]');

  function show() {
    value.textContent = state.display;
    expression.textContent = state.operator ? `${state.stored} ${state.operator}` : '';
  }

  function press(id) {
    if (state.display === 'Error' && id !== 'clear') Object.assign(state, { display: '0', stored: null, operator: null, fresh: true });
    if (/^\d$/.test(id)) {
      if (state.fresh || state.display === '0') state.display = id;
      else if (state.display.replace(/[-.]/g, '').length < 12) state.display += id;
      state.fresh = false;
    } else if (id === '.') {
      if (state.fresh) state.display = '0.';
      else if (!state.display.includes('.')) state.display += '.';
      state.fresh = false;
    } else if (id === 'clear') {
      Object.assign(state, { display: '0', stored: null, operator: null, fresh: true });
    } else if (id === 'delete') {
      state.display = state.fresh || state.display.length <= 1 || state.display === '-0' ? '0' : state.display.slice(0, -1);
      if (state.display === '-') state.display = '0';
    } else if (id === 'sign') {
      state.display = state.display.startsWith('-') ? state.display.slice(1) : state.display === '0' ? '0' : `-${state.display}`;
    } else if (id === 'percent') {
      state.display = format(Number(state.display) / 100);
      state.fresh = true;
    } else if (operators.includes(id) || id === '=') {
      const current = Number(state.display);
      if (state.operator && !state.fresh) state.display = format(compute(Number(state.stored), state.operator, current));
      if (state.operator && state.fresh && id !== '=') {
        state.operator = id;
        show();
        return;
      }
      state.stored = id === '=' ? null : state.display;
      state.operator = id === '=' || state.display === 'Error' ? null : id;
      state.fresh = true;
    }
    show();
  }

  on(root, 'click', (event) => {
    const key = event.target.closest('[data-action="calc-key"]');
    if (key) press(key.dataset.id);
  });

  on(window, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || document.body.classList.contains('modal-open')) return;
    const id = /^\d$/.test(event.key) ? event.key : keyMap[event.key];
    if (!id) return;
    event.preventDefault();
    press(id);
    const key = root.querySelector(`[data-action="calc-key"][data-id="${CSS.escape(id)}"]`);
    key?.classList.add('calc-pressed');
    setTimeout(() => key?.classList.remove('calc-pressed'), 120);
  }, { capture: true });

  return {};
}
