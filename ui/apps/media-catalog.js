const asset = (name) => new URL(`../assets/${name}`, import.meta.url).href;

export const mediaCategories = [
  { id: 'movies', title: 'Movies' },
  { id: 'tv', title: 'TV' },
  { id: 'music', title: 'Music' },
  { id: 'photos', title: 'Photos' },
  { id: 'recent', title: 'Recent' },
  { id: 'favorites', title: 'Favorites' },
];

export const bundledMedia = [
  {
    id: 'beyond-the-blue',
    title: 'Beyond the Blue',
    description: 'Follow the last light along a remote coastline, where steep cliffs meet the open sea.',
    meta: 'Short film · 32 sec',
    type: 'video',
    category: 'movies',
    icon: 'play',
    artwork: 'art-coast',
    poster: asset('coast.webp'),
    source: asset('media-coast.webm'),
  },
  {
    id: 'the-drift',
    title: 'The Drift',
    description: 'An episode of Quiet Landscapes tracing the shapes and shadows of a desert dune field.',
    meta: 'Quiet Landscapes · Episode 1',
    type: 'video',
    category: 'tv',
    icon: 'play',
    artwork: 'art-desert',
    poster: asset('desert.webp'),
    source: asset('media-drift.webm'),
  },
  {
    id: 'night-signal',
    title: 'Night Signal',
    description: 'An original ambient track of slow chords and soft, pulsing synths.',
    meta: 'Ambient track · 32 sec',
    type: 'audio',
    category: 'music',
    icon: 'music',
    artwork: 'art-night',
    source: asset('media-night.ogg'),
  },
  {
    id: 'above-the-pines',
    title: 'Above the Pines',
    description: 'A snow-covered ridge above an evergreen forest at dawn.',
    meta: 'Photograph',
    type: 'photo',
    category: 'photos',
    icon: 'photos',
    artwork: 'art-ridge',
    source: asset('ridge.webp'),
  },
  {
    id: 'last-light',
    title: 'Last Light',
    description: 'A lighthouse at dusk, above the Atlantic.',
    meta: 'Photograph',
    type: 'photo',
    category: 'photos',
    icon: 'photos',
    artwork: 'art-coast',
    source: asset('coast.webp'),
  },
  {
    id: 'city-lights',
    title: 'City Lights',
    description: 'A night skyline reflected in still water.',
    meta: 'Photograph',
    type: 'photo',
    category: 'photos',
    icon: 'photos',
    artwork: 'art-night',
    source: asset('night.webp'),
  },
];

const localTypes = [
  { types: ['video/'], extensions: /\.(mp4|webm|m4v|mov|ogv|mkv)$/i, type: 'video', category: 'movies', icon: 'play', meta: 'Local video', artwork: 'art-local-video' },
  { types: ['audio/'], extensions: /\.(mp3|m4a|wav|oga|ogg|opus|aac|flac)$/i, type: 'audio', category: 'music', icon: 'music', meta: 'Local audio', artwork: 'art-local-audio' },
  { types: ['image/'], extensions: /\.(png|jpe?g|webp|gif|bmp|avif)$/i, type: 'photo', category: 'photos', icon: 'photos', meta: 'Local photo', artwork: 'art-local-photo' },
];

export function localMedia(file) {
  const format = localTypes.find(({ types, extensions }) =>
    types.some((prefix) => file.type.startsWith(prefix)) ||
    ((!file.type || file.type === 'application/octet-stream') && extensions.test(file.name)));
  if (!format) return null;

  const { type, category, icon, meta, artwork } = format;
  return {
    id: `local-${[...crypto.getRandomValues(new Uint32Array(3))].map((value) => value.toString(36)).join('-')}`,
    title: file.name.replace(/\.[a-z\d]+$/i, '') || file.name,
    description: 'Added from this device for this session.',
    source: URL.createObjectURL(file),
    type,
    category,
    icon,
    meta,
    artwork,
  };
}
