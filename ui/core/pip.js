// 0.8.2 Picture-in-Picture: keeps a video playing in a corner while you move around Control Room TV OS.
// The PiP key (W or F5, or "picture in picture" by voice) in the player shrinks the video to a corner;
// pressed again it opens PiP controls (full screen, move, size, close). Sound follows the TV volume.
import { escapeHTML } from '../components/markup.js';

export const corners = ['bottom-right', 'bottom-left', 'top-left', 'top-right'];
export const sizes = ['small', 'large'];

export function nextCorner(corner) {
  return corners[(corners.indexOf(corner) + 1) % corners.length];
}

export function createPip({ volume = () => 1 } = {}) {
  let node = null;
  let current = null;
  let corner = 'bottom-right';
  let size = 'small';

  function place() {
    if (!node) return;
    node.dataset.corner = corner;
    node.dataset.size = size;
  }

  return {
    active: () => Boolean(node),
    current: () => (node ? { ...current, time: node.querySelector('video')?.currentTime ?? current.time, corner, size } : null),
    start(item) {
      this.stop();
      current = { ...item };
      node = document.createElement('div');
      node.className = 'pip-window';
      node.setAttribute('role', 'region');
      node.setAttribute('aria-label', `Picture-in-picture: ${item.title}`);
      node.innerHTML = `<video src="${escapeHTML(item.src)}" autoplay playsinline loop></video>
        <span class="pip-title">${escapeHTML(item.title)}</span><span class="pip-hint">W: controls</span>`;
      const video = node.querySelector('video');
      video.volume = Math.max(0, Math.min(1, volume()));
      video.addEventListener('loadedmetadata', () => { if (item.time) video.currentTime = item.time; }, { once: true });
      document.body.append(node);
      place();
    },
    stop() {
      if (!node) return null;
      const last = this.current();
      node.querySelector('video')?.pause();
      node.remove();
      node = null;
      return last;
    },
    move() { corner = nextCorner(corner); place(); return corner; },
    resize() { size = size === 'small' ? 'large' : 'small'; place(); return size; },
    setVolume(level) { const video = node?.querySelector('video'); if (video) video.volume = Math.max(0, Math.min(1, level)); },
    togglePause() {
      const video = node?.querySelector('video');
      if (!video) return false;
      if (video.paused) void video.play(); else video.pause();
      return video.paused;
    },
  };
}
