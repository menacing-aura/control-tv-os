# Control Room TV OS

Control Room TV OS is a fast, modern TV operating system designed for media, gaming, smart controls, and a clean remote-first experience. The v0.8.5 Development Preview runs in a browser and includes the launcher, Media Center, App Store (60 apps), Weather and Most used on Home, a remote cursor with an on-screen keyboard for web pages, settings, Main/Guest/Kids profiles with Kids screen time, Quick settings, a notification center, accessibility features (spoken focus, color filters, bold focus ring), and full TV-remote support.

**Guides:** [Remote and keyboard guide](docs/REMOTE.md) (every button) · [Integration guide for TV makers](docs/OEM-INTEGRATION.md) (remotes, keymaps, Home button, kiosk, branding, packaging, bridge API).

> This repository has no license yet, so no rights to copy, modify, or distribute it are granted until the owner adds one.

## Run the preview

From the repository root, start the static server:

```sh
python3 -m http.server 8000 --directory ui
```

Open forwarded port **8000** from the **Ports** panel in GitHub Codespaces. Locally, open `http://localhost:8000/`. There is no package installation or build step.

## Themes and the Control Room TV OS logo

Control Room TV OS 0.5 opens in the **Control** theme: a robotic HUD look in dark gunmetal with electric cyan and Conake blue. Panels and tiles have angular chamfered corners, the background is a faint circuit grid with data pulses running along it, the focused control gets HUD corner brackets that lock on with a quick servo-like snap and a scan line, and section headings are numbered like a system readout. On the start screen a robot core sits in the featured banner: its visor eye follows whatever you focus, and its readout names the target. Startup is a robotic system boot: the core powers on, the visor opens, system checks report in (`SERVO ARRAY … OK`), and the Control Room TV OS logo is revealed. Any key skips it.

Choose the look in **Settings › Display › Theme**: **Control** (default), **Classic** (the 0.4 midnight look with the photo background and glass), or **Classic Dusk**. Saved settings from earlier versions switch to Control once on the first start of 0.5; after that your choice is kept.

Everything follows **Settings › Animations**: **Full** runs the boot, pulses, eye glide, and lock-on; **Reduced** keeps short fades only (the eye and brackets jump instead of gliding, the background holds still); **Off** is completely still and lights the focused tile's edge instead of the moving brackets. The Reduced motion toggle and the system's reduced-motion setting limit Full to Reduced. High contrast keeps solid surfaces and a thicker focus edge. The theme uses CSS, inline SVG, and one canvas only, with no images, web fonts, or network requests.

The **Control Room TV OS** logo by Conake Studio is a robot TV head (a C-shaped screen with antenna ears, a visor, and a cyan eye) beside the CONTROL TV wordmark and the byline “by Conake Studio”, with “Co” in Conake blue (`#1d63f0`). It appears on the boot screen, in the top bar (the eye follows focus), in **Settings › About**, on the standby screen, and as the favicon. The files are in [docs/brand/](docs/brand/) (`control-tv-logo.svg`, `control-tv-wordmark.svg`, `control-tv-mark.svg`) and in `ui/assets/`. The product is still called Control Room TV OS; Control Room TV OS is the logo and brand mark.

## Keyboard and remote controls

Every remote button has a keyboard key. The full list, including media, volume, color, and number keys, is in [docs/REMOTE.md](docs/REMOTE.md) and on the TV in **Settings › Controllers & Remotes › Remote guide**.

| Remote button | Keyboard | Action |
| --- | --- | --- |
| Arrows | Arrow keys | Move focus between controls. Left and Right adjust a focused player slider or move a text cursor. |
| OK | Enter | Activate the focused control. |
| Back | Escape or Backspace | Close an overlay or go to the previous screen. In Search and Browser, Backspace edits text and goes back when the field is empty. |
| **Home** | **H**, F1, or Home | Go to the start screen from anywhere, closing panels and apps. In the TV session it also closes streaming and Browser windows. |
| Menu | Q or F2 | Q always opens Quick settings. The Menu button (F2) on an app or title tile opens its options (Open, Pin to Home, Move left/right, Move to folder); elsewhere it opens Quick settings. Use F2 while editing text. |
| Notifications | N | Open the notification center (not inside store apps or the player). |
| Brightness + / − | } / { | Brighten or dim the Control Room TV OS picture. |
| Search / Info | F3 or / / I or F4 | Open Search / show details for the focused title or app. |
| Channel + / − | Page Up / Page Down | Jump three rows. |
| Play/Pause, Fast forward, Rewind, Stop | P, ], [ | Control the player and apps that play something. |
| Volume + / − / Mute | + / − / M | Adjust media volume outside text fields. |
| Red, Green, Yellow, Blue | F6, F7, F8, F9 | Open Media, App Store, Browser, Settings (TV makers can change these). |
| 0–9 | 0–9 | Start a search with that number, or type a parental controls PIN. |

All keys go through one table, [ui/core/keymap.js](ui/core/keymap.js). TV makers remap buttons with `/etc/control-os/keymap.json` without changing code; see [docs/OEM-INTEGRATION.md](docs/OEM-INTEGRATION.md#3-the-keymap-and-configskeymapjson). The first start shows a short tip about the Home key.

Search has two columns: the on-screen keyboard on the left and results grouped by type (Apps, Media, App Store, Settings, Inputs) on the right; Left and Right cross between them. Browser also offers an on-screen keyboard. Add media through **Add local media** in Media Center or **Choose files** in Files. The browser provides the file picker. Open any title to use the on-screen playback, seek, volume, and full-screen controls.

## Home, Favorites, and family features

- **Favorites.** Press **Menu** on any app or title tile and choose **Pin to Home**; pinned tiles appear in the Favorites row at the top of Home, per profile. The same menu unpins a tile or moves it left or right. Store details and media details have a **Pin to Home** button too.
- **Continue.** One row on Home mixes the titles you were watching with the apps you opened last. **Settings › Privacy › Clear recently used** empties it (recent apps, titles in progress, and resume positions); Favorites stay.
- **Sleep timer.** 15, 30, 60, or 90 minutes, with a notification one minute before standby. Standby is in Control Room TV OS only; the bridge does not put the device to sleep.
- **Parental controls.** **Settings › Parental controls** sets a 4-digit PIN that locks the App Store, Terminal, and any apps you choose. Type the PIN with the remote's number buttons or the on-screen pad. Once entered, locked apps stay open until you press Home or the TV goes to standby. It is a convenience lock to keep casual hands out, not security: the salted SHA-256 hash is stored in this browser, so anyone who can clear site data can remove it. Hashing is plain JavaScript, so it works over plain http on the local network.
- **Kids profile (0.7.0).** **Profiles › Kids** shows only the apps a parent ticks in **Profiles › Choose Kids apps** (Media, Music, Photos, and Game Hub at first), with bigger tiles and only basic settings (Display & Sound, Accessibility, Screensaver, Bedtime mode, About). The App Store, Terminal, Browser, and Files never show there. Choosing apps and leaving Kids need the parental PIN; if no PIN is set yet, Control Room TV OS asks you to choose one first. Kids keeps its own history and game saves.
- **Bedtime mode (0.7.0).** **Settings › Bedtime mode** sets a window (22:00–07:00 by default, in 30-minute steps, device local time). During it the screen dims and warms; **Auto sleep timer** also starts a 60-minute sleep timer when the window begins.
- **Screensaver.** **Settings › Screensaver** (Off, 2, 5, or 10 minutes; 5 by default). After that long without a button press, outside the player, the robot core drifts slowly across a dark screen with the clock. Any button wakes it without doing anything else. With **Animations** Reduced or Off it stays still.

## Built-in apps

| App | What you can do |
| --- | --- |
| Media | Browse Movies, TV, Music, Photos, Recent, and Favorites. Play original bundled samples or choose local files. |
| Browser | Enter an HTTP or HTTPS address, or pick a quick-launch tile (Google, YouTube, Wikipedia, and more). On a Control Room TV OS device the page opens full screen in a real browser window; in the preview it opens in a new tab. See [Browser](#browser). |
| Music | Open the music library directly. |
| Photos | Open the photo library directly. |
| Files | Choose local video, audio, and image files for Media. |
| Game Hub | Practice remote navigation or open the simulated input selector. |
| App Store | Browse, install, open, and uninstall apps from the Control Room TV OS catalog. |
| Settings | Manage display, audio, accessibility, and preview device preferences. |

## New in 0.8.5

- **File Manager.** Browse your videos, music, pictures, Downloads, USB drives, and network storage; rename, copy, move, make folders, and delete (to the Trash). Videos, music, and pictures open right on the TV, with captions when a subtitle file of the same name sits next to the video. Eject a USB drive when you are done.
- **Network shares.** Find Windows, Mac, and NAS shares on your network (SMB and NFS), list a server's shares, and connect, as a guest or with a user name and password. Connected shares show up in the File Manager, Search, and Photos, and saved shares reconnect when the TV starts. A password you choose to remember stays on the TV: never in backups or Cloud Sync.
- **Game Mode.** One switch for the lowest latency: the screen stays awake, the fastest refresh rate your TV offers is chosen, compositor effects that add delay are paused, and the interface drops its heavier effects, all put back when you turn it off. Game controllers now move around the TV like the remote (A selects, B goes back, Guide goes Home), with A/B swap, stick sensitivity, and a live button test. Press G for an FPS and latency overlay.
- **Accessibility Center.** Everything in one place: text size up to 150%, caption size, color, background, font, and edge with a live preview, high contrast, bold focus, reduced motion, color filters, and the screen reader, now with its own voice on TVs whose browser has none.
- **Developer Mode.** Off until you turn it on: a debug overlay, live performance stats (CPU, memory, temperature), session logs, and sideloading your own web apps from a folder or .zip. Dev apps open full screen and run sandboxed, so they cannot change TV settings.

## New in 0.8.4

- **Guest Mode, upgraded.** Guest sessions can run until you leave or for 1, 2, or 4 hours. Apps and web pages a guest signs in to open in separate guest profiles, and when the session ends (switching profile, the timer, standby, or a restart) everything the guest did is deleted, sign-ins included.
- **Cloud Sync.** Opt-in and free: keep profiles, People, settings, favorites, installed apps, and watch progress the same on every Control Room TV OS device you point at the same place, either a folder (a network share, a USB drive, or a folder Syncthing or Nextcloud keeps in step) or your own WebDAV server. Newest change wins, every 15 minutes or on demand. No account with us and no paid service.
- **Backup & Restore.** Back up your whole setup (profiles, People, Home, apps and their data, watch progress, parental controls, and TV settings) on the TV or to a USB drive, and restore it here or on another TV. In the browser preview, download and restore a backup file.
- **System Update Center.** Check for updates, read what's new, download (verified against its checksum), install, and roll back to the version you had before. Optionally check daily. Also shows how many system packages have updates.
- **Storage Manager.** See disk space and what uses it (videos, music, pictures, documents, backups, app data) and clean app caches (sign-ins stay), thumbnails, the trash, the Downloads folder, and old update packages, each with a confirmation.

## New in 0.8.3

- **Sleep timer.** 15, 30, or 60 minutes or 2 hours, plus Add 15 min while it runs. On a Control Room TV OS device, standby now really turns the picture off (and the TV too, with HDMI-CEC), and it comes back with Home.
- **Screensaver styles.** Besides the robot core, photos, and clock: original anime-style art (three hand-drawn-in-code scenes), ambient scenes, a weather screen, and a slideshow of your own photos from Pictures and USB drives.
- **Ambient Mode.** Settings › Ambient Mode starts a calm full-screen scene (aurora, ocean, embers, anime art, or your photos) with the clock, the clock and weather, or nothing, at full, dim, or very dim brightness, and can replace the screensaver when the TV is idle.
- **Parental controls: ratings and viewing hours.** Every App Store app has a rating; choose Up to Everyone or Up to Teen and anything above asks for the PIN. Kids viewing hours keep apps and videos closed outside the hours you choose, next to the daily screen-time limit.
- **People.** Settings › People gives everyone in the house their own Main profile: apps, Home, favorites, settings, watch history, and For You picks based on what they open and watch. Switching restarts the interface with that person's things; Kids, Guest, and Parental controls are shared.

## New in 0.8.2

- **HDMI device detection.** Settings › HDMI devices lists the displays on the TV's HDMI and DisplayPort outputs with their names, makers, and best picture modes, HDMI audio outputs, and HDMI-CEC devices such as game consoles and soundbars. A notification tells you when a display is plugged in or out.
- **HDMI-CEC.** Turn the TV on and off, switch it to Control Room TV OS or to another HDMI device, and turn everything off. Optional: the TV follows standby (off when Control Room TV OS sleeps, on when it wakes) and the volume keys also reach the TV or AV receiver. Needs a CEC-capable HDMI port or a USB-CEC adapter; the page says so when there is none.
- **Picture-in-Picture.** Press W (or F5) while a video plays to shrink it to a corner and keep browsing. Press W again for its controls: full screen, pause, move to another corner, bigger or smaller, and close. Videos opened from Search or a USB drive can go picture-in-picture too.
- **Split screen.** Play two videos from your library side by side, choose which side has the sound, and swap them.
- **Quick App Switcher.** Hold Home, or press R or F10 (or Recent on the phone remote), for your recent apps, what you were watching, and the picture-in-picture video. Clear the list in one press.

## New in 0.8.1

- **Phone keyboard.** The phone remote now has a keyboard: type on your phone and the words appear in the focused field on the TV (with no field focused, it starts a search). Delete and Enter work too, and while a full-screen app or web page is in front, typing and remote keys go straight to it.
- **Casting.** Settings › Casting turns the TV into a cast target for videos, music, and photos from phone apps that cast with UPnP/DLNA, and into an AirPlay receiver for iPhone, iPad, and Mac. Name the TV and choose whether casting starts with Control Room TV OS. Google Cast and Miracast receivers are not offered because no free software exists for them.
- **Screen Mirroring.** Mirror an iPhone, iPad, or Mac screen on the TV from Settings › Screen Mirroring, at 720p, 1080p, or 4K and 24, 30, or 60 frames per second.
- **Wi-Fi manager.** Saved networks with Forget, connection details (address, router, signal, speed), a step-by-step troubleshooter that checks the radio, connection, router, name lookups, internet, and signal, and a one-press Fix that restarts Wi-Fi and reconnects.
- **Bluetooth manager.** Find, pair, connect, and forget game controllers, headphones, speakers, keyboards, and remotes, with battery levels where the device reports them. Control Center › Bluetooth opens it on a Control Room TV OS device.

## New in 0.8.0

- **App Store, upgraded.** New Categories, Updates, and Android tabs. Every app shows an age rating (Everyone or Teen) that Parental controls can use, details list size, version, rating, and use, and the store remembers which version of each app you opened so the Updates tab lists apps that changed with a Control Room TV OS update. Install, uninstall, and open work as before.
- **Android apps.** Settings › Android apps installs .apk files from Downloads or a USB drive and opens, lists, and removes Android apps through Waydroid when the TV has it and its kernel supports binder. Without that, the page says plainly that Android apps are not supported on this hardware.
- **Universal Search.** Search now finds files on the TV (Videos, Music, Pictures, Downloads, USB drives, network shares) and offers a Search the web row, next to apps, titles, App Store apps, settings, and inputs. Videos, music, and pictures open right on the TV.
- **Voice Assistant.** Say or type "open YouTube", "volume 30", "play my movie", "sleep in 30 minutes", or "search nature". Speech is recognized on the TV itself with a USB or remote microphone; typed commands and the phone remote's command box work everywhere.
- **Phone remote.** Turn it on in Settings › Phone remote, open the address on your phone (or scan the QR code), and type the pairing code. Your phone becomes a touch remote with a D-pad, OK, Back, Home, volume, and playback buttons, plus a command box.

## New in 0.7.5

- **No more browser pop-ups when joining Wi-Fi.** Control Room TV OS ships a Chromium managed policy (`/etc/chromium/policies/managed/control-os.json`, from `configs/chromium-policy.json`) that turns off the password manager ("Save password?"), password leak checks, address and card autofill, Translate, browser sign-in and sync, the default-browser check, promotional tabs and surveys, the Privacy Sandbox prompt, and usage reports. The kiosk windows also start with `--no-first-run`, `--hide-crash-restore-bubble`, `--disable-search-engine-choice-screen`, and `--disable-features=Translate,TranslateUI`, and each profile is marked as cleanly closed before it starts, so a power cut never brings up "Restore pages?". The Wi-Fi key field in Settings › Network is a plain text field drawn as dots with autocomplete off, so the browser never treats it as a sign-in form. Notifications, autoplay, and Widevine are unchanged. The policy is system-wide: on a desktop PC it also applies to your everyday Chromium.

## New in 0.7.4

- **Nine new apps (60 in the App Store).** Launchers for Vimeo, Sling TV, Philo, Xumo Play (free live TV), NBC News NOW (free live news), TuneIn, TED, Khan Academy, and CuriosityStream, each with an original tile. Sling TV, Philo, and CuriosityStream need Widevine DRM. A new **Learning** row on Discover holds TED, Khan Academy, and CuriosityStream, and a **New in 0.7.4** shelf with **New** badges sits at the top.
- **Twenty TV features**, each with a setting saved per profile (Main and Kids; Guest resets with the session):

| # | Feature | What it does | Where |
| --- | --- | --- | --- |
| 1 | Weather on Home | A **Today** row with the temperature, conditions, and today's high/low from open-meteo.com (no key) for New York, London, Tokyo, Sydney, Toronto, or Cape Town, in °F or °C. Cached 30 minutes; OK refreshes it. | Settings › Home screen |
| 2 | Most used row | Your six most-opened apps on Home (pinned Favorites left out). | Settings › Home screen |
| 3 | 24-hour clock | 24-hour time in the top bar and the screensaver. | Settings › Home screen |
| 4 | Open at start | An installed app opens automatically after Control Room TV OS starts. | Settings › Home screen › Open at start |
| 5 | Offline badge & alerts | An **Offline** badge in the top bar and a notification when the connection drops or comes back. | Settings › Home screen |
| 6 | Number keys open Favorites | 1–9 on Home open the first nine Favorites (0 still starts a search). | Settings › Remote |
| 7 | Button sounds | A soft tick when focus moves and a click on OK, at the Control Room TV OS volume. | Settings › Remote |
| 8 | Keyboard layouts | QWERTY, AZERTY, QWERTZ, or ABC on Control Room TV OS keyboards (Search, App Store, Browser, Notes, Terminal). | Settings › Remote |
| 9 | Spoken focus | Reads the focused item aloud with its on/off state (the browser's speech engine). | Settings › Accessibility |
| 10 | Color filters | Grayscale, or red-, green-, or blue-weak color correction for the whole picture. | Settings › Accessibility |
| 11 | Bold focus ring | A thick, high-contrast outline around the focused control. | Settings › Accessibility |
| 12 | Night light | Warms the picture (Low, Medium, High) at any hour; Bedtime still warms on its schedule. | Settings › Display & Sound |
| 13 | Volume limit | Caps volume at 80, 60, or 40% on this profile; parents set the Kids cap. | Settings › Display & Sound; Parental controls |
| 14 | Per-app volume | Each app remembers the volume you last used in it and restores it when it opens. | Settings › Display & Sound |
| 15 | Screensaver styles | Robot core, a slideshow of the bundled landscapes, or a large clock. | Settings › Screensaver |
| 16 | Idle dim | Dims the picture after 1, 3, or 5 minutes with no button press (not while a title plays). | Settings › Power saving |
| 17 | Auto standby | Goes to standby after 1, 2, or 4 idle hours, with a one-minute warning. | Settings › Power saving |
| 18 | Kids screen time | A daily limit (30–120 min) for the Kids profile with a minutes-left card on Home; at zero a **Time's up** screen appears and a parent adds 30 minutes with the PIN. | Settings › Parental controls |
| 19 | App info | App Store details show whether the app needs Widevine DRM and whether this device has it, how many times it was opened, and when last. | App Store › app details |
| 20 | New shelf | The App Store's Discover page opens with this update's apps, badged **New**. | App Store › Discover |

## New in 0.7.3

- **Nine new apps (51 in the App Store).** Launchers for RetroCrush (free classic anime), Dailymotion, Pandora, iHeartRadio, PBS KIDS, YouTube Kids, Kanopy, Fubo, and Haystack News, each with an original tile. Kanopy and Fubo need Widevine DRM. The App Store's Discover page now shows streaming launchers in rows by kind: **Streaming & Web**, **Anime**, **Music & Radio**, **Kids & Family**, and **Live TV, Sports & News**.
- **On-screen keyboard for web pages.** Press **OK** with the remote cursor on a text field and a TV keyboard opens at the bottom of the screen: arrows pick a key, **OK** types it, **?123** switches to numbers and symbols, **Shift** capitalizes (twice locks capitals), **Enter**/**Go** sends a search or form, and **Back** or **Close** puts it away and hands the arrows back to the cursor. Typing on a real keyboard hides it. It follows Animations and can be turned off in **Settings › Remote › On-screen keyboard**. In the Browser app, OK in the empty address field opens its keyboard too.

## New in 0.7.2

- **Hulu app.** A launcher for [hulu.com](https://www.hulu.com/) in the Streaming & Web row, right after Disney+. Sign in with your own Hulu account; Hulu shows also play in the Disney+ app with the same MyDisney login. Needs Widevine DRM, like Disney+. Search finds it as “hulu”. 42 apps in the App Store.

## New in 0.7.1

- **Conake app.** A launcher for [conake.com](https://conake.com/), the home of Conake Studio. It is the App Store's featured app, first in the Streaming row, and arrives installed and pinned to Home once on the Main profile (uninstall or unpin it like any app). 41 apps in the App Store.
- **Remote cursor on web pages.** Every launcher (Conake, YouTube, Netflix, ...) and every Browser page opened on a Control Room TV OS device shows a TV-style cursor: the arrows move it and it speeds up while held, **OK** clicks under it, and **holding OK** (0.6 s) switches to **Scroll mode**: the cursor becomes a scroll icon with a **SCROLL** badge and the arrows scroll the page (or the scrolling box under the cursor), faster while held. **OK** or **Back** leaves Scroll mode; **Back** otherwise goes back a page. On sites that use the arrow keys themselves, such as video players, **Menu** or **C** turns the cursor off and on, with a toast. See [docs/REMOTE.md](docs/REMOTE.md#remote-cursor-on-web-pages).
- **Settings › Remote.** Cursor on web pages (on by default), cursor speed (Slow, Normal, Fast), and the hold-to-scroll time (0.4–1 s). The cursor follows **Animations**: Reduced drops the ripple and pulse, Off scrolls a step at a time. **Try the cursor** opens a test page.
- **How it works.** The cursor is an unpacked Manifest V3 Chromium extension in `extensions/remote-cursor/`. `control-launch.sh` and `control-browse.sh` copy it beside the browser profiles (so snap and flatpak Chromium can read it), write its `config.js` from Settings › Remote (saved by the launch bridge with `POST /cursor` in `~/.local/share/control-os/cursor.json`), and add `--load-extension`. `CONTROL_CURSOR=0` leaves it out.

## New in 0.7.0

- **Mini player.** Leave a playing title, Night Radio, the visualizer, or a streaming launcher for Home and a **Now playing** card sits in the bottom-right corner with **Resume** and a dismiss button. Control Room TV OS cannot see or control streaming sites in their own windows, so the card says so and Resume just reopens the app.
- **Notification center.** The bell in the top bar (or **N** on Home) lists the last 30 notifications with their times; **Clear all** empties it. The badge counts what arrived since you last looked.
- **Accent colors.** **Settings › Display & Sound › Accent color**: Cyan (default), Conake Blue, Lime, Amber, Magenta, Red. It sets `--accent` for the whole interface.
- **Robot HUD.** Volume and brightness keys show a chamfered, segmented readout that fades. Volume is the Control Room TV OS level (players follow it); the launch bridge has no system mixer call. Brightness dims the Control Room TV OS picture only, not the TV backlight.
- **Home backgrounds.** Robot Grid (default), Circuit, Starfield, Plain dark, or **Rotate daily**. They hold still with Animations Off.
- **Quick settings.** **Q** (or Menu away from a tile) opens a side panel: Animations, Sleep timer, Accent, Easter eggs, Network info, Bedtime mode, and the Control Center shortcuts. Select cycles each setting.
- **App folders and sorting.** The Apps tab sorts A–Z, Recently used, or Most used, and holds up to 6 folders. **Menu › Move to folder** on any app files it.
- **What's New.** Shown once after an update; reopen it from **Settings › About**.

Accent, background, sorting, folders, usage counts, brightness, and Bedtime are saved per profile (Main and Kids; Guest resets with the session).

## Look and animations

Control Room TV OS starts with a short boot animation (press any key to skip it), then shows a living background behind every screen: a slow parallax pan across the bundled landscapes, a soft aurora glow, and drifting light particles. A glowing focus ring glides to the control you move to, focused tiles lift with a light sweep, pages slide in with their rows arriving one after another, and panels, Control Center, and notifications animate in on glass surfaces.

Choose how much moves in **Settings › Accessibility** (or **Display & Sound**) › **Animations**:

| Setting | What moves |
| --- | --- |
| Full | Everything above. |
| Reduced | Short fades only. No boot sequence, no moving background, and the focus ring jumps instead of gliding. |
| Off | Nothing. The focus outline replaces the ring. |

The **Reduced motion** switch in Accessibility, and your system's reduced-motion setting, limit Full to Reduced. The background pauses while a panel is open, media or a store app is playing, or the window is hidden. If a device cannot keep the background smooth during its first seconds, the background holds still and every other animation stays on; add `?fx=full` to the address to turn that check off. All animation uses transforms and opacity, and the particle canvas draws at half resolution at about 30 frames a second with at most 48 particles.

## Browser

Type an address with the keyboard or the on-screen keyboard, or choose a quick-launch tile. Only `http` and `https` addresses open; `example.com` becomes `https://example.com/`.

- **On a Control Room TV OS device** (started with `control-os` or `scripts/control-os-session.sh`), the interface asks the [launch bridge](#linux-launcher) to open the page with `POST /browse`. The page opens full screen in Chromium or Google Chrome, in a window without a toolbar, with its own browser profile in `~/.local/share/control-os/profiles/browser`, so sign-ins there stay separate from your everyday browser and from the streaming apps. Press Alt+F4 to come back to Control Room TV OS. Set `CONTROL_BROWSE_MODE=window` for a full-screen window with tabs and an address bar instead (F11 leaves full screen).
- **In the browser preview**, the page opens in a new tab.

## App Store

Open **App Store** from Apps, Home, Search, or **Settings › Apps**. The storefront has three sections:

- **Discover** shows a featured app and rows for Streaming, Entertainment, Gaming, Utilities, and Lifestyle.
- **My Apps** lists apps installed from the App Store and the apps included with Control Room TV OS.
- **Search** filters the catalog as you type, with the on-screen keyboard available.

Select any app to see its details, version, size, and category. **Install** shows a short simulated download. Press **Cancel** to stop it. When it finishes, a notification appears and the app joins the launcher, Search, and the recent-app row. **Uninstall** asks for confirmation, then removes the app and its saved data from the active profile. Apps included with Control Room TV OS cannot be uninstalled.

Installed apps belong to a profile. Main Profile installs and app data are saved in this browser and stay after a reload. Guest installs and app data are temporary, isolated from the Main Profile, and clear when Guest Mode ends or the preview restarts.

### Store apps

The App Store catalog has 60 apps, alongside the 8 included with Control Room TV OS.

| App | Category | What you can do |
| --- | --- | --- |
| Conake | Entertainment · Web | Opens Conake Studio’s site (`conake.com`) with the remote cursor. Featured; installed and pinned to Home once. |
| YouTube | Entertainment · Streaming | Opens YouTube’s TV interface (`youtube.com/tv`). See [Streaming apps](#streaming-apps). |
| Netflix | Entertainment · Streaming | Opens Netflix (`netflix.com/browse`). Needs DRM. |
| Twitch | Entertainment · Streaming | Opens Twitch (`twitch.tv`). Watching needs no account. |
| Spotify | Entertainment · Streaming | Opens the Spotify web player (`open.spotify.com`). Needs DRM. |
| Prime Video | Entertainment · Streaming | Opens Prime Video (`primevideo.com`). Needs DRM. |
| Disney+ | Entertainment · Streaming | Opens Disney+ (`disneyplus.com`). Needs DRM. |
| Hulu | Entertainment · Streaming | Opens Hulu (`hulu.com`) with your own Hulu account; Hulu shows also play in Disney+ with the same MyDisney login. Needs DRM. |
| Crunchyroll | Entertainment · Streaming | Opens Crunchyroll (`crunchyroll.com`) for anime. Needs DRM. |
| Xfinity Stream | Entertainment · Streaming | Opens Xfinity Stream (`xfinity.com/stream`) for live TV, On Demand, and cloud DVR with your own Xfinity ID. Needs DRM; Linux playback may be limited and some content plays only at home. |
| Plex | Entertainment · Streaming | Opens the Plex web app (`app.plex.tv`) for your own Plex Media Server. |
| Pluto TV | Entertainment · Streaming | Opens Pluto TV (`pluto.tv`) for free, ad-supported live channels and on demand. No account needed. |
| Tubi | Entertainment · Streaming | Opens Tubi (`tubitv.com`) for free, ad-supported movies and TV. Needs DRM. |
| Peacock | Entertainment · Streaming | Opens Peacock (`peacocktv.com`) with your own plan. Needs DRM. |
| HBO Max | Entertainment · Streaming | Opens HBO Max (`hbomax.com`) with your own plan. Search finds it as Max too. Needs DRM. |
| Paramount+ | Entertainment · Streaming | Opens Paramount+ (`paramountplus.com`) with your own plan. Needs DRM. |
| Apple TV | Entertainment · Streaming | Opens Apple TV on the web (`tv.apple.com`) with your own Apple Account. Needs DRM. |
| YouTube Music | Entertainment · Streaming | Opens YouTube Music (`music.youtube.com`) with your own Google account. Free with ads, or ad-free with Premium. |
| Kick | Entertainment · Streaming | Opens Kick (`kick.com`) for live channels. Watching needs no account. |
| SoundCloud | Entertainment · Streaming | Opens SoundCloud (`soundcloud.com`) for tracks and mixes. Listening is free; your own account is optional. |
| RetroCrush | Entertainment · Anime | Opens RetroCrush (`retrocrush.tv`) for classic anime, free with ads. |
| Dailymotion | Entertainment · Streaming | Opens Dailymotion (`dailymotion.com`) for free videos. |
| Pandora | Entertainment · Music & Radio | Opens Pandora (`pandora.com`) for music stations and podcasts with your own account (US). |
| iHeartRadio | Entertainment · Music & Radio | Opens iHeartRadio (`iheart.com`) for live radio and podcasts. |
| PBS KIDS | Entertainment · Kids & Family | Opens PBS KIDS Video (`pbskids.org/videos`), free. Add it to the Kids profile to let children open it. |
| YouTube Kids | Entertainment · Kids & Family | Opens YouTube Kids (`youtubekids.com`), set up by a parent. |
| Kanopy | Entertainment · Streaming | Opens Kanopy (`kanopy.com`), free with a participating library card. Needs DRM. |
| Fubo | Entertainment · Live TV & Sports | Opens Fubo (`fubo.tv`) for live sports and channels with your own plan. Needs DRM. |
| Haystack News | Entertainment · Live TV & News | Opens Haystack News (`haystack.tv`) for free local and world news. |
| Vimeo | Entertainment · Streaming | Opens Vimeo (`vimeo.com/watch-home`) for films and videos from independent creators. |
| Sling TV | Entertainment · Live TV | Opens Sling TV (`sling.com`) with your own Sling account (US). Needs DRM. |
| Philo | Entertainment · Live TV | Opens Philo (`philo.com`) with your own subscription (US). Needs DRM. |
| Xumo Play | Entertainment · Live TV | Opens Xumo Play's live guide (`play.xumo.com`), free with ads (US). |
| NBC News NOW | Entertainment · Live TV & News | Opens NBC News (`nbcnews.com/watch`) with the free NBC News NOW stream. |
| TuneIn | Entertainment · Music & Radio | Opens TuneIn (`tunein.com`) for live radio, news, sports, and podcasts. |
| TED | Entertainment · Learning | Opens TED (`ted.com`) for free talks. |
| Khan Academy | Entertainment · Learning | Opens Khan Academy (`khanacademy.org`) for free lessons and practice. |
| CuriosityStream | Entertainment · Learning | Opens CuriosityStream (`curiositystream.com`) for documentaries with your own subscription. Needs DRM. |
| Night Radio | Entertainment | Play the bundled late-night station with a live audio visualizer. Follows system volume and mute. |
| Ambient | Entertainment | Show a slow landscape slideshow with a clock. Previous and Next change the scene. Full screen hides the bars; Esc exits it. |
| Snake | Gaming | Press Enter to play, steer with the arrow keys, and press Enter or Esc to pause. Best score is saved per profile. |
| Tile Merge | Gaming | Slide tiles with the arrow keys to reach 2048. Press Enter to play or pause. |
| Trivia Night | Gaming | Ten multiple-choice questions per round from 50 original questions in eight topics. Answer with the arrows and Enter or with 1–4. Best round saved per profile. |
| Circuit Match | Gaming | A 4×4 memory game with robot and circuit symbols. Arrows move, Enter flips. Best game (fewest moves) saved per profile. |
| Blackjack 21 | Gaming | Blackjack against the dealer with pretend chips (no money). Hit, Stand, or Double with the arrows and Enter; dealer stands on 17, blackjack pays 3:2. Chips, high chips, and best winning streak saved per profile. |
| Block Drop | Gaming | A falling-block puzzle. Left and Right move, Up rotates, Down drops faster, Enter pauses. Levels speed up every ten rows. Best score saved per profile. |
| Mech Pong | Gaming | Paddle tennis against an easy, normal, or hard robot (Up and Down), or two players on one remote or keyboard (W/S or Channel +/− and Up/Down). First to 7. Record and best streak against the robot saved per profile. |
| Sudoku | Gaming | A new puzzle with one solution every game, at Easy, Medium, or Hard. Number keys fill cells, or press Enter and use the on-screen pad. Notes mode and Check. Game in progress and best time per level saved per profile. |
| Four in a Row | Gaming | Drop discs against an easy or hard computer opponent. Left and Right choose a column, Enter drops, or press 1–7. Wins, losses, and draws saved per profile. |
| Clock & Timers | Utilities | World clock, stopwatch with laps, and a countdown timer that notifies you when it ends. |
| World Clock | Utilities | Up to six of 24 cities, each with an analog dial, digital time, day, and UTC offset from the browser’s time zone data. Cities saved per profile. |
| Calculator | Utilities | Remote-friendly keypad. Number keys, `*`, `/`, and `=` also work; `+` and `−` keep adjusting volume. Try 9 + 10. |

**Easter egg.** Ask Control Room TV OS what 9 + 10 is: Calculator and Search both say 21 (nineteen, actually), and pressing 9, 1, 0 quickly on Home makes the robot core flash 21. It stays still with animations Reduced or Off. Turn it off in **Settings › System › Easter eggs**.
| Pixel Paint | Utilities · Creative | Paint on a 32×24 pixel canvas: arrows move, Enter paints. Pen, Trail, and Fill tools, Undo, and Clear. Number keys 1–9 and 0 and the Red, Green, Yellow, and Blue buttons pick colors. Up to six drawings saved per profile, with a gallery. |
| Notes | Utilities | Write short notes with a keyboard or the on-screen keyboard. |
| Unit Converter | Utilities | Convert length, weight, temperature, and volume. |
| Network Check | Utilities | Latency, jitter, and download speed against the free `speed.cloudflare.com` test service (no account), with what the connection can stream. Runs only when you select **Run check**. |
| Terminal | Utilities | On a Control Room TV OS device, opens the system’s terminal emulator full screen with your login shell (needs a keyboard; type `exit` or press Home to come back). In the browser preview, or with only a remote, runs **Control Shell**, a sandboxed shell with `help`, `ls`, `open <app>`, `about`, history, Tab completion, and an on-screen keyboard. See [Terminal](#terminal). |
| System Info | Utilities | Control Room TV OS version, display (resolution, refresh rate, HDR), device, and storage details, plus **Remote test**, which shows the key name, code, and action of every button you press. |
| Weather | Lifestyle | Current conditions and a five-day forecast from the free [Open-Meteo](https://open-meteo.com/) API, which needs no key. Shows the last loaded forecast when offline. |
| Breathe | Lifestyle | A guided breathing session of one, three, or five minutes. |

While a game is playing, the arrow keys control the game. Press Enter or Esc to pause, and the arrow keys move focus again.

### Terminal

**On a Control Room TV OS device** (started with `control-os` or the TV session), opening Terminal asks the launch bridge for `POST /terminal`. The bridge runs [scripts/control-terminal.sh](scripts/control-terminal.sh) with no arguments, which opens the first installed of `x-terminal-emulator`, `gnome-terminal`, `xfce4-terminal`, `konsole`, and `xterm` full screen with your own login shell. The request carries nothing the bridge would run: there is no endpoint that executes a command. Terminal needs a USB or Bluetooth keyboard; the app says so, and offers Control Shell to remote-only users. Type `exit`, or press **Home** on the remote in the TV session, to come back. Set `CONTROL_TERMINAL` to one of those five names to choose the terminal, or `CONTROL_NO_TERMINAL=1` (or the bridge's `--no-terminal`) to turn the system terminal off.

**Control Shell** runs everywhere else, and whenever you choose it. It is drawn by the interface and only knows its own commands, so it never touches your computer or the device:

| Command | What it does |
| --- | --- |
| `help` | Lists the commands. |
| `ls`, `ls -l`, `apps` | Lists the installed apps. |
| `open <app>` | Opens an app by name, for example `open weather`. |
| `about` (`neofetch`) | Control Room TV OS version, mode, apps, display, theme, and uptime. |
| `date`, `echo`, `whoami`, `pwd`, `uname [-a]`, `history` | What you’d expect. |
| `settings`, `home`, `exit` | Open Settings, go to the start screen, or leave Control Shell. |
| `clear` (Ctrl+L) | Clears the screen. |

Up and Down recall earlier commands, Tab completes commands and app names, Esc clears the line, and Back or Esc on an empty line leaves. With only a remote, use the on-screen keyboard and the **Run** and **Complete** buttons. Output animates with **Settings › Animations** (Full slides, Reduced fades, Off is still). Command history is saved to the profile.

### Streaming apps

YouTube, Netflix, Twitch, Spotify, Prime Video, Disney+, Hulu, Crunchyroll, Xfinity Stream, Plex, Pluto TV, Tubi, Peacock, HBO Max, Paramount+, Apple TV, YouTube Music, Kick, SoundCloud, RetroCrush, Dailymotion, Pandora, iHeartRadio, PBS KIDS, YouTube Kids, Kanopy, Fubo, Haystack News, Vimeo, Sling TV, Philo, Xumo Play, NBC News NOW, TuneIn, TED, Khan Academy, and CuriosityStream are real services that refuse to load inside another page, so Control Room TV OS does not embed them. Installing one adds a launcher. Opening it shows an **Opening YouTube…** screen and starts the real service:

- **On a Control Room TV OS device** (started with `scripts/control-os-session.sh`), the [launch bridge](#linux-launcher) opens the service full screen in its own Chromium or Chrome window.
- **In the browser preview**, the service opens in a new window. If the browser blocks the pop-up, a notification appears and the launch screen focuses an **Open** button that tries again. You can also allow pop-ups for the preview.

Press **Back** on the launch screen to return to Control Room TV OS, or **Open again** to bring the service back. In the TV session, **Home** on the remote closes the service window and returns to the start screen. The apps need an internet connection and, except for watching Twitch, Kick, Pluto TV, and Tubi and listening on YouTube Music and SoundCloud, your own account or subscription. Control Room TV OS never sees your sign-in. Tiles use original artwork; the service names are trademarks of their owners, and Control Room TV OS is not affiliated with any of them.

Notes:

- **Netflix, Spotify, Prime Video, Disney+, Hulu, Crunchyroll, Xfinity Stream, Tubi, Peacock, HBO Max, Paramount+, Apple TV, Kanopy, Fubo, Sling TV, Philo, and CuriosityStream need Widevine DRM.** Google Chrome includes it. Plain Chromium often does not; install your distribution’s Widevine package or use Google Chrome, or the service shows a playback error. The launcher prefers Google Chrome for these apps when it is installed (`"drm": true` in `configs/apps.json`).
- **Xfinity Stream** needs your own Xfinity ID and an Xfinity TV plan. Xfinity officially lists Chrome, Firefox, Edge, and Safari on Windows and macOS, so playback on Linux may be limited or refused for some titles, and some channels and recordings play only at home on your Xfinity network.
- **YouTube’s TV interface** redirects ordinary desktop browsers to the regular site. The Linux launcher sends a TV user agent for YouTube (set in `configs/apps.json`), so it stays in the remote-friendly interface. In the browser preview you may land on regular YouTube.

### Add a store app

1. Add a record to `storeApps` in [ui/store/catalog.js](ui/store/catalog.js) with a unique `store-` `id`, `name`, `icon`, `category` (one of `storeCategories`), `module`, `description`, `details`, `tone`, `meta`, `version`, `size`, and an `artwork` class such as `art-coast`.
2. Create `ui/store/apps/<module>.js` that exports `render({ app, data })`, which returns the app's markup, and `mount(context)`, which wires up its behavior. Give every control `data-focus`, group controls into rows with `data-focus-row`, and mark the first control with `data-initial-focus`. The `button` and `actionButton` helpers in [ui/components/markup.js](ui/components/markup.js) do this for you.
3. Register the module in [ui/store/apps/index.js](ui/store/apps/index.js).
4. Add any new icon to [ui/scripts/icons.js](ui/scripts/icons.js) and styles to [ui/styles/store-apps.css](ui/styles/store-apps.css).

The `context` passed to `mount` includes `root`, `store`, `notify`, `focus`, `on(target, type, listener)` for listeners that are removed when the app closes, `signal`, and `load()` and `save(value)` for the app's per-profile data. `mount` can return `unmount()` for cleanup, `pause()` for standby, and `back()`, which returns `true` when the app handles Esc itself, such as leaving full screen. It can also return `remote(action)` for remote media keys (`playPause`, `fastForward`, `next`, … from [ui/core/keymap.js](ui/core/keymap.js)), or mark a button with `data-remote="playPause next"` to have those keys press it. Apps that use number or arrow keys listen on `window` in the capture phase and call `preventDefault()`, as Calculator and Four in a Row do. Home always leaves the app.

## Linux launcher

These scripts run Control Room TV OS on a Linux device with Chromium or Google Chrome. They need `bash` and `python3` (standard library only).

| File | Purpose |
| --- | --- |
| [scripts/control-os-session.sh](scripts/control-os-session.sh) | Starts a local web server for `ui/` on `127.0.0.1:8000`, the launch bridge on `127.0.0.1:8787`, and the interface full screen in kiosk mode. Closing the window stops everything it started. Options: `--windowed`, `--session` (restart the browser after a crash), `--no-browser`. The installed `control-os` command runs this script. |
| [scripts/control-os-xsession.sh](scripts/control-os-xsession.sh) | The login-screen session: keeps the screen awake, starts a small window manager if one is installed (`openbox`, for example), and runs the session script with `--session`. |
| [scripts/control-launch.sh](scripts/control-launch.sh) | `control-launch.sh <app-id>` starts one streaming app full screen. Only ids in `configs/apps.json` are accepted. |
| [scripts/control-browse.sh](scripts/control-browse.sh) | `control-browse.sh <url>` opens one http or https page full screen for the Browser app, with its own profile. |
| [scripts/control-terminal.sh](scripts/control-terminal.sh) | Opens the system terminal emulator full screen for the Terminal app. Takes no command; `--check` prints which terminal it would open. |
| [scripts/control-os-home.sh](scripts/control-os-home.sh) | The Home hotkey (`control-os-home`): closes the streaming, Browser, and Terminal windows Control Room TV OS opened and brings Control Room TV OS back. `--dry-run` shows what it would do. |
| [scripts/launch-bridge.py](scripts/launch-bridge.py) | A small local service the interface calls to start an app. |
| [configs/apps.json](configs/apps.json) | The allowed apps: id, URL, launch mode (`kiosk` or `app`), optional user agent, and whether the app needs DRM. |
| [configs/keymap.example.json](configs/keymap.example.json) | An example remote keymap. Copy it to `/etc/control-os/keymap.json` to remap buttons. |
| [system/openbox/rc.xml](system/openbox/rc.xml) | The TV session's openbox configuration: Home, XF86HomePage, and Super+H run `control-os-home` from any window. |

The launcher looks for `chromium`, `chromium-browser`, `google-chrome-stable`, `google-chrome`, and then Flatpak `org.chromium.Chromium` (Google Chrome first for apps that need DRM). Each app gets its own browser profile under `~/.local/share/control-os/profiles/<app-id>`, so sign-ins persist between launches. Snap Chromium (Ubuntu) and Flatpak Chromium keep profiles in their own folders, `~/snap/chromium/common/control-os` and `~/.var/app/org.chromium.Chromium/data/control-os`. The session log is `~/.local/share/control-os/logs/session.log`. Set these variables to adjust it:

| Variable | Effect |
| --- | --- |
| `CONTROL_BROWSER` | Use this Chromium-based browser instead of detection. |
| `CONTROL_BROWSER_FLAGS` | Extra browser flags, separated by spaces, such as `--ozone-platform=wayland`. |
| `CONTROL_UI_PORT`, `CONTROL_BRIDGE_PORT` | Ports for the interface (default `8000`) and the bridge (default `8787`). A busy default port moves to the next free one; a port set here must be free. |
| `CONTROL_BROWSE_MODE` | `app` (default) opens Browser pages in a full-screen window without a toolbar; `window` uses a full-screen window with tabs and an address bar. |
| `CONTROL_TERMINAL` | The terminal the Terminal app opens: `x-terminal-emulator`, `gnome-terminal`, `xfce4-terminal`, `konsole`, or `xterm`. Other names are refused. |
| `CONTROL_NO_TERMINAL=1` | Turn off the Terminal app's system terminal (the bridge answers `POST /terminal` with `403`); Control Shell still works. |
| `CONTROL_NO_BROWSER=1` | Same as `--no-browser`: start the server and bridge, print the address, and wait. |
| `CONTROL_NO_BRIDGE=1` | Run the session without the bridge. Streaming apps then open in a browser window. |
| `CONTROL_LAUNCH_DRY_RUN=1` | Print the commands instead of running them. |
| `CONTROL_BRIDGE_DRY_RUN=1` | Make the bridge report the browser command without starting a browser. |

### How the interface starts an app

The session opens the interface at `http://127.0.0.1:8000/?bridge=8787`. When the page is served from `127.0.0.1` or `localhost` and has a `bridge` port, opening a streaming app first sends `POST http://127.0.0.1:<port>/launch` with `{"id": "store-youtube"}`. If the bridge answers within 0.7 seconds, the app opens full screen. Otherwise the interface falls back to a new browser window. Without the `bridge` parameter the interface never contacts the bridge.

The bridge is deliberately narrow:

- It listens on `127.0.0.1` only, and rejects requests whose `Host` or `Origin` is not this machine.
- It accepts `POST /launch` with a JSON `id`, `POST /browse` with a JSON `url`, `POST /terminal` (a fixed action with no parameters), `GET /health`, `POST /home` and `GET /home` (the Home hotkey count), `GET /keymap` (the TV maker's keymap, read only from fixed paths), and `GET`/`POST /cursor` (Settings › Remote for the cursor extension: four values checked against fixed choices, saved to `~/.local/share/control-os/cursor.json`). Started with `--allow-exit`, as the session does, it also accepts `POST /exit`, which ends the session that started it (Control Center › Power › Exit Control Room TV OS). An id that is not in `configs/apps.json` gets `403`; a malformed request gets `400`.
- It runs `scripts/control-launch.sh` with the id as a single argument, without a shell. Streaming URLs and commands always come from `configs/apps.json`, never from the request.
- `POST /browse` parses the address with Python's `urllib.parse` and accepts it only when the scheme is `http` or `https`, it has a host, no user name or password, no spaces, control characters, or backslashes, and at most 2048 characters. Anything else, such as `file:`, `javascript:`, `chrome:`, `data:`, or `about:`, gets `403`. The normalized address goes to `scripts/control-browse.sh` as a single argument, without a shell, and the script checks it again.

- `POST /terminal` runs `scripts/control-terminal.sh` with no arguments at all, so nothing in the request can choose a command, terminal, or path. It answers `503` when no terminal emulator is installed and `403` with `--no-terminal`.

Run the bridge and Home hotkey tests with `python3 -m unittest discover -s tests -v` (standard library only; no browser starts). The full API and security notes are in [docs/OEM-INTEGRATION.md](docs/OEM-INTEGRATION.md#11-launch-bridge-api).

To add a streaming app, add it to `storeApps` in [ui/store/catalog.js](ui/store/catalog.js) with `module: 'streaming'`, `streaming: true`, and a `launch` URL, and add the same id and URL to `configs/apps.json`.

When a streaming app runs full screen in kiosk mode, close it with the browser’s close shortcut (usually Alt+F4) to return to Control Room TV OS.

## Bootable image for PCs and mini PCs

`packaging/iso/` builds `control-os-<version>-amd64.iso`, a complete bootable system for 64-bit
Intel/AMD PCs: kernel, drivers and firmware, Wi-Fi and audio, and Control Room TV OS starting full screen
with no desktop. Write it to a USB stick with balenaEtcher, Rufus (DD Image mode) or `dd`, boot
from the stick, and the PC opens Control Room TV OS Home. It boots with UEFI (Secure Boot on or off) and
legacy BIOS, and can install itself to the PC's disk. Wi-Fi is set up in Settings › Network.
See [docs/FLASHING.md](docs/FLASHING.md) for flashing, boot keys, safe graphics, and known limits.

## Install on Linux

Control Room TV OS ships as a Debian package for Linux Mint, Ubuntu, and Debian. Build it from the repository (needs `dpkg-deb`; nothing is downloaded):

```sh
packaging/build-deb.sh            # writes dist/control-os_0.8.5_all.deb
packaging/build-deb.sh --check    # only checks the version in every place, builds nothing
```

Install it, with a browser if you do not have one yet. Netflix needs **Google Chrome**, which includes Widevine DRM; Chromium is enough for everything else.

```sh
sudo apt install ./dist/control-os_0.8.5_all.deb
```

The package puts the interface and scripts in `/usr/share/control-os`, and adds `control-os`, `control-os-launch`, `control-os-home`, an application menu entry, and a login-screen session. For the Home button to work over streaming apps in the TV session, also install `openbox` and `xdotool` (`sudo apt install openbox xdotool`). The Terminal app uses your system's terminal emulator; the package recommends `xterm` when none is installed. Browser profiles and logs are kept per user in `~/.local/share/control-os` (or `$XDG_DATA_HOME/control-os`).

### Launch

- **From the menu:** open **Control Room TV OS** in the application menu for full screen. Right-click it and choose **Open in a Window** for a normal window.
- **From a terminal:** `control-os` (full screen), `control-os --windowed`, or `control-os --no-browser` to start only the local server and bridge and print the address. `control-os --help` lists every option; `man control-os` has the details.

Only one Control Room TV OS runs per user. It uses ports 8000 and 8787 on `127.0.0.1`, and moves to the next free port when one is busy. App data is saved per address, so it is kept as long as the ports stay the same.

### Run it as a TV session

1. Log out of Cinnamon.
2. On the login screen, select your name, then choose **Control Room TV OS** from the session menu (the icon next to the password field on Linux Mint).
3. Sign in. Control Room TV OS starts full screen. If the browser crashes, it restarts; after five crashes in a minute the session ends.
4. Press **Home** on the remote (or Home, or Super+H, on a keyboard) to come back to Control Room TV OS from YouTube, Netflix, or any app it opened.

To get back to Cinnamon, exit Control Room TV OS, which logs you out, then choose **Cinnamon** in the session menu and sign in again. The login screen remembers the last session you chose.

### Exit Control Room TV OS

- Press **Q** (or **F2** while typing) to open Control Center, then choose **Power › Exit Control Room TV OS**.
- Or press **Ctrl+Shift+Q**, the browser's quit shortcut. In a window, Alt+F4 also works.

In the TV session, exiting logs out. Streaming apps opened from Control Room TV OS run in their own windows; press Home to close them, or use Ctrl+Shift+Q or Alt+F4.

### Uninstall

```sh
sudo apt remove control-os
```

This leaves your browser profiles and logs in `~/.local/share/control-os`; delete that folder to remove them too.

## App registry

The launcher, search, and recent-app row read the registry at [ui/core/app-registry.js](ui/core/app-registry.js). `listApps()` returns the built-in apps followed by the active profile's installed store apps, and `getApp(id)` finds one. Each record has a stable `id`, display `name`, `icon`, grouping `category`, route `entry`, and `version`. Its `description`, `tone`, and `meta` fields supply launcher presentation. Built-in records are marked `system` and cannot be uninstalled. Add a record to `builtIns` to list another built-in app. Implement a matching entry handler for a new destination.

## Settings and profiles

The centralized settings store saves volume, mute, theme, display mode, accessibility, simulated wireless and input preferences, and the sleep timer deadline in browser storage. The Main Profile saves recent apps and media, Favorites, resume positions, installed store apps, pinned Favorites, and the last navigation section. Kids has its own saved activity. 0.7.0 preferences (accent, background, folders, sorting, brightness, Bedtime) are kept per profile in `control-os.prefs.v1`. Parental controls are saved for the whole device in this browser, not per profile. Guest activity is temporary and isolated from the Main Profile. The chosen profile stays selected on reload.

## Preview limits

Wi-Fi, Bluetooth, and source changes are simulated. The network indicator also reports the browser’s own online status. App Store downloads are simulated, and every catalog app except the streaming launchers is bundled with the preview. The streaming apps open the real services and need an internet connection. Network Check needs one too. Weather needs an internet connection for new forecasts. Sleep, Restart, and Power off affect the preview session. Volume and mute affect playback inside Control Room TV OS.

Bundled media is original. Control Room TV OS reads files only after you choose them. Imported files are available to the profile that chose them until the preview reloads or restarts. Guest imports also clear when leaving Guest Mode. Media format support depends on the browser. Full screen uses the browser’s full-screen mode where available and expands the player inside the preview otherwise.

## Repository structure

- `ui/` holds the TV interface, built-in apps, shared components, services, styles, and media. `ui/store/` holds the App Store, its catalog, and the store apps.
- `scripts/` holds the Linux session, launchers, the Home hotkey, and launch bridge. `tests/` holds the launch bridge and Home hotkey tests. `configs/apps.json` lists the apps the launcher may start; `configs/keymap.example.json` is an example remote keymap.
- `docs/` holds the [remote guide](docs/REMOTE.md) and the [integration guide for TV makers](docs/OEM-INTEGRATION.md). `system/openbox/` holds the TV session's window manager configuration.
- `packaging/iso/` builds the bootable image (`build-iso.sh`, package list, boot menu, splash, installer settings) and `test-qemu.sh` boots it in QEMU. `docs/FLASHING.md` explains flashing and booting.
- `packaging/` holds the Debian package: `build-deb.sh`, the package metadata, desktop entries, icon, and manual pages. `VERSION` holds the version, which the build checks against the interface.
- `services/` and `assets/` hold the wider project structure.

## Copyright

Control Room TV OS
Copyright © 2026 Conake Studios. All rights reserved.

The source is published for viewing only; no license is granted yet. Third-party service names are trademarks of their respective owners, and Control Room TV OS is not affiliated with any of them. See [COPYRIGHT](COPYRIGHT).
