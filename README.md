# Control OS

Control OS is a fast, modern TV operating system designed for media, gaming, smart controls, and a clean remote-first experience. The v0.3 Development Preview runs in a browser and includes the launcher, Media Center, App Store, settings, profiles, Control Center, and notifications.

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
| Browser | Enter an HTTP or HTTPS address, or pick a quick-launch tile (Google, YouTube, Wikipedia, and more). On a Control OS device the page opens full screen in a real browser window; in the preview it opens in a new tab. See [Browser](#browser). |
| Music | Open the music library directly. |
| Photos | Open the photo library directly. |
| Files | Choose local video, audio, and image files for Media. |
| Game Hub | Practice remote navigation or open the simulated input selector. |
| App Store | Browse, install, open, and uninstall apps from the Control OS catalog. |
| Settings | Manage display, audio, accessibility, and preview device preferences. |

## Look and animations

Control OS starts with a short boot animation (press any key to skip it), then shows a living background behind every screen: a slow parallax pan across the bundled landscapes, a soft aurora glow, and drifting light particles. A glowing focus ring glides to the control you move to, focused tiles lift with a light sweep, pages slide in with their rows arriving one after another, and panels, Control Center, and notifications animate in on glass surfaces.

Choose how much moves in **Settings › Accessibility** (or **Display & Sound**) › **Animations**:

| Setting | What moves |
| --- | --- |
| Full | Everything above. |
| Reduced | Short fades only. No boot sequence, no moving background, and the focus ring jumps instead of gliding. |
| Off | Nothing. The focus outline replaces the ring. |

The **Reduced motion** switch in Accessibility, and your system's reduced-motion setting, limit Full to Reduced. The background pauses while a panel is open, media or a store app is playing, or the window is hidden. If a device cannot keep the background smooth during its first seconds, the background holds still and every other animation stays on; add `?fx=full` to the address to turn that check off. All animation uses transforms and opacity, and the particle canvas draws at half resolution at about 30 frames a second with at most 48 particles.

## Browser

Type an address with the keyboard or the on-screen keyboard, or choose a quick-launch tile. Only `http` and `https` addresses open; `example.com` becomes `https://example.com/`.

- **On a Control OS device** (started with `control-os` or `scripts/control-os-session.sh`), the interface asks the [launch bridge](#linux-launcher) to open the page with `POST /browse`. The page opens full screen in Chromium or Google Chrome, in a window without a toolbar, with its own browser profile in `~/.local/share/control-os/profiles/browser`, so sign-ins there stay separate from your everyday browser and from the streaming apps. Press Alt+F4 to come back to Control OS. Set `CONTROL_BROWSE_MODE=window` for a full-screen window with tabs and an address bar instead (F11 leaves full screen).
- **In the browser preview**, the page opens in a new tab.

## App Store

Open **App Store** from Apps, Home, Search, or **Settings › Apps**. The storefront has three sections:

- **Discover** shows a featured app and rows for Streaming, Entertainment, Gaming, Utilities, and Lifestyle.
- **My Apps** lists apps installed from the App Store and the apps included with Control OS.
- **Search** filters the catalog as you type, with the on-screen keyboard available.

Select any app to see its details, version, size, and category. **Install** shows a short simulated download. Press **Cancel** to stop it. When it finishes, a notification appears and the app joins the launcher, Search, and the recent-app row. **Uninstall** asks for confirmation, then removes the app and its saved data from the active profile. Apps included with Control OS cannot be uninstalled.

Installed apps belong to a profile. Main Profile installs and app data are saved in this browser and stay after a reload. Guest installs and app data are temporary, isolated from the Main Profile, and clear when Guest Mode ends or the preview restarts.

### Store apps

| App | Category | What you can do |
| --- | --- | --- |
| YouTube | Entertainment · Streaming | Opens YouTube’s TV interface (`youtube.com/tv`). See [Streaming apps](#streaming-apps). |
| Netflix | Entertainment · Streaming | Opens Netflix (`netflix.com/browse`). See [Streaming apps](#streaming-apps). |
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

### Streaming apps

YouTube and Netflix are real services, and both refuse to load inside another page, so Control OS does not embed them. Installing one adds a launcher. Opening it shows an **Opening YouTube…** screen and starts the real service:

- **On a Control OS device** (started with `scripts/control-os-session.sh`), the [launch bridge](#linux-launcher) opens the service full screen in its own Chromium or Chrome window.
- **In the browser preview**, the service opens in a new window. If the browser blocks the pop-up, a notification appears and the launch screen focuses an **Open** button that tries again. You can also allow pop-ups for the preview.

Press **Back** on the launch screen to return to Control OS, or **Open again** to bring the service back. Both apps need an internet connection and your own account: a Google account for YouTube and a Netflix membership for Netflix. Control OS never sees your sign-in. Tiles use original artwork; YouTube and Netflix are trademarks of their owners, and Control OS is not affiliated with either.

Notes:

- **Netflix needs Widevine DRM.** Google Chrome includes it. Plain Chromium often does not; install your distribution’s Widevine package or use Google Chrome, or Netflix shows a playback error. The launcher prefers Google Chrome for Netflix when it is installed.
- **YouTube’s TV interface** redirects ordinary desktop browsers to the regular site. The Linux launcher sends a TV user agent for YouTube (set in `configs/apps.json`), so it stays in the remote-friendly interface. In the browser preview you may land on regular YouTube.

### Add a store app

1. Add a record to `storeApps` in [ui/store/catalog.js](ui/store/catalog.js) with a unique `store-` `id`, `name`, `icon`, `category` (one of `storeCategories`), `module`, `description`, `details`, `tone`, `meta`, `version`, `size`, and an `artwork` class such as `art-coast`.
2. Create `ui/store/apps/<module>.js` that exports `render({ app, data })`, which returns the app's markup, and `mount(context)`, which wires up its behavior. Give every control `data-focus`, group controls into rows with `data-focus-row`, and mark the first control with `data-initial-focus`. The `button` and `actionButton` helpers in [ui/components/markup.js](ui/components/markup.js) do this for you.
3. Register the module in [ui/store/apps/index.js](ui/store/apps/index.js).
4. Add any new icon to [ui/scripts/icons.js](ui/scripts/icons.js) and styles to [ui/styles/store-apps.css](ui/styles/store-apps.css).

The `context` passed to `mount` includes `root`, `store`, `notify`, `focus`, `on(target, type, listener)` for listeners that are removed when the app closes, `signal`, and `load()` and `save(value)` for the app's per-profile data. `mount` can return `unmount()` for cleanup, `pause()` for standby, and `back()`, which returns `true` when the app handles Esc itself, such as leaving full screen.

## Linux launcher

These scripts run Control OS on a Linux device with Chromium or Google Chrome. They need `bash` and `python3` (standard library only).

| File | Purpose |
| --- | --- |
| [scripts/control-os-session.sh](scripts/control-os-session.sh) | Starts a local web server for `ui/` on `127.0.0.1:8000`, the launch bridge on `127.0.0.1:8787`, and the interface full screen in kiosk mode. Closing the window stops everything it started. Options: `--windowed`, `--session` (restart the browser after a crash), `--no-browser`. The installed `control-os` command runs this script. |
| [scripts/control-os-xsession.sh](scripts/control-os-xsession.sh) | The login-screen session: keeps the screen awake, starts a small window manager if one is installed (`openbox`, for example), and runs the session script with `--session`. |
| [scripts/control-launch.sh](scripts/control-launch.sh) | `control-launch.sh <app-id>` starts one streaming app full screen. Only ids in `configs/apps.json` are accepted. |
| [scripts/control-browse.sh](scripts/control-browse.sh) | `control-browse.sh <url>` opens one http or https page full screen for the Browser app, with its own profile. |
| [scripts/launch-bridge.py](scripts/launch-bridge.py) | A small local service the interface calls to start an app. |
| [configs/apps.json](configs/apps.json) | The allowed apps: id, URL, launch mode (`kiosk` or `app`), optional user agent, and whether the app needs DRM. |

The launcher looks for `chromium`, `chromium-browser`, `google-chrome-stable`, `google-chrome`, and then Flatpak `org.chromium.Chromium` (Google Chrome first for apps that need DRM). Each app gets its own browser profile under `~/.local/share/control-os/profiles/<app-id>`, so sign-ins persist between launches. Snap Chromium (Ubuntu) and Flatpak Chromium keep profiles in their own folders, `~/snap/chromium/common/control-os` and `~/.var/app/org.chromium.Chromium/data/control-os`. The session log is `~/.local/share/control-os/logs/session.log`. Set these variables to adjust it:

| Variable | Effect |
| --- | --- |
| `CONTROL_BROWSER` | Use this Chromium-based browser instead of detection. |
| `CONTROL_BROWSER_FLAGS` | Extra browser flags, separated by spaces, such as `--ozone-platform=wayland`. |
| `CONTROL_UI_PORT`, `CONTROL_BRIDGE_PORT` | Ports for the interface (default `8000`) and the bridge (default `8787`). A busy default port moves to the next free one; a port set here must be free. |
| `CONTROL_BROWSE_MODE` | `app` (default) opens Browser pages in a full-screen window without a toolbar; `window` uses a full-screen window with tabs and an address bar. |
| `CONTROL_NO_BROWSER=1` | Same as `--no-browser`: start the server and bridge, print the address, and wait. |
| `CONTROL_NO_BRIDGE=1` | Run the session without the bridge. Streaming apps then open in a browser window. |
| `CONTROL_LAUNCH_DRY_RUN=1` | Print the commands instead of running them. |
| `CONTROL_BRIDGE_DRY_RUN=1` | Make the bridge report the browser command without starting a browser. |

### How the interface starts an app

The session opens the interface at `http://127.0.0.1:8000/?bridge=8787`. When the page is served from `127.0.0.1` or `localhost` and has a `bridge` port, opening a streaming app first sends `POST http://127.0.0.1:<port>/launch` with `{"id": "store-youtube"}`. If the bridge answers within 0.7 seconds, the app opens full screen. Otherwise the interface falls back to a new browser window. Without the `bridge` parameter the interface never contacts the bridge.

The bridge is deliberately narrow:

- It listens on `127.0.0.1` only, and rejects requests whose `Host` or `Origin` is not this machine.
- It accepts `POST /launch` with a JSON `id`, `POST /browse` with a JSON `url`, and `GET /health`. Started with `--allow-exit`, as the session does, it also accepts `POST /exit`, which ends the session that started it (Control Center › Power › Exit Control OS). An id that is not in `configs/apps.json` gets `403`; a malformed request gets `400`.
- It runs `scripts/control-launch.sh` with the id as a single argument, without a shell. Streaming URLs and commands always come from `configs/apps.json`, never from the request.
- `POST /browse` parses the address with Python's `urllib.parse` and accepts it only when the scheme is `http` or `https`, it has a host, no user name or password, no spaces, control characters, or backslashes, and at most 2048 characters. Anything else, such as `file:`, `javascript:`, `chrome:`, `data:`, or `about:`, gets `403`. The normalized address goes to `scripts/control-browse.sh` as a single argument, without a shell, and the script checks it again.

Run the bridge tests with `python3 -m unittest discover -s tests -v` (standard library only; no browser starts).

To add a streaming app, add it to `storeApps` in [ui/store/catalog.js](ui/store/catalog.js) with `module: 'streaming'`, `streaming: true`, and a `launch` URL, and add the same id and URL to `configs/apps.json`.

When a streaming app runs full screen in kiosk mode, close it with the browser’s close shortcut (usually Alt+F4) to return to Control OS.

## Install on Linux

Control OS ships as a Debian package for Linux Mint, Ubuntu, and Debian. Build it from the repository (needs `dpkg-deb`; nothing is downloaded):

```sh
packaging/build-deb.sh            # writes dist/control-os_0.3.0_all.deb
```

Install it, with a browser if you do not have one yet. Netflix needs **Google Chrome**, which includes Widevine DRM; Chromium is enough for everything else.

```sh
sudo apt install ./dist/control-os_0.3.0_all.deb
```

The package puts the interface and scripts in `/usr/share/control-os`, and adds `control-os`, `control-os-launch`, an application menu entry, and a login-screen session. Browser profiles and logs are kept per user in `~/.local/share/control-os` (or `$XDG_DATA_HOME/control-os`).

### Launch

- **From the menu:** open **Control OS** in the application menu for full screen. Right-click it and choose **Open in a Window** for a normal window.
- **From a terminal:** `control-os` (full screen), `control-os --windowed`, or `control-os --no-browser` to start only the local server and bridge and print the address. `control-os --help` lists every option; `man control-os` has the details.

Only one Control OS runs per user. It uses ports 8000 and 8787 on `127.0.0.1`, and moves to the next free port when one is busy. App data is saved per address, so it is kept as long as the ports stay the same.

### Run it as a TV session

1. Log out of Cinnamon.
2. On the login screen, select your name, then choose **Control OS** from the session menu (the icon next to the password field on Linux Mint).
3. Sign in. Control OS starts full screen. If the browser crashes, it restarts; after five crashes in a minute the session ends.

To get back to Cinnamon, exit Control OS, which logs you out, then choose **Cinnamon** in the session menu and sign in again. The login screen remembers the last session you chose.

### Exit Control OS

- Press **Q** (or **F2** while typing) to open Control Center, then choose **Power › Exit Control OS**.
- Or press **Ctrl+Shift+Q**, the browser's quit shortcut. In a window, Alt+F4 also works.

In the TV session, exiting logs out. Streaming apps opened from Control OS run in their own windows; close them with Ctrl+Shift+Q or Alt+F4.

### Uninstall

```sh
sudo apt remove control-os
```

This leaves your browser profiles and logs in `~/.local/share/control-os`; delete that folder to remove them too.

## App registry

The launcher, search, and recent-app row read the registry at [ui/core/app-registry.js](ui/core/app-registry.js). `listApps()` returns the built-in apps followed by the active profile's installed store apps, and `getApp(id)` finds one. Each record has a stable `id`, display `name`, `icon`, grouping `category`, route `entry`, and `version`. Its `description`, `tone`, and `meta` fields supply launcher presentation. Built-in records are marked `system` and cannot be uninstalled. Add a record to `builtIns` to list another built-in app. Implement a matching entry handler for a new destination.

## Settings and profiles

The centralized settings store saves volume, mute, theme, display mode, accessibility, simulated wireless and input preferences, and the sleep timer deadline in browser storage. The Main Profile saves recent apps and media, Favorites, resume positions, installed store apps, and the last navigation section. Guest activity is temporary and isolated from the Main Profile. The chosen profile stays selected on reload.

## Preview limits

Wi-Fi, Bluetooth, and source changes are simulated. The network indicator also reports the browser’s own online status. App Store downloads are simulated, and every catalog app except YouTube and Netflix is bundled with the preview. YouTube and Netflix open the real services and need an internet connection. Weather needs an internet connection for new forecasts. Sleep, Restart, and Power off affect the preview session. Volume and mute affect playback inside Control OS.

Bundled media is original. Control OS reads files only after you choose them. Imported files are available to the profile that chose them until the preview reloads or restarts. Guest imports also clear when leaving Guest Mode. Media format support depends on the browser. Full screen uses the browser’s full-screen mode where available and expands the player inside the preview otherwise.

## Repository structure

- `ui/` holds the TV interface, built-in apps, shared components, services, styles, and media. `ui/store/` holds the App Store, its catalog, and the store apps.
- `scripts/` holds the Linux session, launchers, and launch bridge. `tests/` holds the launch bridge tests. `configs/apps.json` lists the apps the launcher may start.
- `packaging/` holds the Debian package: `build-deb.sh`, the package metadata, desktop entries, icon, and manual pages. `VERSION` holds the version, which the build checks against the interface.
- `services/`, `system/`, `assets/`, and `docs/` hold the wider project structure.
