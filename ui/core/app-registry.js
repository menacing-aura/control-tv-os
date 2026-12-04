import { getStoreApp } from '../store/catalog.js';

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
    id: 'app-store',
    name: 'App Store',
    icon: 'store',
    category: 'system',
    entry: 'store',
    description: 'Find, install, and manage apps for Control OS.',
    tone: 'green',
    meta: 'Get apps',
    version: '0.2',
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

export const builtInApps = Object.freeze(builtIns.map((record) => Object.freeze({
  version: '0.1',
  ...record,
  title: record.name,
  system: true,
})));

let installedIds = () => [];
// 0.7.0: the Kids profile narrows the list to the apps a parent ticked.
let appFilter = null;

export function useAppFilter(filter) {
  appFilter = filter;
}

// The shell supplies the active profile's installed store apps.
export function useInstalledApps(provider) {
  installedIds = provider;
}

export function installedApps() {
  return installedIds().map(getStoreApp).filter(Boolean);
}

export function allApps() {
  return [...builtInApps, ...installedApps()];
}

export function listApps() {
  const apps = allApps();
  return appFilter ? apps.filter(appFilter) : apps;
}

export function isInstalled(id) {
  return builtInApps.some((app) => app.id === id) || installedIds().includes(id);
}

export function getApp(id) {
  return listApps().find((app) => app.id === id);
}
