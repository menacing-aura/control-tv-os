export function createOverlays({ host, background, render, remember, focus, focusFirst, find, mounted }) {
  let stack = [];
  let nextTitle = 0;

  const current = () => stack.at(-1);

  function makeFrame(type, id, opener) {
    const frame = { type, id, opener };
    const template = document.createElement('template');
    template.innerHTML = render(frame).trim();
    frame.node = template.content.firstElementChild;
    const heading = frame.node.querySelector('[id="panel-title"]');
    if (heading) {
      heading.id = `panel-title-${++nextTitle}`;
      frame.node.setAttribute('aria-labelledby', heading.id);
    }
    return frame;
  }

  function show() {
    const frame = current();
    for (const item of stack) {
      item.node.hidden = item !== frame;
      item.node.inert = item !== frame;
    }
    host.hidden = !frame;
    background.inert = Boolean(frame);
    document.body.classList.toggle('modal-open', Boolean(frame));
    document.body.classList.toggle('standby', frame?.type === 'standby');
  }

  function focusCurrent(anchor) {
    const node = current()?.node ?? background;
    if (focus(find(node, anchor))) return;
    if (node === background) return;
    const primary = node.querySelector('[data-initial-focus], #search-query')
      ?? node.querySelector('.panel-actions [data-focus]');
    if (!focus(primary)) focusFirst(node);
  }

  function open(type, id, trigger) {
    const frame = makeFrame(type, id, remember(trigger));
    stack.push(frame);
    host.append(frame.node);
    show();
    mounted(frame);
    focusCurrent();
    return frame;
  }

  function replace(type, id) {
    if (!current()) return open(type, id);
    const previous = stack.pop();
    const frame = makeFrame(type, id, previous.opener);
    previous.node.replaceWith(frame.node);
    stack.push(frame);
    show();
    mounted(frame);
    focusCurrent();
    return frame;
  }

  function close() {
    const frame = stack.pop();
    if (!frame) return null;
    frame.node.remove();
    show();
    focusCurrent(frame.opener);
    return frame;
  }

  function take() {
    const frames = stack;
    stack = [];
    host.replaceChildren();
    show();
    return frames;
  }

  function restore(frames, anchor) {
    stack = frames;
    host.replaceChildren(...frames.map(({ node }) => node));
    show();
    focusCurrent(anchor);
  }

  return { current, all: () => stack, open, replace, close, take, restore };
}
