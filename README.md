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
| [scripts/launch-bridge.py](scripts/launch-bridge.py) | A small local service the interface calls to start an app. |
| [configs/apps.json](configs/apps.json) | The allowed apps: id, URL, launch mode (`kiosk` or `app`), optional user agent, and whether the app needs DRM. |

The launcher looks for `chromium`, `chromium-browser`, `google-chrome-stable`, `google-chrome`, and then Flatpak `org.chromium.Chromium` (Google Chrome first for apps that need DRM). Each app gets its own browser profile under `~/.local/share/control-os/profiles/<app-id>`, so sign-ins persist between launches. Snap Chromium (Ubuntu) and Flatpak Chromium keep profiles in their own folders, `~/snap/chromium/common/control-os` and `~/.var/app/org.chromium.Chromium/data/control-os`. The session log is `~/.local/share/control-os/logs/session.log`. Set these variables to adjust it:

| Variable | Effect |
| --- | --- |
| `CONTROL_BROWSER` | Use this Chromium-based browser instead of detection. |
| `CONTROL_BROWSER_FLAGS` | Extra browser flags, separated by spaces, such as `--ozone-platform=wayland`. |
| `CONTROL_UI_PORT`, `CONTROL_BRIDGE_PORT` | Ports for the interface (default `8000`) and the bridge (default `8787`). A busy default port moves to the next free one; a port set here must be free. |
| `CONTROL_NO_BROWSER=1` | Same as `--no-browser`: start the server and bridge, print the address, and wait. |
| `CONTROL_NO_BRIDGE=1` | Run the session without the bridge. Streaming apps then open in a browser window. |
| `CONTROL_LAUNCH_DRY_RUN=1` | Print the commands instead of running them. |
| `CONTROL_BRIDGE_DRY_RUN=1` | Make the bridge report the browser command without starting a browser. |

### How the interface starts an app

The session opens the interface at `http://127.0.0.1:8000/?bridge=8787`. When the page is served from `127.0.0.1` or `localhost` and has a `bridge` port, opening a streaming app first sends `POST http://127.0.0.1:<port>/launch` with `{"id": "store-youtube"}`. If the bridge answers within 0.7 seconds, the app opens full screen. Otherwise the interface falls back to a new browser window. Without the `bridge` parameter the interface never contacts the bridge.

The bridge is deliberately narrow:

- It listens on `127.0.0.1` only, and rejects requests whose `Host` or `Origin` is not this machine.
- It accepts one request, `POST /launch` with a JSON `id`, plus `GET /health`. Started with `--allow-exit`, as the session does, it also accepts `POST /exit`, which ends the session that started it (Control Center › Power › Exit Control OS). An id that is not in `configs/apps.json` gets `403`; a malformed request gets `400`.
- It runs `scripts/control-launch.sh` with the id as a single argument, without a shell. URLs and commands always come from `configs/apps.json`, never from the request.

To add a streaming app, add it to `storeApps` in [ui/store/catalog.js](ui/store/catalog.js) with `module: 'streaming'`, `streaming: true`, and a `launch` URL, and add the same id and URL to `configs/apps.json`.

When a streaming app runs full screen in kiosk mode, close it with the browser’s close shortcut (usually Alt+F4) to return to Control OS.

## Install on Linux

Control OS ships as a Debian package for Linux Mint, Ubuntu, and Debian. Build it from the repository (needs `dpkg-deb`; nothing is downloaded):

```sh
packaging/build-deb.sh            # writes dist/control-os_0.2.0_all.deb
```

Install it, with a browser if you do not have one yet. Netflix needs **Google Chrome**, which includes Widevine DRM; Chromium is enough for everything else.

```sh
sudo apt install ./dist/control-os_0.2.0_all.deb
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

## Control OS image (bootable ISO)

> **Work in progress, partly tested.** An earlier build of this script booted in QEMU (BIOS) to the Control OS home screen and opened the installer with Ctrl+Alt+I; UEFI reached the GRUB menu and the Chromium kiosk window. The latest changes (8 GB disk requirement, zstd initramfs) and a full install to disk have not been tested. The project plans to build release images with a different tool, so treat this as a reference.

`packaging/iso/` builds a bootable, installable Control OS image for 64-bit PCs (amd64): a Debian 13 (trixie) live system that starts straight into Control OS full screen, with an installer to put it on the disk. It boots on BIOS and UEFI machines, from a USB stick or in a virtual machine.

### What is in the image

- **Control OS** from the `.deb` you pass to the build, in an X11 session with openbox (so streaming windows get keyboard focus), started by LightDM.
- **Chromium** as the built-in browser. Google Chrome is not included, because Google does not allow it to be redistributed. Netflix needs Chrome (Widevine DRM): connect to the internet and run `sudo control-os-install-chrome`, which adds Google's official apt repository and installs `google-chrome-stable`. Control OS uses Chrome for streaming once it is installed.
- PipeWire audio (with PulseAudio and ALSA compatibility), Mesa GPU drivers, NetworkManager, and firmware for common Wi-Fi cards and Intel/AMD graphics.
- The **Calamares** installer, branded Control OS.
- Host name `control-os`; `/etc/os-release` reads "Control OS 0.2 (Debian based)".

### Build it

On Debian, Ubuntu or Linux Mint (about 8 GB of free space and a fast internet connection; it downloads about 650 MB of Debian packages):

```sh
sudo apt install mmdebstrap squashfs-tools dpkg-dev apt-utils
packaging/build-deb.sh                                    # dist/control-os_0.2.0_all.deb
packaging/iso/build-iso.sh dist/control-os_0.2.0_all.deb dist
```

This writes `dist/control-os-0.2.0-amd64.iso` and `dist/control-os-0.2.0-amd64.iso.sha256`. The version comes from the `.deb`, so the image can be rebuilt with any `control-os` package. The build asks for `sudo`. On a non-amd64 machine (such as an ARM computer) it also needs `qemu-user-static` with the x86_64 binfmt handler; everything then runs under emulation and takes much longer. Set `SUITE=bookworm` to build on Debian 12 instead. The package list is in `packaging/iso/packages.list`.

### Write it to a USB stick

- **balenaEtcher** or **Ventoy**: choose the `.iso` file.
- **Linux terminal** (this erases the stick; check the device name with `lsblk` first):

  ```sh
  sudo dd if=control-os-0.2.0-amd64.iso of=/dev/sdX bs=4M status=progress conv=fsync
  ```

Turn off **Secure Boot** in the PC's firmware settings; the image's boot loader is not signed. To try it in a virtual machine, attach the `.iso` as a CD in VirtualBox (choose "Debian (64-bit)", 4 GB of memory, enable EFI if you want UEFI) or run `qemu-system-x86_64 -enable-kvm -m 4096 -cdrom control-os-0.2.0-amd64.iso`.

### Boot menu

- **Control OS 0.2 (Live)**: starts Control OS from the stick. Nothing is written to the disk and changes are lost at shutdown.
- **Install Control OS**: starts the installer instead of Control OS.
- **Live, safe graphics** (`nomodeset`) for screens that stay black, and **Live, copy to RAM** to remove the stick after booting.

### Live session and accounts

The live system signs in automatically as the user **control**, which has **no password** and may use `sudo` without one. In the live session:

- **Ctrl+Alt+I** opens the installer.
- **Ctrl+Alt+T** opens a terminal.
- Exiting Control OS (Control Center › Power › Exit Control OS) returns to the login screen. Sign in as **control** with an empty password to start it again.

### Networking

Wired (ethernet) networks connect automatically with DHCP. For Wi-Fi, press **Ctrl+Alt+T** and run `nmtui`, then choose **Activate a connection** and your network (or `nmcli device wifi connect "Network name" password "password"`). You can also switch to a text console with **Ctrl+Alt+F2**, sign in as `control`, and run `nmtui` there; **Ctrl+Alt+F7** goes back to Control OS. The Wi-Fi settings in the Control OS interface are still simulated.

### Install to the disk

Choose **Install Control OS** in the boot menu, or press **Ctrl+Alt+I** in the live session. The installer asks for your language, time zone, keyboard, disk, and the account to create: your name, a user name, a **password you choose**, and the computer name (`control-os` by default). It can sign you in automatically. The installed system starts LightDM with the **Control OS** session selected; sign in to start Control OS. The installer erases the disk you choose, or installs alongside another system if there is free space.

The installed system gets updates from Debian with `sudo apt update && sudo apt upgrade`. To update Control OS itself, install a newer `control-os` package with `sudo apt install ./control-os_<version>_all.deb`.

### Image limits

- Secure Boot is not supported; turn it off to boot the image.
- NVIDIA graphics use the open-source nouveau driver. NVIDIA's own driver and its newest GPU firmware are not included.
- Wi-Fi is set up with `nmtui` on a terminal, not from the Control OS interface.
- The image keeps English only and leaves out documentation and manual pages to stay small.

## App registry

The launcher, search, and recent-app row read the registry at [ui/core/app-registry.js](ui/core/app-registry.js). `listApps()` returns the built-in apps followed by the active profile's installed store apps, and `getApp(id)` finds one. Each record has a stable `id`, display `name`, `icon`, grouping `category`, route `entry`, and `version`. Its `description`, `tone`, and `meta` fields supply launcher presentation. Built-in records are marked `system` and cannot be uninstalled. Add a record to `builtIns` to list another built-in app. Implement a matching entry handler for a new destination.

## Settings and profiles

The centralized settings store saves volume, mute, theme, display mode, accessibility, simulated wireless and input preferences, and the sleep timer deadline in browser storage. The Main Profile saves recent apps and media, Favorites, resume positions, installed store apps, and the last navigation section. Guest activity is temporary and isolated from the Main Profile. The chosen profile stays selected on reload.

## Preview limits

Wi-Fi, Bluetooth, and source changes are simulated. The network indicator also reports the browser’s own online status. App Store downloads are simulated, and every catalog app except YouTube and Netflix is bundled with the preview. YouTube and Netflix open the real services and need an internet connection. Weather needs an internet connection for new forecasts. Sleep, Restart, and Power off affect the preview session. Volume and mute affect playback inside Control OS.

Bundled media is original. Control OS reads files only after you choose them. Imported files are available to the profile that chose them until the preview reloads or restarts. Guest imports also clear when leaving Guest Mode. Media format support depends on the browser. Full screen uses the browser’s full-screen mode where available and expands the player inside the preview otherwise.

## Repository structure

- `ui/` holds the TV interface, built-in apps, shared components, services, styles, and media. `ui/store/` holds the App Store, its catalog, and the store apps.
- `scripts/` holds the Linux session, launcher, and launch bridge. `configs/apps.json` lists the apps the launcher may start.
- `packaging/` holds the Debian package: `build-deb.sh`, the package metadata, desktop entries, icon, and manual pages. `VERSION` holds the version, which the build checks against the interface.
- `packaging/iso/` holds the bootable image: `build-iso.sh`, the package list, the boot menu, the image customisation script, the files added to the image (`overlay/`), and the installer branding.
- `services/`, `system/`, `assets/`, and `docs/` hold the wider project structure.
