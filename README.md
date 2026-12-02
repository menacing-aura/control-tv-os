# Control OS

Control OS is a fast, modern TV operating system designed for media, gaming, smart controls, and a clean remote-first experience. The v0.2 Development Preview runs in a browser and includes the launcher, Media Center, App Store, settings, profiles, Control Center, and notifications.

## Run the preview

From the repository root, start the static server:

```sh
python3 -m http.server 8000 --directory ui
```

Open forwarded port **8000** from the **Ports** panel in GitHub Codespaces. Locally, open `http://localhost:8000/`. There is no package installation or build step.

## Keyboard and remote controls

| Control | Action |
| --- | --- |
| Arrow keys | Move focus between controls. Left and Right adjust a focused player slider or move a text cursor. |
| Enter | Activate the focused control. |
| Escape or Backspace | Close an overlay or go to the previous screen. In Search and Browser, Backspace edits text and goes back when the field is empty. |
| Q or F2 | Open or close Control Center. Use F2 while editing text. |
| + or − | Adjust media volume outside text fields. |
| M | Toggle mute outside text fields. |

Search and Browser also offer an on-screen keyboard. Add media through **Add local media** in Media Center or **Choose files** in Files. The browser provides the file picker. Open any title to use the on-screen playback, seek, volume, and full-screen controls.

## Built-in apps

| App | What you can do |
| --- | --- |
| Media | Browse Movies, TV, Music, Photos, Recent, and Favorites. Play original bundled samples or choose local files. |
| Browser | Enter an HTTP or HTTPS address to open it in a browser tab. |
| Music | Open the music library directly. |
| Photos | Open the photo library directly. |
| Files | Choose local video, audio, and image files for Media. |
| Game Hub | Practice remote navigation or open the simulated input selector. |
| App Store | Browse, install, open, and uninstall apps from the Control OS catalog. |
| Settings | Manage display, audio, accessibility, and preview device preferences. |

## App Store

Open **App Store** from Apps, Home, Search, or **Settings › Apps**. The storefront has three sections:

- **Discover** shows a featured app and rows for Entertainment, Gaming, Utilities, and Lifestyle.
- **My Apps** lists apps installed from the App Store and the apps included with Control OS.
- **Search** filters the catalog as you type, with the on-screen keyboard available.

Select any app to see its details, version, size, and category. **Install** shows a short simulated download. Press **Cancel** to stop it. When it finishes, a notification appears and the app joins the launcher, Search, and the recent-app row. **Uninstall** asks for confirmation, then removes the app and its saved data from the active profile. Apps included with Control OS cannot be uninstalled.

Installed apps belong to a profile. Main Profile installs and app data are saved in this browser and stay after a reload. Guest installs and app data are temporary, isolated from the Main Profile, and clear when Guest Mode ends or the preview restarts.

### Store apps

| App | Category | What you can do |
| --- | --- | --- |
| Night Radio | Entertainment | Play the bundled late-night station with a live audio visualizer. Follows system volume and mute. |
| Ambient | Entertainment | Show a slow landscape slideshow with a clock. Previous and Next change the scene. Full screen hides the bars; Esc exits it. |
| Snake | Gaming | Press Enter to play, steer with the arrow keys, and press Enter or Esc to pause. Best score is saved per profile. |
| Tile Merge | Gaming | Slide tiles with the arrow keys to reach 2048. Press Enter to play or pause. |
| Clock & Timers | Utilities | World clock, stopwatch with laps, and a countdown timer that notifies you when it ends. |
| Calculator | Utilities | Remote-friendly keypad. Number keys, `*`, `/`, and `=` also work; `+` and `−` keep adjusting volume. |
| Notes | Utilities | Write short notes with a keyboard or the on-screen keyboard. |
| Unit Converter | Utilities | Convert length, weight, temperature, and volume. |
| Weather | Lifestyle | Current conditions and a five-day forecast from the free [Open-Meteo](https://open-meteo.com/) API, which needs no key. Shows the last loaded forecast when offline. |
| Breathe | Lifestyle | A guided breathing session of one, three, or five minutes. |

While a game is playing, the arrow keys control the game. Press Enter or Esc to pause, and the arrow keys move focus again.

### Add a store app

1. Add a record to `storeApps` in [ui/store/catalog.js](ui/store/catalog.js) with a unique `store-` `id`, `name`, `icon`, `category` (one of `storeCategories`), `module`, `description`, `details`, `tone`, `meta`, `version`, `size`, and an `artwork` class such as `art-coast`.
2. Create `ui/store/apps/<module>.js` that exports `render({ app, data })`, which returns the app's markup, and `mount(context)`, which wires up its behavior. Give every control `data-focus`, group controls into rows with `data-focus-row`, and mark the first control with `data-initial-focus`. The `button` and `actionButton` helpers in [ui/components/markup.js](ui/components/markup.js) do this for you.
3. Register the module in [ui/store/apps/index.js](ui/store/apps/index.js).
4. Add any new icon to [ui/scripts/icons.js](ui/scripts/icons.js) and styles to [ui/styles/store-apps.css](ui/styles/store-apps.css).

The `context` passed to `mount` includes `root`, `store`, `notify`, `focus`, `on(target, type, listener)` for listeners that are removed when the app closes, `signal`, and `load()` and `save(value)` for the app's per-profile data. `mount` can return `unmount()` for cleanup, `pause()` for standby, and `back()`, which returns `true` when the app handles Esc itself, such as leaving full screen.

## App registry

The launcher, search, and recent-app row read the registry at [ui/core/app-registry.js](ui/core/app-registry.js). `listApps()` returns the built-in apps followed by the active profile's installed store apps, and `getApp(id)` finds one. Each record has a stable `id`, display `name`, `icon`, grouping `category`, route `entry`, and `version`. Its `description`, `tone`, and `meta` fields supply launcher presentation. Built-in records are marked `system` and cannot be uninstalled. Add a record to `builtIns` to list another built-in app. Implement a matching entry handler for a new destination.

## Settings and profiles

The centralized settings store saves volume, mute, theme, display mode, accessibility, simulated wireless and input preferences, and the sleep timer deadline in browser storage. The Main Profile saves recent apps and media, Favorites, resume positions, installed store apps, and the last navigation section. Guest activity is temporary and isolated from the Main Profile. The chosen profile stays selected on reload.

## Preview limits

Wi-Fi, Bluetooth, and source changes are simulated. The network indicator also reports the browser’s own online status. App Store downloads are simulated, and every catalog app is bundled with the preview. Weather needs an internet connection for new forecasts. Sleep, Restart, and Power off affect the preview session. Volume and mute affect playback inside Control OS.

Bundled media is original. Control OS reads files only after you choose them. Imported files are available to the profile that chose them until the preview reloads or restarts. Guest imports also clear when leaving Guest Mode. Media format support depends on the browser. Full screen uses the browser’s full-screen mode where available and expands the player inside the preview otherwise.

## Repository structure

- `ui/` holds the TV interface, built-in apps, shared components, services, styles, and media. `ui/store/` holds the App Store, its catalog, and the store apps.
- `services/`, `system/`, `configs/`, `assets/`, `scripts/`, and `docs/` hold the wider project structure.
