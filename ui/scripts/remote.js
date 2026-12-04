import { currentKeymap } from "../core/keymap.js";

const focusTarget = "[data-focus]";
const focusRow = "[data-focus-row]";
const blocked = "[hidden], [inert], [aria-hidden='true']";
const textField = "textarea, input:not([type]), input:is([type='text'], [type='search'], [type='email'], [type='password'], [type='tel'], [type='url'])";

function isAvailable(element) {
  return element instanceof HTMLElement &&
    !element.matches(":disabled, [aria-disabled='true']") &&
    !element.closest(blocked) &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === "visible";
}

function focusableItems(scope) {
  return [...scope.querySelectorAll(focusTarget)].filter(isAvailable);
}

function centerX(element) {
  const { left, width } = element.getBoundingClientRect();
  return left + width / 2;
}

function nearestColumn(row, current) {
  const center = centerX(current);
  let nearest;
  let shortest = Infinity;

  for (const item of row) {
    const distance = Math.abs(centerX(item) - center);
    if (distance < shortest) {
      nearest = item;
      shortest = distance;
    }
  }

  return nearest;
}

function focusRows(items, scope) {
  const groups = new Map();

  for (const item of items) {
    const row = item.closest(focusRow);
    const group = row && scope.contains(row) ? row : item;

    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
  }

  return [...groups.values()];
}

function focus(element, { scroll = true } = {}) {
  if (!isAvailable(element)) return false;

  element.focus({ preventScroll: true });
  if (document.activeElement !== element) return false;

  if (scroll) element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  return true;
}

const navigation = new Set(["up", "down", "left", "right", "select", "back"]);
const pageRows = 3;

// The remote focus engine. Keys are read through the keymap (ui/core/keymap.js), so remapped remotes
// move focus the same way. Actions other than navigation go to onAction(action, event, editingText),
// which returns true when it handled the key.
export function createRemote({ getScope, onBack, onAction }) {
  function focusFirst(scope = getScope(), options) {
    return scope ? focus(focusableItems(scope)[0], options) : false;
  }

  // Channel + and − jump a few rows at a time, keeping the column.
  function page(step, scope = getScope()) {
    if (!scope) return false;
    const items = focusableItems(scope);
    const current = document.activeElement;
    if (!items.includes(current)) return focus(items[0]);
    const rows = focusRows(items, scope);
    const rowIndex = rows.findIndex((row) => row.includes(current));
    const target = Math.max(0, Math.min(rows.length - 1, rowIndex + step * pageRows));
    if (target === rowIndex) return false;
    return focus(nearestColumn(rows[target], current));
  }

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;

    const scope = getScope();
    if (!scope) return;

    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
      return;
    }

    const current = document.activeElement;
    const editingText = current instanceof HTMLElement &&
      (current.matches(textField) || current.isContentEditable);
    const emptyBack = current instanceof HTMLInputElement && current.hasAttribute("data-empty-back") && !current.value;
    const keymap = currentKeymap();
    let action = keymap.actionFor(event, editingText);
    if (!action && emptyBack && keymap.actionFor(event) === "back") action = "back";
    if (!action) return;

    if (!navigation.has(action)) {
      if (onAction?.(action, event, editingText)) event.preventDefault();
      return;
    }

    if (action === "back") {
      event.preventDefault();
      if (!event.repeat) onBack();
      return;
    }

    // Remote OK buttons that are not Enter (Accept, or a remapped key) press the focused control.
    if (action === "select") {
      if (event.key === "Enter") return;
      event.preventDefault();
      if (!event.repeat && current instanceof HTMLElement && current.matches(focusTarget) && scope.contains(current)) current.click();
      return;
    }

    const horizontal = action === "left" || action === "right";
    if (horizontal && (editingText || current?.hasAttribute("data-horizontal-native"))) return;

    event.preventDefault();
    const items = focusableItems(scope);
    if (!items.includes(current)) {
      focus(items[0]);
      return;
    }

    const rows = focusRows(items, scope);
    const rowIndex = rows.findIndex((row) => row.includes(current));
    const currentRow = rows[rowIndex];

    if (horizontal) {
      const step = action === "left" ? -1 : 1;
      focus(currentRow[currentRow.indexOf(current) + step]);
      return;
    }

    const nextRow = rows[rowIndex + (action === "up" ? -1 : 1)];
    if (nextRow) focus(nearestColumn(nextRow, current));
  });

  // Tab keeps focus inside dialogs, as before.
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    const scope = getScope();
    if (!scope?.closest('[role="dialog"], dialog')) return;
    const items = focusableItems(scope).filter((item) => item.tabIndex >= 0);
    event.preventDefault();
    if (!items.length) return;
    const index = items.indexOf(document.activeElement);
    const start = index < 0 ? (event.shiftKey ? 0 : -1) : index;
    const step = event.shiftKey ? -1 : 1;
    focus(items[(start + step + items.length) % items.length]);
  });

  return { focus, focusFirst, page };
}
