// 0.8.3 Screensaver and Ambient Mode scenes. Everything here is original artwork drawn in code (SVG and
// CSS), including the anime-style scenes: no outside images, characters, or copyrighted art.

const petals = (count, seed) => Array.from({ length: count }, (_, index) => {
  const x = (index * 97 + seed * 31) % 100;
  const delay = ((index * 37) % 23) / 2;
  const size = 6 + ((index * 13) % 9);
  return `<i class="scene-petal" style="--x:${x}%;--d:${delay}s;--s:${size}px;--t:${9 + (index % 7)}s"></i>`;
}).join('');

const stars = (count, seed) => Array.from({ length: count }, (_, index) => {
  const x = (index * 61 + seed * 17) % 1000;
  const y = (index * 41 + seed * 7) % 420;
  return `<circle cx="${x}" cy="${y}" r="${(index % 3) * 0.6 + 0.6}" fill="#fff" opacity="${0.4 + (index % 5) / 10}"/>`;
}).join('');

// Anime-style scenes: cel-shaded flat colors, big skies, simple silhouettes.
export const animeScenes = {
  'sakura-night': `<svg viewBox="0 0 1000 562" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="an-sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1446"/><stop offset=".6" stop-color="#5b3a8c"/><stop offset="1" stop-color="#f29bb8"/></linearGradient></defs>
      <rect width="1000" height="562" fill="url(#an-sky1)"/>${stars(70, 1)}
      <circle cx="760" cy="150" r="92" fill="#fff4dc"/><circle cx="790" cy="135" r="92" fill="#3b2a6e" opacity=".18"/>
      <path d="M0 430 L120 380 L210 410 L330 350 L470 420 L600 370 L760 430 L900 380 L1000 420 V562 H0Z" fill="#2a1d55"/>
      <path d="M0 480 Q250 430 500 470 T1000 460 V562 H0Z" fill="#160f33"/>
      <path d="M150 562 L170 400 Q175 380 190 400 L205 562Z" fill="#0d0922"/>
      <g fill="#f7a8c4"><circle cx="150" cy="370" r="46"/><circle cx="205" cy="350" r="54"/><circle cx="250" cy="385" r="40"/><circle cx="120" cy="405" r="34"/></g>
      <g fill="#ffd1e1" opacity=".7"><circle cx="190" cy="335" r="22"/><circle cx="235" cy="362" r="16"/></g>
    </svg><div class="scene-petals">${petals(26, 1)}</div>`,
  'rail-sunset': `<svg viewBox="0 0 1000 562" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="an-sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a5c"/><stop offset=".55" stop-color="#ffc56b"/><stop offset="1" stop-color="#ffe9b0"/></linearGradient></defs>
      <rect width="1000" height="562" fill="url(#an-sky2)"/>
      <circle cx="300" cy="330" r="110" fill="#fff1c9"/>
      <g fill="#ffb07a"><ellipse cx="640" cy="120" rx="160" ry="26"/><ellipse cx="760" cy="160" rx="120" ry="18"/><ellipse cx="180" cy="90" rx="110" ry="16"/></g>
      <path d="M0 380 H1000 V562 H0Z" fill="#6b3b4e"/><path d="M0 395 H1000 V410 H0Z" fill="#4a2636"/>
      <g fill="#3a1d2a"><rect x="720" y="250" width="10" height="150"/><rect x="690" y="250" width="70" height="26" rx="4"/>
        <circle cx="705" cy="263" r="9" fill="#ff5a5a"/><circle cx="745" cy="263" r="9" fill="#5a2030"/></g>
      <path d="M100 562 L470 410 H530 L900 562Z" fill="#8a5566"/><path d="M380 562 L490 410 H510 L620 562Z" fill="#a46c7c"/>
      <g stroke="#3a1d2a" stroke-width="3"><path d="M0 300 Q500 270 1000 310" fill="none"/><path d="M0 318 Q500 288 1000 328" fill="none"/></g>
    </svg>`,
  'starry-hill': `<svg viewBox="0 0 1000 562" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="an-sky3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#061a3a"/><stop offset=".7" stop-color="#1d4e89"/><stop offset="1" stop-color="#5fb3c9"/></linearGradient></defs>
      <rect width="1000" height="562" fill="url(#an-sky3)"/>${stars(140, 3)}
      <path d="M560 40 Q620 200 700 520" stroke="#cfe9ff" stroke-width="2" opacity=".45" fill="none"/>
      <path d="M0 470 Q300 360 620 430 T1000 410 V562 H0Z" fill="#0f3550"/><path d="M0 520 Q400 440 1000 500 V562 H0Z" fill="#082236"/>
      <g fill="#04121d"><rect x="618" y="380" width="6" height="60"/><path d="M590 392 Q621 320 652 392Z"/></g>
      <g fill="#ffe7a3"><circle cx="300" cy="455" r="3"/><circle cx="420" cy="440" r="2.4"/><circle cx="820" cy="470" r="2.8"/></g>
    </svg>`,
};

// Ambient scenes: slow, soft animated light (CSS in hub.css).
export const ambientScenes = {
  aurora: '<div class="ambient-scene ambient-aurora"><i></i><i></i><i></i></div>',
  ocean: '<div class="ambient-scene ambient-ocean"><i></i><i></i><i></i></div>',
  embers: `<div class="ambient-scene ambient-embers">${Array.from({ length: 30 }, (_, index) =>
    `<i style="--x:${(index * 37) % 100}%;--d:${(index % 11) * 0.7}s;--t:${7 + (index % 6)}s"></i>`).join('')}</div>`,
};

export const sceneNames = {
  'sakura-night': 'Sakura night (anime art)', 'rail-sunset': 'Sunset crossing (anime art)', 'starry-hill': 'Starry hill (anime art)',
  aurora: 'Aurora', ocean: 'Ocean', embers: 'Embers', photos: 'Bundled photos', 'my-photos': 'Your photos',
};

export function sceneMarkup(scene) {
  if (animeScenes[scene]) return `<div class="anime-scene">${animeScenes[scene]}</div>`;
  if (ambientScenes[scene]) return ambientScenes[scene];
  return '';
}
