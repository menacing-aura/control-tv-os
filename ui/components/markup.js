import { icon } from '../scripts/icons.js';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
}

export function button(action, id, body, className, attributes = '') {
  return `<button type="button" class="${className}" data-focus data-action="${action}" data-id="${escapeHTML(id)}" ${attributes}>${body}</button>`;
}

export function actionButton(action, id, title, glyph, primary = false, attributes = '') {
  return button(action, id, `${glyph ? icon(glyph) : ''}<span>${escapeHTML(title)}</span>`, `action-button${primary ? ' primary' : ''}`, attributes);
}

export function iconButton(action, id, title, glyph, attributes = '') {
  const label = escapeHTML(title);
  return button(action, id, icon(glyph), 'icon-button', `aria-label="${label}" title="${label}" ${attributes}`);
}

export function actions(...buttons) {
  return `<div class="action-row panel-actions" data-focus-row>${buttons.join('')}</div>`;
}

export function panel(title, body, { kind = '', glyph = '', width = '', headerTools = '' } = {}) {
  return `
    <section class="panel ${kind} ${width}" role="dialog" aria-modal="true" aria-labelledby="panel-title">
      <div class="panel-header" data-focus-row>
        <h2 id="panel-title">${glyph ? icon(glyph) : ''}${escapeHTML(title)}</h2>
        <div class="panel-header-tools">${headerTools}${iconButton('close', 'close', 'Close', 'close')}</div>
      </div>
      ${body}
    </section>`;
}
