// Control Room TV OS logo by Conake Studio. The robot-TV mark is retained from the original Control TV identity.
let serial = 0;

function mark(id) {
  return `<g class="ctv-mark">
  <g class="ctv-antenna" stroke="url(#${id}-g)" stroke-width="3" stroke-linecap="round" fill="none"><path d="M25 13 19 5M39 13l6-8"/></g>
  <circle class="ctv-tip" cx="18.5" cy="4.5" r="2.6" fill="#38e1ff"/><circle class="ctv-tip" cx="45.5" cy="4.5" r="2.6" fill="#1d63f0"/>
  <path class="ctv-frame" d="M56 27v-7l-7-7H15l-7 7v28l7 7h34l7-7v-7" fill="none" stroke="#dfe8f5" stroke-width="4.5" stroke-linejoin="miter"/>
  <path class="ctv-plug" d="M47 34h12" stroke="url(#${id}-g)" stroke-width="4.5" stroke-linecap="butt"/>
  <rect class="ctv-visor" x="15" y="26" width="29" height="16" rx="3" fill="#07101c" stroke="url(#${id}-g)" stroke-width="2"/>
  <g class="ctv-eye"><rect class="ctv-eye-glow" x="27" y="30" width="12" height="8" rx="4" fill="#38e1ff" opacity=".28"/><rect class="ctv-pupil" x="29" y="31.5" width="8" height="5" rx="2.5" fill="url(#${id}-g)"/></g>
  <path class="ctv-chin" d="M22 49h20" stroke="#dfe8f5" stroke-opacity=".45" stroke-width="2" stroke-dasharray="3 2.5"/>
</g>`;
}

export function logoLockup(byline = true) {
  const id = `ctv${++serial}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 74" role="img" aria-label="Control Room TV OS by Conake Studio" class="ctv-logo">
  <defs><linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38e1ff"/><stop offset="1" stop-color="#1d63f0"/></linearGradient></defs>
  ${mark(id)}
  <text class="ctv-word" x="82" y="38" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="21" font-weight="800" letter-spacing="1.1"><tspan fill="#eef3fa">CONTROL ROOM</tspan><tspan dx="8" fill="url(#${id}-g)">TV OS</tspan></text>
  ${byline ? `<text class="ctv-byline" x="84" y="65" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="13.5" font-weight="650" letter-spacing="1.4" fill="#a9b6c9">by <tspan fill="#1d63f0" font-weight="800">Co</tspan><tspan fill="#ffffff" font-weight="800">nake</tspan> Studio</text>` : ''}
</svg>`;
}

export function logoMark() {
  const id = `ctv${++serial}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Control Room TV OS" class="ctv-logo-mark">
  <defs><linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38e1ff"/><stop offset="1" stop-color="#1d63f0"/></linearGradient></defs>
  ${mark(id)}
</svg>`;
}
