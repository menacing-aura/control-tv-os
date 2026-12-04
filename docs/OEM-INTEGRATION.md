# Control Room TV OS integration guide for TV makers

This guide is for teams that put Control Room TV OS on a TV, set-top box, projector, or stick: how the system is built, how remote buttons reach the interface, how to map an IR, HDMI-CEC, USB, or Bluetooth remote, how the Home button works over full-screen apps, how to brand and package the build, and what to test before shipping.

For the end-user list of buttons, see [REMOTE.md](REMOTE.md).

> **Licensing.** This repository does not include a license yet. Until the owner publishes one, no rights to copy, modify, or distribute Control Room TV OS are granted. Contact the repository owner before shipping it in a product.

Contents

1. [Architecture](#1-architecture)
2. [How a button press reaches the interface](#2-how-a-button-press-reaches-the-interface)
3. [The keymap and configs/keymap.json](#3-the-keymap-and-configskeymapjson)
4. [IR remotes](#4-ir-remotes-ir-keytable)
5. [HDMI-CEC remotes](#5-hdmi-cec-remotes)
6. [USB and Bluetooth remotes](#6-usb-and-bluetooth-remotes-udev-hwdb)
7. [The Home button over full-screen apps](#7-the-home-button-over-full-screen-apps)
8. [Kiosk and session setup](#8-kiosk-and-session-setup)
9. [Branding](#9-branding)
10. [Packaging (.deb)](#10-packaging-deb)
11. [Launch bridge API](#11-launch-bridge-api)
12. [Testing checklist](#12-testing-checklist)

## 1. Architecture

Control Room TV OS is a web interface that runs full screen in Chromium or Google Chrome on Linux (X11), plus a few small shell and Python programs. Nothing is compiled and nothing runs as root.

```text
 remote ──► kernel input (evdev) ──► X11 server ──► openbox ──► Chromium kiosk window (class "control-os")
  IR / CEC / USB / BT        KEY_* codes      keysyms     │  global Home key         http://127.0.0.1:8000/?bridge=8787
                                                          │                          ui/  (keymap, focus engine, apps)
                                                          ▼                                   │  fetch, JSON, loopback only
                                                control-os-home ──POST /home──►   launch bridge 127.0.0.1:8787
                                                  closes app windows               scripts/launch-bridge.py
                                                  raises Control Room TV OS                 │ POST /launch  → control-launch.sh <app-id>
                                                                                    │ POST /browse  → control-browse.sh <url>
                                                                                    ▼
                                                              Chromium app windows: YouTube, Netflix, Twitch, …, Browser pages
                                                              (own profile each, recorded in ~/.local/share/control-os/run/)
```

| Part | Source | Installed as | Role |
| --- | --- | --- | --- |
| Interface | `ui/` | `/usr/share/control-os/ui` | Launcher, Media, App Store, Settings, Control Center. Plain ES modules, no build step. |
| Keymap | `ui/core/keymap.js` | same | The table of remote actions and keys. Overridden by `keymap.json`. |
| Focus engine | `ui/scripts/remote.js` | same | Arrow-key focus between `data-focus` controls, grouped in `data-focus-row` rows. |
| Session | `scripts/control-os-session.sh` | `/usr/bin/control-os` | Starts the static server (127.0.0.1:8000), the bridge (127.0.0.1:8787), and the kiosk window. |
| TV session | `scripts/control-os-xsession.sh` | `/usr/share/xsessions/control-os.desktop` | Login-screen session: screen stays on, openbox with the Control Room TV OS key bindings, browser restarts after a crash. |
| Openbox config | `system/openbox/rc.xml` | `/usr/share/control-os/system/openbox/rc.xml` | Home, XF86HomePage, and Super+H run `control-os-home` from any window. |
| Home hotkey | `scripts/control-os-home.sh` | `/usr/bin/control-os-home` | Closes the app windows Control Room TV OS opened and brings Control Room TV OS back. |
| Launch bridge | `scripts/launch-bridge.py` | `/usr/share/control-os/scripts` | Local HTTP service the interface calls to open apps and pages. |
| App launcher | `scripts/control-launch.sh` | `/usr/bin/control-os-launch` | Opens one whitelisted streaming app from `configs/apps.json`. |
| Browser | `scripts/control-browse.sh` | `/usr/share/control-os/scripts` | Opens one http(s) page full screen with its own profile. |
| Terminal | `scripts/control-terminal.sh` | `/usr/share/control-os/scripts` | Opens the system terminal emulator full screen with the user's login shell, for the Terminal app. Takes no command. |
| App whitelist | `configs/apps.json` | `/usr/share/control-os/configs/apps.json` | The only apps and URLs the bridge may start. |

Per-user state lives in `${XDG_DATA_HOME:-~/.local/share}/control-os`: `profiles/` (one browser profile per app), `logs/session.log`, and `run/` (`bridge.port` and one `<app-id>.pid` per open app window, plus `terminal.pid` while the Terminal app's shell runs).

## 2. How a button press reaches the interface

The interface reacts to `keydown` events and reads `KeyboardEvent.key`. On Linux with X11 a button press travels like this:

1. The remote's driver (IR receiver, CEC adapter, USB or Bluetooth HID) reports an **evdev key code** such as `KEY_HOMEPAGE` (172). Check with `sudo evtest`.
2. The X server adds 8 and looks the code up in the XKB keymap to get a **keysym**, such as `XF86HomePage`. Check with `xev -event keyboard`.
3. Chromium turns the keysym into `KeyboardEvent.key`, such as `"BrowserHome"`.
4. `ui/core/keymap.js` maps the key to an **action** (`home`), and the interface acts on it.

**X11 cannot see evdev codes above 247.** X keycodes stop at 255, so many TV-specific codes never reach the interface on X11: `KEY_OK` (352), `KEY_SELECT` (353), `KEY_INFO` (358), `KEY_EPG` (365), `KEY_RED`…`KEY_BLUE` (398–401), `KEY_CHANNELUP`/`KEY_CHANNELDOWN` (402/403), and `KEY_NUMERIC_0`…`9` (512–521). Remap those to codes below 248 (sections 4–6). The Control Room TV OS default keymap already listens for the usual replacements.

Common mappings on X11 (US layout, Chromium):

| evdev code | X11 keysym | `KeyboardEvent.key` | Control Room TV OS action |
| --- | --- | --- | --- |
| `KEY_UP` `KEY_DOWN` `KEY_LEFT` `KEY_RIGHT` | `Up` `Down` `Left` `Right` | `ArrowUp` … `ArrowRight` | `up` `down` `left` `right` |
| `KEY_ENTER` | `Return` | `Enter` | `select` |
| `KEY_ESC` | `Escape` | `Escape` | `back` |
| `KEY_BACKSPACE` | `BackSpace` | `Backspace` | `back` (outside text fields) |
| `KEY_BACK` (158) | `XF86Back` | `BrowserBack` | `back` |
| `KEY_HOMEPAGE` (172) | `XF86HomePage` | `BrowserHome` | `home` |
| `KEY_COMPOSE` (127) | `Menu` | `ContextMenu` | `menu` |
| `KEY_SEARCH` (217) | `XF86Search` | `BrowserSearch` | `search` |
| `KEY_PLAYPAUSE` (164) | `XF86AudioPlay` | `MediaPlayPause` ¹ | `playPause` |
| `KEY_PAUSECD` (201) | `XF86AudioPause` | `MediaPause` | `pause` |
| `KEY_STOPCD` (166) | `XF86AudioStop` | `MediaStop` | `stop` |
| `KEY_FASTFORWARD` (208) | `XF86AudioForward` | `MediaFastForward` | `fastForward` |
| `KEY_REWIND` (168) | `XF86AudioRewind` | `MediaRewind` | `rewind` |
| `KEY_NEXTSONG` (163) | `XF86AudioNext` | `MediaTrackNext` | `next` |
| `KEY_PREVIOUSSONG` (165) | `XF86AudioPrev` | `MediaTrackPrevious` | `previous` |
| `KEY_VOLUMEUP` `KEY_VOLUMEDOWN` `KEY_MUTE` | `XF86AudioRaiseVolume` … | `AudioVolumeUp` `AudioVolumeDown` `AudioVolumeMute` | `volumeUp` `volumeDown` `mute` |
| `KEY_PAGEUP` `KEY_PAGEDOWN` | `Prior` `Next` | `PageUp` `PageDown` | `channelUp` `channelDown` |
| `KEY_F1` … `KEY_F4` | `F1` … `F4` | `F1` … `F4` | `home` `menu` `search` `info` |
| `KEY_F6` … `KEY_F9` | `F6` … `F9` | `F6` … `F9` | `red` `green` `yellow` `blue` |
| `KEY_0` … `KEY_9` | `0` … `9` | `0` … `9` | `digit` |

¹ Some Chromium versions report `MediaPlay` for `XF86AudioPlay`. If your Play/Pause button only plays, add `"MediaPlay"` to `playPause` in `keymap.json`. Always confirm with **System Info › Remote test** (App Store), which shows the `key`, `code`, `keyCode`, and action of every press.

Recommended remaps for X11, used in the examples below:

| Remote button (evdev code the driver reports) | Remap to | Arrives as |
| --- | --- | --- |
| OK (`KEY_OK`, `KEY_SELECT`) | `KEY_ENTER` | `Enter` |
| Home (`KEY_HOME` on some remotes) | `KEY_HOMEPAGE` | `BrowserHome` |
| Menu (`KEY_MENU`) | `KEY_COMPOSE` | `ContextMenu` |
| Exit (`KEY_EXIT`) | `KEY_BACK` | `BrowserBack` |
| Info (`KEY_INFO`) | `KEY_F4` | `F4` |
| Guide (`KEY_EPG`) | `KEY_F3` | `F3` (Search) |
| Red, Green, Yellow, Blue | `KEY_F6`, `KEY_F7`, `KEY_F8`, `KEY_F9` | `F6` … `F9` |
| Channel + / − | `KEY_PAGEUP` / `KEY_PAGEDOWN` | `PageUp` / `PageDown` |
| Numeric 0–9 (`KEY_NUMERIC_n`) | `KEY_0` … `KEY_9` | `0` … `9` |

The desktop's media-key daemon (Cinnamon, GNOME) may grab volume and media keys before the browser sees them. The Control Room TV OS TV session runs openbox only, so nothing else grabs them.

## 3. The keymap and configs/keymap.json

All key handling goes through one table in [`ui/core/keymap.js`](../ui/core/keymap.js). Each **action** has a list of `KeyboardEvent.key` values:

| Action | Default keys | Does |
| --- | --- | --- |
| `up` `down` `left` `right` | `ArrowUp` `ArrowDown` `ArrowLeft` `ArrowRight` | Move focus |
| `select` | `Enter`, `Accept` | Press the focused control |
| `back` | `Escape`, `Backspace`, `BrowserBack`, `GoBack` | Close a panel or go back |
| `home` | `BrowserHome`, `Home`, `F1`, `h`, `H` | Start screen from anywhere |
| `menu` | `ContextMenu`, `F2`, `q`, `Q` | Control Center |
| `search` | `BrowserSearch`, `F3`, `/` | Search |
| `info` | `Info`, `F4`, `i`, `I` | Details for the focused item |
| `channelUp` / `channelDown` | `ChannelUp`, `PageUp` / `ChannelDown`, `PageDown` | Jump three rows |
| `playPause` | `MediaPlayPause`, `p`, `P` | Play or pause |
| `play` / `pause` / `stop` | `MediaPlay`, `Play` / `MediaPause`, `Pause` / `MediaStop` | Media |
| `fastForward` / `rewind` | `MediaFastForward`, `]` / `MediaRewind`, `[` | ±10 seconds |
| `next` / `previous` | `MediaTrackNext`, `.`, `>` / `MediaTrackPrevious`, `,`, `<` | Next or previous item |
| `volumeUp` / `volumeDown` / `mute` | `AudioVolumeUp`, `VolumeUp`, `+`, `=` / `AudioVolumeDown`, `VolumeDown`, `-`, `_` / `AudioVolumeMute`, `VolumeMute`, `m`, `M` | Interface volume |
| `red` `green` `yellow` `blue` | `ColorF0Red`, `F6` / `ColorF1Green`, `F7` / `ColorF2Yellow`, `F8` / `ColorF3Blue`, `F9` | App shortcuts |
| `overlay` | `F12`, `g`, `G` | FPS and latency overlay (0.8.5) |
| `digit` | `0` … `9` | Quick search |

Rules the interface applies:

- While a text field has focus, single characters, `Home`, `End`, `Delete`, `Backspace`, `PageUp`, and `PageDown` stay with the field. Backspace in an empty search field still goes back.
- Keys with Alt, Ctrl, or Meta held are ignored, so browser shortcuts such as Ctrl+Shift+Q keep working.
- Store apps can take keys first (a game's arrows, Calculator's digits). Digits start a search only outside store apps and the player.

### File format

```json
{
  "version": 1,
  "name": "Acme TV Remote R1",
  "actions": {
    "home":   { "keys": ["BrowserHome", "F1"], "label": "Home" },
    "back":   { "addKeys": ["Close"] },
    "info":   { "keys": ["F4"], "label": "Info ⓘ" },
    "red":    { "keys": ["F6"] },
    "green":  { "keys": ["F7"] },
    "yellow": { "keys": ["F8"] },
    "blue":   { "keys": ["F9"] }
  },
  "shortcuts": {
    "red": "store-youtube",
    "green": "store-netflix",
    "yellow": "app-media",
    "blue": "app-store"
  }
}
```

| Field | Meaning |
| --- | --- |
| `version` | Always `1`. |
| `name` | Shown in the Remote guide and in System Info. |
| `actions.<id>.keys` | Replaces the default keys of that action. |
| `actions.<id>.addKeys` | Adds keys and keeps the defaults. |
| `actions.<id>.label` | The button name printed on your remote, shown in the Remote guide (max 40 characters). |
| `shortcuts.<color>` | The app a color button opens: any app id from the launcher (`app-media`, `app-browser`, `app-store`, `app-settings`, …) or the App Store (`store-youtube`, `store-netflix`, …). An app that is not installed opens on its App Store page. `null` turns the button off. |

A key listed in the file belongs only to that action, even if a default gave it to another one: map `F6` to `home` and it stops being Red. Unknown actions, unknown colors, and invalid values are skipped and listed under the Remote guide as problems. Each action keeps at most 16 keys; key names are 1–32 characters. `Tab` cannot be mapped. The defaults apply when no file exists.

A complete example ships as [`configs/keymap.example.json`](../configs/keymap.example.json) (installed in `/usr/share/control-os/configs/`).

### Where Control Room TV OS looks

The first file that exists wins:

1. `$CONTROL_KEYMAP` (an absolute path; useful for testing)
2. `/etc/control-os/keymap.json` (**put your product keymap here**)
3. `${XDG_CONFIG_HOME:-~/.config}/control-os/keymap.json` (per user)
4. `configs/keymap.json` in the installation

When one exists, the session opens the interface with `?keymap=1`, and the interface loads it from the launch bridge (`GET /keymap`). The bridge reads only these fixed paths, at most 64 KB, and only a JSON object. The file is read when the interface starts; restart Control Room TV OS after changing it.

Without a device session, for example when you test the interface on a laptop with `python3 -m http.server 8000 --directory ui`, open `http://localhost:8000/?keymap=1` to load `ui/configs/keymap.json`, or `?keymap=path/to/file.json` for another file on the same server.

## 4. IR remotes (ir-keytable)

Linux handles IR receivers in the kernel's rc-core. Map the remote's scancodes to key codes with `ir-keytable` (Debian/Ubuntu package `ir-keytable`).

1. Find the receiver and see raw scancodes:

   ```sh
   ir-keytable                       # lists rc0, its driver, and the enabled protocols
   sudo ir-keytable -s rc0 -p all -t # press each button; note "scancode = 0x..." and the protocol
   ```

2. Write a keymap. The file format is TOML (`rc_keymap(5)`):

   ```toml
   # /etc/rc_keymaps/acme-r1.toml (example scancodes; use the ones you recorded)
   [[protocols]]
   name = "acme_r1"
   protocol = "nec"
   variant = "nec"
   [protocols.scancodes]
   0x0a = "KEY_UP"
   0x0b = "KEY_DOWN"
   0x0c = "KEY_LEFT"
   0x0d = "KEY_RIGHT"
   0x0e = "KEY_ENTER"        # OK; KEY_OK is invisible on X11
   0x0f = "KEY_BACK"
   0x10 = "KEY_HOMEPAGE"     # Home
   0x11 = "KEY_COMPOSE"      # Menu -> ContextMenu
   0x12 = "KEY_F4"           # Info
   0x13 = "KEY_PLAYPAUSE"
   0x14 = "KEY_STOPCD"
   0x15 = "KEY_FASTFORWARD"
   0x16 = "KEY_REWIND"
   0x17 = "KEY_VOLUMEUP"
   0x18 = "KEY_VOLUMEDOWN"
   0x19 = "KEY_MUTE"
   0x1a = "KEY_PAGEUP"       # Channel +
   0x1b = "KEY_PAGEDOWN"     # Channel -
   0x1c = "KEY_F6"           # Red
   0x1d = "KEY_F7"           # Green
   0x1e = "KEY_F8"           # Yellow
   0x1f = "KEY_F9"           # Blue
   0x20 = "KEY_1"
   # ... KEY_2 to KEY_9, KEY_0
   ```

3. Load it now, and on every boot:

   ```sh
   sudo ir-keytable -s rc0 -c -w /etc/rc_keymaps/acme-r1.toml
   # Persist: add this line to /etc/rc_maps.cfg (driver, table, file); udev applies it at boot.
   echo '*    *    /etc/rc_keymaps/acme-r1.toml' | sudo tee -a /etc/rc_maps.cfg
   ```

4. Check with `sudo evtest` (pick the rc device) and then with System Info › Remote test.

LIRC users: rc-core with `ir-keytable` is simpler and produces normal key events. If you must keep LIRC, have `lircd-uinput` emit the same `KEY_*` codes.

## 5. HDMI-CEC remotes

With HDMI-CEC the TV's own remote controls Control Room TV OS over the HDMI cable. The TV sends **User Control Pressed** (opcode `0x44`) and **User Control Released** (`0x45`) messages with a CEC UI command code.

**Kernel CEC framework.** If the board has a CEC driver (`/dev/cec0`; tools in the `v4l-utils` package), configure it as a playback device with `cec-ctl`. Adapters that report the RC capability can pass remote presses to an input device, using the kernel's `rc-cec` keymap. Remap that device with `ir-keytable` or hwdb exactly as in sections 4 and 6. Check `cec-ctl --help` and your driver's documentation for remote-control passthrough; support differs between drivers.

```sh
cec-ctl -d /dev/cec0 --playback --osd-name "Control Room TV OS"   # claim a playback logical address
cec-ctl -d /dev/cec0 -M                                    # watch messages; press buttons on the TV remote
```

**libcec (Pulse-Eight USB adapters, Raspberry Pi).** libcec does not create an input device by itself. A small service can read `cec-client` traffic and emit key presses through `/dev/uinput`. This example uses `python3-evdev`; adapt the code table to your TV:

```python
#!/usr/bin/env python3
# /usr/local/lib/control-os/cec-remote.py: CEC remote -> uinput key presses (example).
import re, subprocess
from evdev import UInput, ecodes as e

# CEC UI command codes (CEC 1.4 "User Control Codes") -> evdev codes X11 can see.
CODES = {
    0x00: e.KEY_ENTER, 0x01: e.KEY_UP, 0x02: e.KEY_DOWN, 0x03: e.KEY_LEFT, 0x04: e.KEY_RIGHT,
    0x09: e.KEY_HOMEPAGE,  # Root Menu
    0x0A: e.KEY_COMPOSE,   # Setup Menu -> Control Center
    0x0D: e.KEY_BACK,      # Exit / Back
    0x30: e.KEY_PAGEUP, 0x31: e.KEY_PAGEDOWN,  # Channel up / down
    0x35: e.KEY_F4,        # Display Information
    0x41: e.KEY_VOLUMEUP, 0x42: e.KEY_VOLUMEDOWN, 0x43: e.KEY_MUTE,
    0x44: e.KEY_PLAYPAUSE, 0x45: e.KEY_STOPCD, 0x46: e.KEY_PAUSECD,
    0x48: e.KEY_REWIND, 0x49: e.KEY_FASTFORWARD, 0x4B: e.KEY_NEXTSONG, 0x4C: e.KEY_PREVIOUSSONG,
    0x53: e.KEY_F3,        # Electronic Program Guide -> Search
    0x71: e.KEY_F9, 0x72: e.KEY_F6, 0x73: e.KEY_F7, 0x74: e.KEY_F8,  # F1 Blue, F2 Red, F3 Green, F4 Yellow
    **{0x20 + n: getattr(e, f"KEY_{n}") for n in range(10)},           # Numbers 0-9
}
ui = UInput({e.EV_KEY: sorted(set(CODES.values()))}, name="control-os-cec")
pressed = None
traffic = re.compile(r">> [0-9a-f]{2}:(44|45)(?::([0-9a-f]{2}))?", re.I)
cec = subprocess.Popen(["cec-client", "-t", "p", "-o", "Control Room TV OS", "-d", "8"],  # -d 8: traffic log level
                       stdout=subprocess.PIPE, text=True)
for line in cec.stdout:
    match = traffic.search(line)
    if not match:
        continue
    if match.group(1) == "44" and match.group(2):
        key = CODES.get(int(match.group(2), 16))
        if key and key != pressed:
            if pressed:
                ui.write(e.EV_KEY, pressed, 0)
            ui.write(e.EV_KEY, key, 1); ui.syn(); pressed = key
    elif match.group(1) == "45" and pressed:
        ui.write(e.EV_KEY, pressed, 0); ui.syn(); pressed = None
```

```ini
# /etc/systemd/system/control-os-cec.service
[Unit]
Description=HDMI-CEC remote for Control Room TV OS
After=systemd-udev-settle.service

[Service]
ExecStart=/usr/bin/python3 /usr/local/lib/control-os/cec-remote.py
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
```

```sh
sudo apt install cec-utils python3-evdev
sudo systemctl enable --now control-os-cec.service
```

The service needs write access to `/dev/uinput` (root, or a udev rule that gives a dedicated group access). Test it with `sudo evtest` (device `control-os-cec`) and then System Info › Remote test. CEC code tables vary by TV brand; log `cec-client` output while pressing each button and adjust `CODES`.

## 6. USB and Bluetooth remotes (udev hwdb)

USB and Bluetooth remotes are HID devices. Remap their scancodes with a udev hwdb file; it applies at the kernel level, so it works on X11 and Wayland.

1. Find the device and scancodes: `sudo evtest`, pick the remote, press a button, and note the `MSC_SCAN` value and the device's bus, vendor, and product (shown at the top, or with `cat /proc/bus/input/devices`).
2. Write the remap. Key names are the `KEY_` names in lowercase without the prefix:

   ```text
   # /etc/udev/hwdb.d/70-control-os-remote.hwdb
   # USB (bus 0003) remote, vendor 1d5a, product c080: match evdev:input:b<bus>v<vendor>p<product>*
   evdev:input:b0003v1D5ApC080*
    KEYBOARD_KEY_c0041=enter
    KEYBOARD_KEY_c0223=homepage
    KEYBOARD_KEY_c0224=back
    KEYBOARD_KEY_c0040=compose
    KEYBOARD_KEY_c01bd=f4
    KEYBOARD_KEY_c009c=pageup
    KEYBOARD_KEY_c009d=pagedown

   # Bluetooth (bus 0005) remote matched by name
   evdev:name:Acme BT Remote*:*
    KEYBOARD_KEY_c0069=f6
    KEYBOARD_KEY_c006a=f7
    KEYBOARD_KEY_c006b=f8
    KEYBOARD_KEY_c006c=f9
   ```

   Each `KEYBOARD_KEY_` line starts with one space. Vendor and product ids are four hex digits in uppercase.

3. Apply it:

   ```sh
   sudo systemd-hwdb update
   sudo udevadm trigger --sysname-match="event*"
   ```

4. Confirm with `sudo evtest` (the new key names appear) and System Info › Remote test.

Remotes that act as keyboards and already send arrows, Enter, Esc, and media keys work without changes.

## 7. The Home button over full-screen apps

Inside the Control Room TV OS window, Home is just another key in the keymap. Streaming apps and Browser pages, however, run in their **own** Chromium windows, which never see Control Room TV OS's key handling. The TV session solves this in the window manager:

1. `scripts/control-os-xsession.sh` starts openbox with [`system/openbox/rc.xml`](../system/openbox/rc.xml) (or `/etc/control-os/openbox/rc.xml`, or `$CONTROL_OPENBOX_CONFIG`), and exports `CONTROL_OS_ROOT`.
2. That file binds **`XF86HomePage`** (a remote's Home), **`Home`**, and **`W-h`** (Super+H) to:

   ```xml
   <keybind key="XF86HomePage">
     <action name="Execute">
       <command>sh -c 'exec "${CONTROL_OS_ROOT:-/usr/share/control-os}/scripts/control-os-home.sh"'</command>
     </action>
   </keybind>
   ```

3. `control-os-home` then:
   1. sends `POST /home` to the launch bridge (port from `~/.local/share/control-os/run/bridge.port`), which counts the press;
   2. closes each window recorded in `run/<name>.pid` by `control-launch.sh` and `control-browse.sh`: only when the recorded process still runs **with the recorded `--user-data-dir` profile**, so a reused pid or another browser is never touched. It sends SIGTERM to the process group, and SIGKILL after two seconds. The Terminal app's record (`terminal.pid`, written by `control-terminal.sh`) holds `match:control-os-terminal` instead of a profile: it is closed only while that pid is still the login shell named `-control-os-terminal`, and gets SIGHUP, as if its window closed, because shells ignore SIGTERM;
   3. raises the Control Room TV OS window (`wmctrl -x -a control-os`, or `xdotool windowactivate`);
   4. presses `F1` in it with `xdotool`, only after checking that the active window's class is `control-os`;
   5. the interface also goes Home when it regains focus and `GET /home` shows a new press.

`wmctrl` and `xdotool` are optional (`Recommends` in the package). Without them, the app windows still close and openbox focuses Control Room TV OS again.

Notes:

- Because openbox grabs plain `Home`, that key no longer moves the cursor in the apps' text fields. Remove that `<keybind>` if your remote sends `XF86HomePage`.
- Try it without a remote: `control-os-home --dry-run` prints what it would do.
- Other window managers: bind the same command. For example with `xbindkeys` (`~/.xbindkeysrc`):

  ```text
  "control-os-home"
      XF86HomePage
  ```

- Wayland sessions are not supported by the TV session; Control Room TV OS runs on X11.
- Long-pressing Back is not bound. YouTube's TV interface and the other services handle Back (Esc) themselves.

## 8. Kiosk and session setup

**Browser pop-ups (0.7.5).** The package installs a Chromium managed policy at `/etc/chromium/policies/managed/control-os.json` (source: `configs/chromium-policy.json`, a dpkg conffile) that turns off "Save password?", leak checks, autofill, Translate, browser sign-in, sync, promotions, surveys, and the Privacy Sandbox prompt; check it at `chrome://policy`. A system image built some other way must copy that file to the same path. Google Chrome reads `/etc/opt/chrome/policies/managed/` instead; copy the file there too if Chrome runs the interface. Snap and Flatpak Chromium do not read `/etc/chromium`. The policy is machine-wide, so on a shared desktop it also applies to the everyday browser.

1. Install the package (section 10) and a browser: Google Chrome for Netflix, Spotify, Prime Video, and Disney+ (Widevine DRM); Chromium is enough for everything else. Install `openbox` and `xdotool`.
2. Create a dedicated user, for example `tv`, without admin rights.
3. Log in automatically to the Control Room TV OS session. With LightDM:

   ```ini
   # /etc/lightdm/lightdm.conf.d/50-control-os.conf
   [Seat:*]
   autologin-user=tv
   autologin-session=control-os
   ```

   The session file is `/usr/share/xsessions/control-os.desktop`, so the session name is `control-os`.
4. The session turns off screen blanking (`xset s off s noblank -dpms`), starts openbox with the Control Room TV OS configuration, and runs `control-os --session`: the browser restarts after a crash, and after five crashes in a minute the session ends. **Exit Control Room TV OS** in Control Center logs out.
5. Tune the browser with environment variables in `/etc/environment` or the user's `~/.xsessionrc`:

   | Variable | Use |
   | --- | --- |
   | `CONTROL_BROWSER` | Force a browser, such as `google-chrome-stable`. |
   | `CONTROL_BROWSER_FLAGS` | Extra flags for every window, such as `--force-device-scale-factor=1.5` for 4K panels. |
   | `CONTROL_KEYMAP` | Use a keymap file outside `/etc/control-os`. |
   | `CONTROL_OPENBOX_CONFIG` | Another openbox configuration. |
   | `CONTROL_UI_PORT`, `CONTROL_BRIDGE_PORT` | Ports on 127.0.0.1 (defaults 8000 and 8787). |

6. Volume keys change the Control Room TV OS media volume. For system volume in streaming apps, bind the keys in your openbox copy, for example `<keybind key="XF86AudioRaiseVolume"><action name="Execute"><command>pactl set-sink-volume @DEFAULT_SINK@ +5%</command></action></keybind>`. A bound key no longer reaches the interface.

Logs: `~/.local/share/control-os/logs/session.log`.

## 9. Branding

There is no separate theme package; edit these files in your build:

| What | Where |
| --- | --- |
| Logo in the top bar, About, and standby | `ui/scripts/brand.js` (the Control Room TV OS logo by Conake Studio, drawn inline so its eye can follow focus); the same drawing is in `ui/assets/control-tv-logo.svg` and `docs/brand/` |
| Boot screen | `ui/index.html` (`#boot`: core, logo, and system-check lines) and its styles at the top of `ui/styles/control-theme.css` |
| Product name in About | `ui/components/system-panels.js` (About) |
| Favicon | `ui/assets/control-tv-mark.svg` |
| Colors | The default Control theme: variables at the top of `ui/styles/control-theme.css` (`--accent`, `--blue`, `--background`, `--cut`, …). The Classic themes: `ui/styles/main.css` and `ui/styles/motion.css`. The default theme is `theme` in `ui/core/settings.js` |
| Background photos and sample media | `ui/assets/` and `ui/apps/media-catalog.js` |
| Featured title on Home | `featured` in `ui/scripts/catalog.js` |
| Menu icon and name | `packaging/icons/control-os.svg`, `packaging/desktop/*.desktop` |
| Color-button apps and button names | `shortcuts` and `label` in `/etc/control-os/keymap.json` |
| Streaming apps offered | `ui/store/catalog.js` plus the whitelist in `configs/apps.json` (both are needed) |

Keep the version string in `VERSION`, the footer in `ui/index.html`, About, the man pages, and the changelog in step; `packaging/build-deb.sh` refuses to build when they differ. Streaming services' names are their owners' trademarks: Control Room TV OS tiles use original artwork and the names as text only. Check your own agreements with those services before shipping launchers for them.

## 10. Packaging (.deb)

```sh
packaging/build-deb.sh     # writes dist/control-os_<version>_all.deb; needs dpkg-deb and gzip, downloads nothing
sudo apt install ./dist/control-os_0.8.5_all.deb
```

The package is architecture `all`, depends on `python3`, recommends a Chromium-based browser, `xdotool | wmctrl`, and a terminal emulator (`xterm | x-terminal-emulator`, for the Terminal app), and suggests `openbox`. Devices that must not offer a system terminal can leave the terminal out and start the bridge with `--no-terminal` (or set `CONTROL_NO_TERMINAL=1` for the session); the Terminal app then offers only its sandboxed Control Shell. It installs:

| Path | Contents |
| --- | --- |
| `/usr/share/control-os/` | `ui/`, `scripts/`, `configs/apps.json`, `configs/keymap.example.json`, `system/openbox/rc.xml`, `VERSION` |
| `/usr/bin/` | `control-os`, `control-os-launch`, `control-os-home` |
| `/usr/share/xsessions/control-os.desktop` | Login-screen session |
| `/usr/share/applications/control-os.desktop` | Menu entry |
| `/usr/share/man/man1/` | `control-os(1)`, `control-os-launch(1)`, `control-os-home(1)` |
| `/usr/share/doc/control-os/` | README, REMOTE, OEM-INTEGRATION, changelog |

The package owns nothing in `/etc`. Ship your product settings in a separate package, for example `acme-tv-control-os-config`, that depends on `control-os` and installs `/etc/control-os/keymap.json`, `/etc/control-os/openbox/rc.xml`, the LightDM drop-in, your hwdb or rc_keymaps files, and the CEC service. Package upgrades then never overwrite your configuration.

To add files to the package, add them to `packaging/build-deb.sh` next to the existing `install` lines.

## 11. Launch bridge API

`scripts/launch-bridge.py` listens on **127.0.0.1 only** (default port 8787, next free port when busy; the session writes it to `run/bridge.port`). Python standard library, no shell.

| Method and path | Body | Answer | Notes |
| --- | --- | --- | --- |
| `GET /health` | | `{"ok": true, "apps": [...], "dryRun": false, "canExit": true, "canBrowse": true, "canTerminal": true, "home": 0}` | Whitelisted app ids from `configs/apps.json`. |
| `POST /launch` | `{"id": "store-youtube"}` | `{"ok": true, "id": "...", "home": 0}` | Runs `control-launch.sh <id>`. Unknown id `403`; malformed id or body `400`. URLs always come from `apps.json`. |
| `POST /browse` | `{"url": "https://example.com/"}` | `{"ok": true, "url": "<normalized>", "home": 0}` | `http`/`https` with a host only; no user info, spaces, control characters, or backslashes; at most 2048 characters. Anything else `403`. |
| `POST /terminal` | `{}` (ignored) | `{"ok": true, "terminal": "xterm", "home": 0}` | Runs `control-terminal.sh` with **no arguments**: the first installed of `x-terminal-emulator`, `gnome-terminal`, `xfce4-terminal`, `konsole`, `xterm`, full screen, with the user's login shell. No terminal `503`; `--no-terminal` or `CONTROL_NO_TERMINAL=1` `403`. |
| `POST /home` | `{}` or empty | `{"ok": true, "home": <count>}` | Counts a Home hotkey press. Sent by `control-os-home`. |
| `GET /home` | | `{"ok": true, "home": <count>}` | The interface compares the count when it regains focus. |
| `GET /keymap` | | `{"ok": true, "keymap": {...} \| null, "source": "<path>" \| null}` | The keymap override (section 3). A broken file answers `"ok": false` with `"error"`. |
| `GET /cursor` | | `{"ok": true, "cursor": {"enabled": true, "speed": "normal", "hold": 600, "motion": "full"}}` | Remote cursor settings (0.7.1). |
| `POST /cursor` | `{"enabled": bool, "speed": "slow"\|"normal"\|"fast", "hold": 300–1500, "motion": "full"\|"reduced"\|"off"}` | `{"ok": true, "cursor": {...}}` | Saves Settings › Remote to `$XDG_DATA_HOME/control-os/cursor.json`; anything else is `400`. |
| `GET /dev/<id>/<file>` | | the file | A sideloaded dev app (0.8.5), only while Developer Mode is on; sandbox Content-Security-Policy, so it cannot call `/sys`. |
| `POST /exit` | `{}` | `{"ok": true}` | Only with `--allow-exit` (the session sets it): ends the session that started the bridge. |

Security model:

- Fixed bind address `127.0.0.1`. Requests whose `Host` is not `127.0.0.1`, `localhost`, or `::1` get `403`, which blocks DNS rebinding.
- Requests with an `Origin` that is not a loopback address get `403`; CORS headers are sent only to loopback origins.
- `POST` requests must be `Content-Type: application/json`, which forces a CORS preflight for any cross-origin page. Bodies are limited to 4 KB.
- App ids must match `^[a-z0-9][a-z0-9-]{0,63}$` and be listed in `apps.json`; scripts are started with a single argument and no shell. Web addresses are validated by the bridge and again by `control-browse.sh`.
- `POST /terminal` is a fixed action, not a command runner: the body is read and thrown away, the script gets no arguments, and the terminal can only be one of five fixed names (`CONTROL_TERMINAL` from the session's environment, never the request). There is no endpoint that runs a command, a path, or shell text from a request.
- `GET /keymap` reads only the four fixed paths, at most 64 KB, and returns only a JSON object. No path comes from the request.
- `POST /home` only increments a counter; closing windows is done by `control-os-home`, which acts only on pid records whose process still has the recorded profile.
- The interface talks to the bridge only when it is itself served from `127.0.0.1` or `localhost` with a `?bridge=` port.

Tests: `python3 -m unittest discover -s tests -v` (standard library; no browser starts).

## 11a. System services (0.8)

<!-- system services -->
The launch bridge answers `GET /sys/<name>` and `POST /sys/<name>` for the services below (`scripts/controlsys/<name>.py`). Each one runs fixed programs with separate arguments (no shell) and reports `available: false` with a reason when a program or the hardware is missing, so the interface can say so instead of pretending.

| Service | Runs | Packages |
| --- | --- | --- |
| `android` | `waydroid status`, `waydroid app list/install/launch/remove`, `waydroid session start/stop`; opens apps in `cage` on X11 | Waydroid (waydro.id, not in Debian), Suggests: cage |
| `remote` | Opt-in LAN server (`CONTROL_REMOTE_PORT`, default 8790; `CONTROL_REMOTE_HOST`, default 0.0.0.0) serving `ui/phone/remote.html`; pairing code, `qrencode -t SVG`; `GET /sys/remote?since=N` hands key/text/command events to the interface | Recommends: qrencode |
| `search` | Walks the media folders (`~/Videos`, `~/Music`, `~/Pictures`, `~/Downloads`, `~/Documents`, `/media/$USER`, mounted shares, `CONTROL_MEDIA_ROOTS`) for matching names; `GET /sys/file?path=` serves a file from those folders only | none |
| `voice` | `arecord -l`, `arecord -d N -r 16000`, then `pocketsphinx single` (5.x) or `pocketsphinx_continuous -infile` (Debian 12) | Recommends: alsa-utils, pocketsphinx, pocketsphinx-en-us |
| `input` | `xdotool type --delay 12 -- TEXT`, `xdotool key -- KEY` on `$DISPLAY` for apps in front of Control OS; Home runs `scripts/control-os-home.sh` | xdotool |
| `cast` | `uxplay -n NAME -nh -fs -s WxH@FPS` (AirPlay mirroring and audio), `gmediarender -f NAME -u UUID` (UPnP/DLNA renderer); settings in `$XDG_DATA_HOME/control-os/cast.json`, autostart when the bridge starts | Recommends: uxplay, gmediarender, gstreamer1.0-plugins-good/-bad, gstreamer1.0-libav |
| `network` | `nmcli connection show/delete`, `nmcli device show`, `nmcli radio wifi off/on`, `ping -c 1 GATEWAY`, a DNS lookup and a TCP connect for the troubleshooter | network-manager, Recommends: iputils-ping |
| `bluetooth` | `bluetoothctl show/devices [Paired]/info/power/--timeout 10 scan on/pair/trust/connect/disconnect/remove` with a NoInputNoOutput agent | Recommends: bluez |
| `hdmi` | Reads `/sys/class/drm/card*-{HDMI,DP,eDP,DVI}-*/{status,edid,modes}` (`CONTROL_DRM_ROOT` for tests) and `aplay -l`; lists the CEC devices from the last scan | alsa-utils |
| `cec` | `cec-client -l`; `cec-client -s -d 1` with one command on stdin: `scan`, `on 0`, `standby 0`, `as`, `standby f`, `volup`, `voldown`, `mute`, `tx 4F:86:AB:CD` (Set Stream Path); settings in `cec.json` | Recommends: cec-utils |
| `display` | `xset dpms force off` for standby; `xset dpms force on` and `xset s reset` on wake | Recommends: x11-xserver-utils |
| `photos` | Lists pictures in `~/Pictures`, `/media/$USER`, `/run/media/$USER` (and `CONTROL_MEDIA_ROOTS`), newest first, at most 200; the interface shows them through `/sys/file` | none |
| `guest` | Writes `$XDG_DATA_HOME/control-os/guest-session`; `scripts/lib/browser.sh` then uses `guest-profiles`; ending removes them (also at bridge start) | none |
| `sync` | Reads and writes `control-room-sync.json` in a folder inside the media folders or on a WebDAV server (GET/PUT with Basic auth); settings in `sync.json` (0600) | none |
| `backup` | Snapshots in `$XDG_DATA_HOME/control-os/backups/*.json` (0600, newest 10); USB copies `ControlRoomTVOS-backup-*.json` on `/media/$USER/*` | none |
| `updates` | GitHub releases API, https download with `.sha256` check into `$XDG_DATA_HOME/control-os/updates`; `sudo -n scripts/control-update.sh install <deb>` (`apt-get install --allow-downgrades`); `apt list --upgradable` | sudo, /etc/sudoers.d/control-os, group control-os |
| `storage` | `df -B1`, folder sizes, deletes Chromium cache folders inside the Control Room TV OS profiles, `~/.cache/thumbnails`, Trash, `~/Downloads`, older update packages | none |
| `files` | Lists, renames, copies, moves, makes folders in, and moves to the Trash (`~/.local/share/Trash`, freedesktop spec) only inside the media folders, Downloads, USB drives (`/media/$USER/*`), and shares under `/run/user/<uid>/gvfs`; drives and shares themselves are never changed; `gio mount -e <drive>` ejects | Recommends: libglib2.0-bin |
| `shares` | `avahi-browse -tpr _smb._tcp` / `_nfs._tcp` (discovery), `gio mount -l`, `gio mount [-a] smb://… \| nfs://…` with user, domain, password on stdin, `gio mount -u`, `gio list smb://host/`, `gio info` (local path), `showmount -e --no-headers` (NFS exports); saved shares in `shares.json`, remembered passwords only in `share-secrets.json` (0600, never in backups, Cloud Sync, or answers); saved shares reconnect when the bridge starts | Recommends: gvfs-backends, gvfs-fuse, libglib2.0-bin, avahi-utils, nfs-common |
| `game` | Game Mode: `xset s off`, `xset s noblank`, `xset -dpms`; `xrandr --query`, `xrandr --output O --mode M --rate R` (highest rate of the current mode, and back); `pgrep -x -u UID` / `pkill -x -u UID` for picom, compton, xcompmgr (restarted when Game Mode ends); state in `game.json` | Recommends: x11-xserver-utils, procps |
| `speech` | Screen reader voice: `espeak-ng -s RATE [-v VOICE] --stdin` with the text on stdin (one at a time), `espeak-ng --voices` | Recommends: espeak-ng |
| `dev` | Developer Mode (off by default, `dev.json`): `/proc` and `/sys/class/thermal` stats, the last 400 lines of `logs/*.log`, dev apps copied from a folder or `.zip` (50 MB, 2000 files at most, no paths outside the app) into `devapps/<id>/`; the bridge serves them at `GET /dev/<id>/…` only while Developer Mode is on, with `Content-Security-Policy: sandbox allow-scripts …` (opaque origin, so no `/sys` access) | none |
<!-- end system services -->

## 12. Testing checklist

Input

- [ ] `sudo evtest` shows a key event for every button, with a code below 248.
- [ ] System Info › Remote test shows the expected `key` and action for every button, including Home, Back, Menu, Info, color buttons, media buttons, and digits.
- [ ] Holding a direction repeats smoothly; holding OK does not repeat presses.
- [ ] Volume and media keys are not grabbed by another program.

Interface

- [ ] Arrows reach every control on Home, Apps, Live & Media, Inputs, Gaming, Settings, the App Store, and each installed app.
- [ ] Back closes panels in order and returns through screens; Back on Home stays on Home.
- [ ] Home returns to the start screen from: an open panel, Control Center, Search with text typed (remote Home), the player, a running game, Ambient full screen, an App Store page, and the uninstall dialog.
- [ ] Settings › Controllers & Remotes shows your remote's name and button labels, and no problems.
- [ ] Color buttons open the apps you configured; uninstalled ones open their App Store page.

TV session

- [ ] Auto-login starts the Control Room TV OS session; the screen does not blank.
- [ ] Each streaming app opens full screen; Netflix, Spotify, Prime Video, and Disney+ play protected video in Google Chrome.
- [ ] Home on the remote closes YouTube, Netflix, a Browser page, and the Terminal app's terminal, and returns to Control Room TV OS's start screen; `control-os-home --dry-run` lists only Control Room TV OS windows.
- [ ] With a keyboard connected, App Store › Terminal opens your terminal full screen; `exit` returns to Control Room TV OS. With `--no-terminal`, Terminal shows "No terminal on this device" and Control Shell works.
- [ ] Killing the interface browser restarts it; Control Center › Power › Exit Control Room TV OS logs out.
- [ ] `~/.local/share/control-os/logs/session.log` shows no errors.

Package

- [ ] `packaging/build-deb.sh` builds; `lintian dist/control-os_*.deb` shows only the documented override.
- [ ] Install, upgrade from the previous version, and remove all work; your config package's `/etc` files survive upgrades.
- [ ] `python3 -m unittest discover -s tests -v` passes.
