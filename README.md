# Control OS

Control OS is a fast, modern TV operating system designed for media, gaming, smart controls, and a clean remote-first experience. The v0.1 Development Preview runs in a browser and includes the launcher, Media Center, settings, profiles, Control Center, and notifications.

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
| Settings | Manage display, audio, accessibility, and preview device preferences. |

## App registry

The launcher, search, and recent-app row read the built-in registry at [ui/core/app-registry.js](ui/core/app-registry.js). Each record has a stable `id`, display `name`, `icon`, grouping `category`, route `entry`, and `version`. Its `description`, `tone`, and `meta` fields supply launcher presentation. Add a record to list another built-in app. Implement a matching entry handler for a new destination.

## Settings and profiles

The centralized settings store saves volume, mute, theme, display mode, accessibility, simulated wireless and input preferences, and the sleep timer deadline in browser storage. The Main Profile saves recent apps and media, Favorites, resume positions, and the last navigation section. Guest activity is temporary and isolated from the Main Profile. The chosen profile stays selected on reload.

## Preview limits

Wi-Fi, Bluetooth, and source changes are simulated. The network indicator also reports the browser’s own online status. Sleep, Restart, and Power off affect the preview session. Volume and mute affect playback inside Control OS.

Bundled media is original. Control OS reads files only after you choose them. Imported files are available to the profile that chose them until the preview reloads or restarts. Guest imports also clear when leaving Guest Mode. Media format support depends on the browser. Full screen uses the browser’s full-screen mode where available and expands the player inside the preview otherwise.

## Repository structure

- `ui/` holds the TV interface, built-in apps, shared components, services, styles, and media.
- `services/`, `system/`, `configs/`, `assets/`, `scripts/`, and `docs/` hold the wider project structure.
