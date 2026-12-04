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
  meta: 'Nature',
};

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
  { id: 'inputs', title: 'Inputs', description: 'Choose an input in the preview.', icon: 'input', meta: 'Source selection' },
  { id: 'settings', title: 'Settings', description: 'Open Control OS settings.', icon: 'settings', meta: 'Preferences' },
  { id: 'power', title: 'Power', description: 'Open the preview power controls.', icon: 'power', meta: 'Power options' },
];

export const settingsCategories = [
  { id: 'network', title: 'Network', description: 'Wireless networks and connection status.', icon: 'wifi' },
  { id: 'bluetooth', title: 'Bluetooth', description: 'Pairing options for wireless accessories.', icon: 'bluetooth' },
  { id: 'display-sound', title: 'Display & Sound', description: 'Picture preferences and audio output.', icon: 'display' },
  { id: 'controllers', title: 'Controllers & Remotes', description: 'Remote guide: every button and keyboard key.', icon: 'remote' },
  { id: 'remote', title: 'Remote', description: 'The cursor on web pages: speed and hold OK to scroll.', icon: 'cursor' },
  { id: 'app-management', title: 'Apps', description: 'App information and launcher preferences.', icon: 'apps' },
  { id: 'storage', title: 'Storage', description: 'Storage and media location preferences.', icon: 'storage' },
  { id: 'accessibility', title: 'Accessibility', description: 'Text, motion, and navigation preferences.', icon: 'accessibility' },
  { id: 'home-screen', title: 'Home screen', description: 'Weather, Most used, clock format, and the app that opens at start.', icon: 'home' },
  { id: 'power-saving', title: 'Power saving', description: 'Dim the picture and go to standby when idle.', icon: 'power' },
  { id: 'privacy', title: 'Privacy', description: 'Activity history and clearing recently used.', icon: 'privacy' },
  { id: 'parental', title: 'Parental controls', description: 'A PIN for chosen apps, the App Store, and Terminal.', icon: 'lock' },
  { id: 'screensaver', title: 'Screensaver', description: 'The robot core screensaver and when it starts.', icon: 'robot' },
  { id: 'bedtime', title: 'Bedtime mode', description: 'Dim and warm the screen on a schedule.', icon: 'moon' },
  { id: 'system', title: 'System', description: 'Date, time, and general preferences.', icon: 'system' },
  // 0.8.0 system panels (ui/core/hub.js); "hub:<feature>" opens that feature's panel.
  { id: 'hub:phone-remote', title: 'Phone remote', description: 'Control the TV and type from your phone.', icon: 'remote' },
  { id: 'hub:voice', title: 'Voice Assistant', description: 'Say or type "open YouTube" or "volume 30".', icon: 'audio' },
  { id: 'hub:wifi-manager', title: 'Wi-Fi manager', description: 'Saved networks, connection details, and a troubleshooter.', icon: 'wifi' },
  { id: 'hub:bluetooth', title: 'Bluetooth devices', description: 'Pair controllers, headphones, speakers, and keyboards.', icon: 'bluetooth' },
  { id: 'hub:casting', title: 'Casting', description: 'Send videos, music, and photos from phone apps.', icon: 'live' },
  { id: 'hub:mirroring', title: 'Screen Mirroring', description: 'Show an iPhone, iPad, or Mac screen on the TV.', icon: 'display' },
  { id: 'hub:hdmi', title: 'HDMI devices', description: 'Displays, HDMI audio, and connected HDMI devices.', icon: 'input' },
  { id: 'hub:cec', title: 'HDMI-CEC', description: 'TV power, its remote, and switching HDMI devices.', icon: 'remote' },
  { id: 'hub:pip', title: 'Picture-in-Picture', description: 'Keep a video playing in a corner (W while it plays).', icon: 'media' },
  { id: 'hub:split', title: 'Split screen', description: 'Two videos side by side.', icon: 'tiles' },
  { id: 'hub:accounts', title: 'People', description: 'Each person gets their own apps, settings, history, and picks.', icon: 'profile' },
  { id: 'hub:ambient', title: 'Ambient Mode', description: 'Art, scenes, your photos, time, and weather.', icon: 'sparkle' },
  { id: 'hub:guest', title: 'Guest Mode', description: 'A temporary session that clears itself, sign-ins included.', icon: 'profile' },
  { id: 'hub:sync', title: 'Cloud Sync', description: 'Keep your TVs in step through your own folder or WebDAV.', icon: 'refresh' },
  { id: 'hub:backup', title: 'Backup & Restore', description: 'Save your whole setup and bring it back.', icon: 'download' },
  { id: 'hub:updates', title: 'System updates', description: 'Check, download, install, and roll back updates.', icon: 'download' },
  { id: 'hub:storage-manager', title: 'Storage Manager', description: 'What uses space, and cleaning caches and downloads.', icon: 'storage' },
  { id: 'hub:files', title: 'File Manager', description: 'USB drives, Downloads, your media, and network storage.', icon: 'folder' },
  { id: 'hub:shares', title: 'Network shares', description: 'Connect to Windows, Mac, and NAS shares (SMB and NFS).', icon: 'globe' },
  { id: 'hub:game', title: 'Game Mode', description: 'Lowest latency, controller navigation, and an FPS overlay.', icon: 'gamepad' },
  { id: 'hub:accessibility-center', title: 'Accessibility Center', description: 'Captions, text size, screen reader, contrast, and color filters.', icon: 'accessibility' },
  { id: 'hub:developer', title: 'Developer Mode', description: 'Debug overlay, logs, performance stats, and sideloaded web apps.', icon: 'terminal' },
  { id: 'hub:android', title: 'Android apps', description: 'Install and open Android apps where this TV supports them.', icon: 'apps' },
  { id: 'about', title: 'About Control OS', description: 'Control OS version information.', icon: 'info' },
];

// Settings a Kids profile keeps (0.7.0).
export const kidsSettings = Object.freeze(['display-sound', 'accessibility', 'hub:accessibility-center', 'screensaver', 'bedtime', 'about']);
