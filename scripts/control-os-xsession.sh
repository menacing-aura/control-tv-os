#!/usr/bin/env bash
# Control OS as a full TV login session. The display manager (LightDM on Linux Mint) starts this
# through /usr/share/xsessions/control-os.desktop.
#
# It keeps the screen awake, starts a small window manager when one is installed (so streaming app
# windows get keyboard focus), and runs the interface full screen. The browser restarts if it
# crashes. Closing Control OS logs out and returns to the login screen:
#   Control Center (Q or F2) > Power > Exit Control OS, or Ctrl+Shift+Q.
#
# Environment:
#   CONTROL_WM   window manager command to start, or "none" (default: the first of openbox,
#                matchbox-window-manager, xfwm4, marco, metacity that is installed)
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)

if [[ -n ${DISPLAY:-} ]] && command -v xset >/dev/null 2>&1; then
  xset s off s noblank -dpms 2>/dev/null || true
fi

wm=${CONTROL_WM:-}
if [[ -z $wm ]]; then
  for candidate in openbox matchbox-window-manager xfwm4 marco metacity; do
    if command -v "$candidate" >/dev/null 2>&1; then wm=$candidate; break; fi
  done
fi
if [[ -n $wm && $wm != none ]]; then
  read -r -a wm_cmd <<<"$wm"
  "${wm_cmd[@]}" >/dev/null 2>&1 &
fi

exec "$here/control-os-session.sh" --session "$@"
