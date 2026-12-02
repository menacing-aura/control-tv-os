const builtIns = [
  {
    id: 'app-media',
    name: 'Media',
    icon: 'media',
    category: 'entertainment',
    entry: 'media',
    description: 'Play sample titles and media files you choose.',
    tone: 'blue',
    meta: 'Media library',
  },
  {
    id: 'app-browser',
    name: 'Browser',
    icon: 'globe',
    category: 'utilities',
    entry: 'browser',
    description: 'Open a web address from the launcher.',
    tone: 'aqua',
    meta: 'Web links',
  },
  {
    id: 'app-music',
    name: 'Music',
    icon: 'music',
    category: 'entertainment',
    entry: 'music',
    description: 'Listen to sample tracks and imported audio.',
    tone: 'indigo',
    meta: 'Audio library',
  },
  {
    id: 'app-photos',
    name: 'Photos',
    icon: 'photos',
    category: 'entertainment',
    entry: 'photos',
    description: 'View sample photographs and images you choose.',
    tone: 'peach',
    meta: 'Photo gallery',
  },
  {
    id: 'app-files',
    name: 'Files',
    icon: 'folder',
    category: 'utilities',
    entry: 'files',
    description: 'Choose local video, audio, and image files for Media.',
    tone: 'slate',
    meta: 'Local media',
  },
  {
    id: 'app-game-hub',
    name: 'Game Hub',
    icon: 'gamepad',
    category: 'gaming',
    entry: 'games',
    description: 'Explore preview gaming sources.',
    tone: 'orange',
    meta: 'Gaming sources',
  },
  {
    id: 'app-settings',
    name: 'Settings',
    icon: 'settings',
    category: 'system',
    entry: 'settings',
    description: 'Manage Control OS preferences and preview device controls.',
    tone: 'slate',
    meta: 'System preferences',
  },
];

export const apps = Object.freeze(builtIns.map((record) => Object.freeze({
  ...record,
  title: record.name,
  version: '0.1',
})));

export function getApp(id) {
  return apps.find((app) => app.id === id);
}
