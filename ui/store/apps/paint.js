import { actionButton, button, escapeHTML } from '../../components/markup.js';
import { currentKeymap } from '../../core/keymap.js';

// Pixel Paint: a 32×24 canvas painted with the remote. Arrows move the cursor and Enter paints with
// the chosen tool. Number keys 1–9 and 0 pick the first ten colors; the Red, Green, Yellow, and Blue
// buttons pick those colors. Up to six drawings are saved per profile and shown in the gallery.

export const columns = 32;
export const rows = 24;
const maxDrawings = 6;
const maxUndo = 40;
const cell = 20;
// The index in this list is what a saved drawing stores for each pixel, so only append to it.
export const palette = [
  { id: 'erase', name: 'Background', hex: '#0b111b', key: '0' },
  { id: 'white', name: 'White', hex: '#f2f6fb', key: '1' },
  { id: 'cyan', name: 'Cyan', hex: '#38e1ff', key: '2' },
  { id: 'navy', name: 'Deep blue', hex: '#1d63f0', key: '3' },
  { id: 'violet', name: 'Violet', hex: '#a98bff', key: '4' },
  { id: 'pink', name: 'Pink', hex: '#ff7ab6', key: '5' },
  { id: 'orange', name: 'Orange', hex: '#ff9f43', key: '6' },
  { id: 'lime', name: 'Lime', hex: '#e3ff9a', key: '7' },
  { id: 'teal', name: 'Teal', hex: '#5ef2b3', key: '8' },
  { id: 'brown', name: 'Brown', hex: '#9a6440', key: '9' },
  { id: 'red', name: 'Red', hex: '#ff4d5e', key: 'red' },
  { id: 'green', name: 'Green', hex: '#3fd170', key: 'green' },
  { id: 'yellow', name: 'Yellow', hex: '#ffd23f', key: 'yellow' },
  { id: 'blue', name: 'Blue', hex: '#3b82ff', key: 'blue' },
  { id: 'gray', name: 'Gray', hex: '#7d8aa0', key: '' },
  { id: 'black', name: 'Black', hex: '#000000', key: '' },
];
const tools = [
  { id: 'pen', title: 'Pen', note: 'Enter paints one pixel.' },
  { id: 'trail', title: 'Trail', note: 'Moving the cursor paints as it goes.' },
  { id: 'fill', title: 'Fill', note: 'Enter fills the area of one color.' },
];
const keyLabel = (key) => (['red', 'green', 'yellow', 'blue'].includes(key) ? '●' : key);

export function encode(pixels) {
  return pixels.map((value) => value.toString(36)).join('');
}

export function decode(text) {
  const pixels = new Array(columns * rows).fill(0);
  if (typeof text !== 'string') return pixels;
  for (let index = 0; index < pixels.length && index < text.length; index += 1) {
    const value = Number.parseInt(text[index], 36);
    if (value >= 0 && value < palette.length) pixels[index] = value;
  }
  return pixels;
}

// Flood fill on the pixel grid (4-neighbour), returns true if anything changed.
export function floodFill(pixels, start, color) {
  const target = pixels[start];
  if (target === color) return false;
  const stack = [start];
  while (stack.length) {
    const index = stack.pop();
    if (pixels[index] !== target) continue;
    pixels[index] = color;
    const x = index % columns;
    if (x > 0) stack.push(index - 1);
    if (x < columns - 1) stack.push(index + 1);
    if (index >= columns) stack.push(index - columns);
    if (index < columns * (rows - 1)) stack.push(index + columns);
  }
  return true;
}

function drawingsFrom(data) {
  return Array.isArray(data.drawings)
    ? data.drawings.filter((item) => item && typeof item.pixels === 'string').slice(0, maxDrawings) : [];
}

export function render({ data }) {
  const swatches = palette.map((color, index) => button('paint-color', index,
    `<i style="--swatch:${color.hex}"></i>${color.key ? `<small class="paint-key paint-key-${color.key}">${keyLabel(color.key)}</small>` : ''}`,
    'paint-swatch', `aria-label="${color.name}${color.key ? `, key ${color.key}` : ''}" aria-pressed="${index === 2}"`)).join('');
  return `<section class="utility-panel store-panel game-app paint-app" aria-label="Pixel Paint">
    <div class="game-toolbar" data-focus-row>
      <div class="game-status" role="status">
        <span>Tool <strong data-paint-tool>Pen</strong></span>
        <span>Color <strong data-paint-color>Cyan</strong></span>
        <span>Saved <strong data-paint-count>${drawingsFrom(data).length}</strong>/${maxDrawings}</span>
      </div>
      <div class="paint-file">
        ${actionButton('paint-save', 'save', 'Save', 'download', true)}
        ${actionButton('paint-gallery', 'gallery', 'Gallery', 'photos')}
      </div>
    </div>
    <div class="paint-workspace" data-paint-editor>
      <div class="game-stage-row paint-stage" data-focus-row>
        ${button('paint-canvas', 'canvas', `<canvas width="${columns * cell}" height="${rows * cell}" aria-hidden="true"></canvas>`,
    'game-board paint-board', 'aria-label="Pixel canvas, 32 by 24. Arrows move the cursor, Enter paints." data-initial-focus')}
      </div>
      <aside class="paint-side">
        <div class="paint-tools" data-focus-row>
          ${tools.map((tool) => button('paint-tool', tool.id, tool.title, 'action-button paint-tool', `aria-pressed="${tool.id === 'pen'}"`)).join('')}
        </div>
        <div class="paint-palette" role="group" aria-label="Colors">
          ${[0, 4, 8, 12].map((start) => `<div class="paint-palette-row" data-focus-row>${swatches.split('</button>').slice(start, start + 4).map((part) => `${part}</button>`).join('')}</div>`).join('')}
        </div>
        <div class="paint-tools" data-focus-row>
          ${actionButton('paint-undo', 'undo', 'Undo', 'back')}
          ${actionButton('paint-clear', 'clear', 'Clear', 'trash')}
        </div>
        <p class="paint-position" data-paint-position>X 1 · Y 1</p>
      </aside>
    </div>
    <div class="paint-gallery" data-paint-gallery hidden>
      <div class="paint-gallery-grid" data-paint-gallery-grid></div>
      <div class="action-row" data-focus-row>${actionButton('paint-gallery-close', 'close', 'Back to canvas', 'back')}</div>
    </div>
    <p class="panel-note" data-paint-note>Arrows move, Enter paints. Keys 1–9 and 0 pick colors, and the Red, Green, Yellow, and Blue buttons pick those colors.</p>
  </section>`;
}

export function mount({ root, on, load, save, focus, notify }) {
  const $ = (selector) => root.querySelector(selector);
  const board = $('[data-action="paint-canvas"]');
  const canvas = board.querySelector('canvas');
  const context = canvas.getContext('2d');
  const editor = $('[data-paint-editor]');
  const gallery = $('[data-paint-gallery]');
  const galleryGrid = $('[data-paint-gallery-grid]');
  const note = $('[data-paint-note]');
  let drawings = drawingsFrom(load());
  let pixels = new Array(columns * rows).fill(0);
  let undo = [];
  let cursor = { x: 15, y: 11 };
  let color = 2;
  let tool = 'pen';
  let editing = null;

  function persist() {
    save({ drawings });
    $('[data-paint-count]').textContent = String(drawings.length);
  }

  function paintPixels(target, values, size) {
    const ctx = target.getContext('2d');
    for (let index = 0; index < values.length; index += 1) {
      ctx.fillStyle = palette[values[index]].hex;
      ctx.fillRect((index % columns) * size, Math.floor(index / columns) * size, size, size);
    }
  }

  function draw() {
    paintPixels(canvas, pixels, cell);
    context.fillStyle = '#ffffff10';
    for (let x = 0; x < columns; x += 1) {
      for (let y = 0; y < rows; y += 1) if (pixels[y * columns + x] === 0) context.fillRect(x * cell + cell / 2 - 1, y * cell + cell / 2 - 1, 2, 2);
    }
    const left = cursor.x * cell;
    const top = cursor.y * cell;
    context.lineWidth = 3;
    context.strokeStyle = '#02070d';
    context.strokeRect(left + 1.5, top + 1.5, cell - 3, cell - 3);
    context.lineWidth = 2;
    context.strokeStyle = palette[color].hex === palette[0].hex ? '#f2f6fb' : '#f2f6fb';
    context.strokeRect(left + 3, top + 3, cell - 6, cell - 6);
    context.fillStyle = palette[color].hex;
    context.fillRect(left + 6, top + 6, cell - 12, cell - 12);
    $('[data-paint-position]').textContent = `X ${cursor.x + 1} · Y ${cursor.y + 1}`;
  }

  function remember() {
    undo = [...undo, pixels.slice()].slice(-maxUndo);
  }

  function apply() {
    const index = cursor.y * columns + cursor.x;
    if (tool === 'fill') {
      const before = pixels.slice();
      if (floodFill(pixels, index, color)) undo = [...undo, before].slice(-maxUndo);
    } else if (pixels[index] !== color) {
      remember();
      pixels[index] = color;
    }
    draw();
  }

  function chooseColor(index) {
    color = index;
    for (const swatch of root.querySelectorAll('[data-action="paint-color"]')) swatch.setAttribute('aria-pressed', String(Number(swatch.dataset.id) === index));
    $('[data-paint-color]').textContent = palette[index].name;
    draw();
  }

  function chooseTool(id) {
    tool = id;
    for (const item of root.querySelectorAll('[data-action="paint-tool"]')) item.setAttribute('aria-pressed', String(item.dataset.id === id));
    const info = tools.find((item) => item.id === id);
    $('[data-paint-tool]').textContent = info.title;
    note.textContent = `${info.title}: ${info.note} Keys 1–9 and 0 pick colors; Red, Green, Yellow, and Blue pick those colors.`;
  }

  function thumbnail(values) {
    const small = document.createElement('canvas');
    small.width = columns * 4;
    small.height = rows * 4;
    paintPixels(small, values, 4);
    return small.toDataURL();
  }

  function renderGallery() {
    const slots = [];
    for (let index = 0; index < maxDrawings; index += 1) {
      const item = drawings[index];
      slots.push(item
        ? `<div class="paint-slot" data-focus-row>
            ${button('paint-open', index, `<img alt="" src="${thumbnail(decode(item.pixels))}"><span>${escapeHTML(item.name)}</span>`, 'paint-thumb', `aria-label="Open ${escapeHTML(item.name)}"`)}
            ${button('paint-delete', index, 'Delete', 'action-button paint-delete', `aria-label="Delete ${escapeHTML(item.name)}"`)}
          </div>`
        : `<div class="paint-slot paint-slot-empty"><span>Empty slot ${index + 1}</span></div>`);
    }
    galleryGrid.innerHTML = slots.join('');
  }

  function showGallery(open) {
    gallery.hidden = !open;
    editor.hidden = open;
    root.querySelector('.game-toolbar').hidden = open;
    if (open) {
      renderGallery();
      note.textContent = drawings.length ? 'Select a drawing to keep painting it, or delete one to free a slot.' : 'No drawings yet. Paint something and press Save.';
      focus(galleryGrid.querySelector('[data-focus]') ?? $('[data-action="paint-gallery-close"]'));
    } else {
      chooseTool(tool);
      focus(board);
    }
  }

  function saveDrawing() {
    if (pixels.every((value) => value === 0)) {
      notify('Nothing to save yet', { detail: 'Paint a few pixels first.', icon: 'photos', key: 'paint' });
      return;
    }
    const entry = { name: '', pixels: encode(pixels), saved: Date.now() };
    const existing = editing !== null ? drawings.findIndex((item) => item.saved === editing) : -1;
    let replaced = null;
    if (existing >= 0) {
      entry.name = drawings[existing].name;
      drawings = drawings.map((item, index) => (index === existing ? entry : item));
    } else {
      const used = new Set(drawings.map((item) => item.name));
      let number = 1;
      while (used.has(`Drawing ${number}`)) number += 1;
      entry.name = `Drawing ${number}`;
      if (drawings.length >= maxDrawings) {
        replaced = drawings[0].name;
        drawings = drawings.slice(1);
      }
      drawings = [...drawings, entry];
    }
    editing = entry.saved;
    persist();
    notify(`${entry.name} saved`, {
      detail: replaced ? `Gallery holds ${maxDrawings}; ${replaced} was replaced.` : `${drawings.length} of ${maxDrawings} in the gallery`,
      icon: 'photos', key: 'paint',
    });
  }

  function move(dx, dy) {
    cursor = { x: Math.max(0, Math.min(columns - 1, cursor.x + dx)), y: Math.max(0, Math.min(rows - 1, cursor.y + dy)) };
    if (tool === 'trail') apply();
    else draw();
  }

  on(root, 'click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'paint-canvas') {
      if (event.detail > 0 && event.clientX) {
        const box = canvas.getBoundingClientRect();
        cursor = {
          x: Math.max(0, Math.min(columns - 1, Math.floor(((event.clientX - box.left) / box.width) * columns))),
          y: Math.max(0, Math.min(rows - 1, Math.floor(((event.clientY - box.top) / box.height) * rows))),
        };
      }
      apply();
    } else if (action === 'paint-color') chooseColor(Number(id));
    else if (action === 'paint-tool') chooseTool(id);
    else if (action === 'paint-undo') {
      if (undo.length) { pixels = undo.at(-1); undo = undo.slice(0, -1); draw(); }
    } else if (action === 'paint-clear') {
      if (pixels.some((value) => value !== 0)) { remember(); pixels = new Array(columns * rows).fill(0); editing = null; draw(); }
    } else if (action === 'paint-save') saveDrawing();
    else if (action === 'paint-gallery') showGallery(true);
    else if (action === 'paint-gallery-close') showGallery(false);
    else if (action === 'paint-open') {
      const item = drawings[Number(id)];
      if (!item) return;
      remember();
      pixels = decode(item.pixels);
      editing = item.saved;
      draw();
      showGallery(false);
    } else if (action === 'paint-delete') {
      const item = drawings[Number(id)];
      if (!item) return;
      drawings = drawings.filter((_, index) => index !== Number(id));
      if (editing === item.saved) editing = null;
      persist();
      renderGallery();
      notify(`${item.name} deleted`, { icon: 'trash', key: 'paint' });
      focus(galleryGrid.querySelector('[data-focus]') ?? $('[data-action="paint-gallery-close"]'));
    }
  });

  const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  on(window, 'keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || document.body.classList.contains('modal-open')) return;
    if (document.activeElement?.matches?.('input, textarea')) return;
    if (document.activeElement === board && arrows[event.key]) {
      event.preventDefault();
      move(...arrows[event.key]);
      return;
    }
    if (!gallery.hidden) return;
    const action = currentKeymap().actionFor(event);
    let index = -1;
    if (/^\d$/.test(event.key)) index = palette.findIndex((item) => item.key === event.key);
    else if (['red', 'green', 'yellow', 'blue'].includes(action)) index = palette.findIndex((item) => item.key === action);
    if (index < 0) return;
    event.preventDefault();
    chooseColor(index);
  }, { capture: true });

  chooseTool('pen');
  chooseColor(2);
  return {
    unmount: () => {},
    pause: () => {},
    back() {
      if (gallery.hidden) return false;
      showGallery(false);
      return true;
    },
  };
}
