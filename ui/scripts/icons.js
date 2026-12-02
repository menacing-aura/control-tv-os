const drawings = {
  brand: '<path d="M20 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3M15 8h-4a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h4M17 12h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.75"/><path d="m15 15 4.5 4.5"/>',
  wifi: '<path d="M3 9a14 14 0 0 1 18 0M6 12.5a9.3 9.3 0 0 1 12 0m-9 3.4a4.7 4.7 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/>',
  bluetooth: '<path d="m6 6 12 12-6 4V2l6 4L6 18"/>',
  profile: '<circle cx="12" cy="8" r="3"/><path d="M5.5 19a6.5 6.5 0 0 1 13 0"/>',
  quick: '<path d="M4 7h7m4 0h5M4 17h3m4 0h9"/><circle cx="13" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  play: '<path d="M8 4.8a.8.8 0 0 1 1.25-.67l10.1 7.2a.8.8 0 0 1 0 1.34l-10.1 7.2A.8.8 0 0 1 8 19.2z" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none"/>',
  'chevron-right': '<path d="m9 5 7 7-7 7"/>',
  'chevron-left': '<path d="m15 5-7 7 7 7"/>',
  'arrow-down': '<path d="M12 4v16m-6-6 6 6 6-6"/>',
  back: '<path d="m10 6-6 6 6 6m-6-6h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  remote: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><circle cx="12" cy="8.5" r="2.25"/><path d="M10.5 15h3m-3 3h3"/>',
  power: '<path d="M12 3v8M6.7 5.8a8 8 0 1 0 10.6 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  live: '<circle cx="12" cy="12" r="2"/><path d="M7.5 7.5a6.35 6.35 0 0 0 0 9m9-9a6.35 6.35 0 0 1 0 9m-12-12a10.6 10.6 0 0 0 0 15m15-15a10.6 10.6 0 0 1 0 15"/>',
  keyboard: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6 9h1m3 0h1m3 0h1m3 0h.5M6 12h1m3 0h1m3 0h1m3 0h.5M8.5 15h7"/>',
  home: '<path d="m3 11 9-7.5 9 7.5m-2-1.7V20h-5v-5.5h-4V20H5V9.3"/>',
  apps: '<rect x="3.5" y="3.5" width="6" height="6" rx="1.25"/><rect x="14.5" y="3.5" width="6" height="6" rx="1.25"/><rect x="3.5" y="14.5" width="6" height="6" rx="1.25"/><rect x="14.5" y="14.5" width="6" height="6" rx="1.25"/>',
  input: '<path d="M3 7a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6l-4 5H7l-4-5zM7 10h10m-8 3h6"/>',
  av: '<circle cx="5" cy="12" r="2.6"/><circle cx="12" cy="12" r="2.6"/><circle cx="19" cy="12" r="2.6"/>',
  gamepad: '<path d="M7.5 7h9a4 4 0 0 1 3.8 2.8l1.3 4.4a2.4 2.4 0 0 1-4 2.4L15 14.5H9l-2.6 2.1a2.4 2.4 0 0 1-4-2.4l1.3-4.4A4 4 0 0 1 7.5 7zM6.5 10.5h4m-2-2v4m6.8-1.2h.1m2.5-1.5h.1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M10 3h4l.6 2.5 1.4.8 2.5-.7 2 3.5-1.8 1.8v1.7l1.8 1.8-2 3.5-2.5-.7-1.4.8-.6 2.5h-4l-.6-2.5-1.4-.8-2.5.7-2-3.5 1.8-1.8v-1.7L3.5 9.1l2-3.5 2.5.7 1.4-.8z"/>',
  media: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  music: '<path d="M9 17V6l10-2v11M9 9l10-2"/><ellipse cx="6.5" cy="17.5" rx="2.5" ry="2"/><ellipse cx="16.5" cy="15.5" rx="2.5" ry="2"/>',
  photos: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m3 16 4-4 4 4 4.5-5 5.5 5.5"/>',
  folder: '<path d="M4 6h6l2 2h8v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  audio: '<path d="M4 9h4l5-4v14l-5-4H4zm12 0a4.25 4.25 0 0 1 0 6m2.5-8.5a7.8 7.8 0 0 1 0 11"/>',
  display: '<rect x="3" y="4.5" width="18" height="13" rx="2"/><path d="M12 17.5V21m-4 0h8"/>',
  storage: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 14h17M7 16.5h.5m3 0h.5"/>',
  accessibility: '<circle cx="12" cy="4.5" r="1.7"/><path d="m5 8 7 2 7-2m-7 2v4m0 0-4 6m4-6 4 6"/>',
  privacy: '<path d="M12 3.5 20 7v5c0 4-3.2 7-8 8.5C7.2 19 4 16 4 12V7z"/><path d="m9 12 2 2 4-4"/>',
  system: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx=".6"/><path d="M9 6V3m6 3V3M9 21v-3m6 3v-3M6 9H3m3 6H3m18-6h-3m3 6h-3"/>',
};

export function icon(name, className = '') {
  const drawing = Object.hasOwn(drawings, name) ? drawings[name] : drawings.info;
  const classes = ['icon', className].filter(Boolean).join(' ');
  return `<svg class="${classes}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawing}</svg>`;
}
