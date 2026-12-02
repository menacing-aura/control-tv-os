export const sections = [
  { id: 'home', title: 'Home', description: 'Featured content and recent activity.', icon: 'home' },
  { id: 'apps', title: 'Apps', description: 'Browse the app launcher.', icon: 'apps' },
  { id: 'media', title: 'Live & Media', description: 'Explore the media collection.', icon: 'live' },
  { id: 'inputs', title: 'Inputs', description: 'Choose a TV source.', icon: 'input' },
  { id: 'gaming', title: 'Gaming', description: 'Open Game Hub or choose a source.', icon: 'gamepad' },
  { id: 'settings', title: 'Settings', description: 'Explore Control OS settings.', icon: 'settings' },
];

export const featured = {
  id: 'beyond-the-blue',
  title: 'Beyond the Blue',
  description: 'Follow the last light along a remote coastline, where steep cliffs meet the open sea.',
  icon: 'play',
  artwork: 'art-coast',
  category: 'Short film',
  meta: '4K · Nature',
};

export const continueItems = [
  { ...featured, meta: '18 min left', progress: 57 },
  {
    id: 'the-drift',
    title: 'The Drift',
    description: 'A slow journey through shifting dunes and the long shadows of the desert.',
    icon: 'play',
    artwork: 'art-desert',
    meta: '32 min left',
    progress: 34,
  },
  {
    id: 'night-signal',
    title: 'Night Signal',
    description: 'An ambient session of late-night electronics and soft, pulsing synths.',
    icon: 'music',
    artwork: 'art-night',
    meta: '12 min left',
    progress: 72,
  },
  {
    id: 'above-the-pines',
    title: 'Above the Pines',
    description: 'Climb through an alpine forest to the quiet of a snow-covered ridgeline.',
    icon: 'play',
    artwork: 'art-ridge',
    meta: '24 min left',
    progress: 42,
  },
];

export const apps = [
  { id: 'app-media', title: 'Media', description: 'Browse the featured titles in the preview.', icon: 'media', tone: 'blue', meta: 'Video library' },
  { id: 'app-browser', title: 'Browser', description: 'Preview how a web browser opens from the launcher.', icon: 'globe', tone: 'aqua', meta: 'Explore the web' },
  { id: 'app-music', title: 'Music', description: 'Preview a listening library for albums and playlists.', icon: 'music', tone: 'indigo', meta: 'Albums & playlists' },
  { id: 'app-photos', title: 'Photos', description: 'Preview a gallery for viewing photos on the TV.', icon: 'photos', tone: 'peach', meta: 'Photo gallery' },
  { id: 'app-files', title: 'Files', description: 'Preview the launcher entry for browsing files.', icon: 'folder', tone: 'slate', meta: 'File browser' },
  { id: 'app-game-hub', title: 'Game Hub', description: 'Explore the gaming section and available source options.', icon: 'gamepad', tone: 'orange', meta: 'Games & sources' },
];

export const inputs = [
  { id: 'hdmi-1', title: 'HDMI 1', description: 'Select HDMI 1 as the source in this preview.', icon: 'input', meta: 'HDMI' },
  { id: 'hdmi-2', title: 'HDMI 2', description: 'Select HDMI 2 as the source in this preview.', icon: 'input', meta: 'HDMI' },
  { id: 'hdmi-3', title: 'HDMI 3', description: 'Select HDMI 3 as the source in this preview.', icon: 'input', meta: 'HDMI' },
  { id: 'av-other', title: 'AV / Other', description: 'Select a legacy source in this preview.', icon: 'av', meta: 'Other source' },
];

export const quickControls = [
  { id: 'wifi', title: 'Wi-Fi', description: 'Preview wireless network controls.', icon: 'wifi', meta: 'Network options' },
  { id: 'bluetooth', title: 'Bluetooth', description: 'Preview device pairing controls.', icon: 'bluetooth', meta: 'Device pairing' },
  { id: 'audio', title: 'Audio', description: 'Preview audio output and volume controls.', icon: 'audio', meta: 'Volume & output' },
  { id: 'sleep', title: 'Sleep timer', description: 'Choose when the preview should go to sleep.', icon: 'clock', meta: 'Set a timer' },
  { id: 'display', title: 'Display', description: 'Preview picture and display controls.', icon: 'display', meta: 'Picture settings' },
  { id: 'power', title: 'Power', description: 'Open the preview power controls.', icon: 'power', meta: 'Power options' },
];

export const settingsCategories = [
  { id: 'network', title: 'Network', description: 'Wireless networks and connection status.', icon: 'wifi' },
  { id: 'bluetooth', title: 'Bluetooth', description: 'Pairing options for wireless accessories.', icon: 'bluetooth' },
  { id: 'display-sound', title: 'Display & Sound', description: 'Picture preferences and audio output.', icon: 'display' },
  { id: 'controllers', title: 'Controllers & Remotes', description: 'Remote controls, keyboards, and controller pairing.', icon: 'remote' },
  { id: 'app-management', title: 'Apps', description: 'App information and launcher preferences.', icon: 'apps' },
  { id: 'storage', title: 'Storage', description: 'Storage and media location preferences.', icon: 'storage' },
  { id: 'accessibility', title: 'Accessibility', description: 'Text, motion, and navigation preferences.', icon: 'accessibility' },
  { id: 'privacy', title: 'Privacy', description: 'Permissions and activity preferences.', icon: 'privacy' },
  { id: 'system', title: 'System', description: 'Date, time, and general preferences.', icon: 'system' },
  { id: 'about', title: 'About Control OS', description: 'Control OS version information.', icon: 'info' },
];

export const searchItems = [
  ...[featured, ...continueItems.filter(({ id }) => id !== featured.id)].map((item) => ({ ...item, kind: 'content' })),
  ...apps.map((item) => ({ ...item, kind: 'app' })),
  ...inputs.map((item) => ({ ...item, kind: 'input' })),
  ...settingsCategories.map((item) => ({ ...item, kind: 'setting' })),
];
