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

export function createRemote({ getScope, onBack, onShortcut }) {
  function focusFirst(scope = getScope(), options) {
    return scope ? focus(focusableItems(scope)[0], options) : false;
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

    if (onShortcut?.(event, editingText)) {
      event.preventDefault();
      return;
    }

    if (event.key === "Escape" || (event.key === "Backspace" && (!editingText || emptyBack))) {
      event.preventDefault();
      if (!event.repeat) onBack();
      return;
    }

    if (event.key === "Tab" && scope.closest('[role="dialog"], dialog')) {
      const items = focusableItems(scope).filter((item) => item.tabIndex >= 0);
      event.preventDefault();
      if (!items.length) return;

      const index = items.indexOf(current);
      const start = index < 0 ? (event.shiftKey ? 0 : -1) : index;
      const step = event.shiftKey ? -1 : 1;
      focus(items[(start + step + items.length) % items.length]);
      return;
    }

    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    if ((!horizontal && !vertical) ||
        (horizontal && (editingText || current?.hasAttribute("data-horizontal-native")))) return;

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
      const step = event.key === "ArrowLeft" ? -1 : 1;
      focus(currentRow[currentRow.indexOf(current) + step]);
      return;
    }

    const nextRow = rows[rowIndex + (event.key === "ArrowUp" ? -1 : 1)];
    if (nextRow) focus(nearestColumn(nextRow, current));
  });

  return { focus, focusFirst };
}
