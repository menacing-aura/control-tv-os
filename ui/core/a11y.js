// 0.8.5 Accessibility Center: the settings it adds to the ones Accessibility already had (larger text, high
// contrast, reduced motion, spoken focus, color filters, bold focus): a text size, caption styling, and the
// screen reader's voice. Kept per TV in localStorage; pure helpers so tests run them without a page.

export const a11yKey = 'control-os.a11y.v1';

export const textScales = Object.freeze([100, 115, 130, 150]);
export const captionChoices = Object.freeze({
  size: { small: 'Small', medium: 'Medium', large: 'Large', 'extra-large': 'Extra large' },
  color: { white: 'White', yellow: 'Yellow', cyan: 'Cyan', green: 'Green' },
  background: { black: 'Black box', translucent: 'See-through box', none: 'No box' },
  font: { sans: 'Sans serif', serif: 'Serif', mono: 'Monospace', casual: 'Rounded' },
  edge: { none: 'No edge', outline: 'Outline', shadow: 'Drop shadow' },
});
export const readerEngines = Object.freeze({ auto: 'Automatic', browser: 'Built-in voice', espeak: 'eSpeak voice' });
export const readerRates = Object.freeze([130, 175, 220, 280]);

const captionDefaults = Object.freeze({ size: 'medium', color: 'white', background: 'translucent', font: 'sans', edge: 'none' });
const defaults = Object.freeze({ textScale: 100, captions: captionDefaults, showCaptions: true, reader: 'auto', rate: 175 });

export function normalizeA11y(values) {
  const source = values && typeof values === 'object' ? values : {};
  const captions = {};
  const given = source.captions && typeof source.captions === 'object' ? source.captions : {};
  for (const [key, fallback] of Object.entries(captionDefaults)) {
    captions[key] = Object.hasOwn(captionChoices[key], given[key]) ? given[key] : fallback;
  }
  return {
    textScale: textScales.includes(source.textScale) ? source.textScale : defaults.textScale,
    captions,
    showCaptions: source.showCaptions !== false,
    reader: Object.hasOwn(readerEngines, source.reader) ? source.reader : defaults.reader,
    rate: readerRates.includes(source.rate) ? source.rate : defaults.rate,
  };
}

export function readA11y(storage = globalThis.localStorage) {
  try { return normalizeA11y(JSON.parse(storage?.getItem(a11yKey) ?? 'null')); } catch { return normalizeA11y(null); }
}

export function saveA11y(patch, storage = globalThis.localStorage) {
  const next = normalizeA11y({ ...readA11y(storage), ...patch, captions: { ...readA11y(storage).captions, ...(patch.captions ?? {}) } });
  try { storage?.setItem(a11yKey, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

const sizes = { small: '1.4rem', medium: '1.9rem', large: '2.5rem', 'extra-large': '3.2rem' };
const colors = { white: '#ffffff', yellow: '#ffe14d', cyan: '#5ee7ff', green: '#7dff8a' };
const backgrounds = { black: 'rgb(0 0 0 / 0.92)', translucent: 'rgb(0 0 0 / 0.55)', none: 'transparent' };
const fonts = { sans: 'system-ui, sans-serif', serif: 'Georgia, "DejaVu Serif", serif', mono: 'ui-monospace, "DejaVu Sans Mono", monospace',
  casual: '"Comic Neue", "Comic Sans MS", "Nunito", system-ui, sans-serif' };
const edges = { none: 'none', outline: '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000', shadow: '3px 3px 4px rgb(0 0 0 / 0.9)' };

// The ::cue rule every <video> with a captions track uses, plus the preview box in the Accessibility Center.
export function captionCss(captions) {
  const rule = `font-size: ${sizes[captions.size]}; color: ${colors[captions.color]}; background: ${backgrounds[captions.background]};
  font-family: ${fonts[captions.font]}; text-shadow: ${edges[captions.edge]};`;
  return `video::cue { ${rule} }\n.caption-sample { ${rule} padding: 0.1em 0.35em; line-height: 1.3; }`;
}

// SubRip (.srt) to WebVTT, which <track> plays.
export function srtToVtt(text) {
  const body = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
    .replace(/^\d+\n(?=\d{2}:\d{2}:\d{2}\.\d{3} -->)/gm, '');
  return `WEBVTT\n\n${body.trim()}\n`;
}

// Applies the text size and caption style to the page.
export function applyA11y(values = readA11y(), doc = globalThis.document) {
  if (!doc) return;
  const root = doc.documentElement;
  if (values.textScale === 100) {
    delete root.dataset.textScale;
    root.style.removeProperty('--text-scale');
  } else {
    root.dataset.textScale = String(values.textScale);
    root.style.setProperty('--text-scale', String(values.textScale / 100));
  }
  let style = doc.getElementById('caption-style');
  if (!style) {
    style = doc.createElement('style');
    style.id = 'caption-style';
    doc.head.append(style);
  }
  style.textContent = captionCss(values.captions);
}

// Finds the subtitle file next to a video (same name, .vtt or .srt) and returns a URL a <track> can use.
export async function subtitleFor(path, { sys, fileUrl }) {
  const slash = path.lastIndexOf('/');
  const folder = path.slice(0, slash);
  const stem = path.slice(slash + 1).replace(/\.[^.]+$/, '').toLowerCase();
  const listing = await sys('files', null, { query: `path=${encodeURIComponent(folder)}` });
  if (!listing.ok) return null;
  const match = listing.entries.find((entry) => !entry.folder && /\.(vtt|srt)$/i.test(entry.name)
    && entry.name.toLowerCase().replace(/(\.[a-z]{2,3})?\.(vtt|srt)$/i, '') === stem);
  if (!match) return null;
  try {
    const text = await (await fetch(fileUrl(match.path))).text();
    const vtt = /\.srt$/i.test(match.name) ? srtToVtt(text) : text;
    return { name: match.name, url: URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' })) };
  } catch {
    return null;
  }
}

// The screen reader: the browser's own voice, or espeak-ng through the launch bridge on a device whose
// browser has none (Automatic picks), or when chosen.
export function speakWith(text, { sys, onDevice, values = readA11y() }) {
  const voices = globalThis.speechSynthesis?.getVoices?.() ?? [];
  const useEspeak = onDevice && (values.reader === 'espeak' || (values.reader === 'auto' && !voices.length));
  if (useEspeak) {
    void sys('speech', { action: 'say', text, rate: values.rate });
    return 'espeak';
  }
  if (!globalThis.speechSynthesis) return null;
  try {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = values.rate / 175 * 1.05;
    speechSynthesis.speak(utterance);
    return 'browser';
  } catch {
    return null;
  }
}
