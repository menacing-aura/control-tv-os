#!/usr/bin/env bash
# Control Room TV OS as a full TV login session. The display manager (LightDM on Linux Mint) starts this
# through /usr/share/xsessions/control-os.desktop.
#
# It keeps the screen awake, starts a small window manager when one is installed (so streaming app
# windows get keyboard focus), and runs the interface full screen. The browser restarts if it
# crashes. Closing Control Room TV OS logs out and returns to the login screen:
#   Control Center (Q or F2) > Power > Exit Control Room TV OS, or Ctrl+Shift+Q.
#
# With openbox, the session uses Control Room TV OS's own openbox configuration (system/openbox/rc.xml),
# which makes Home, the remote's Home button (XF86HomePage), and Super+H run control-os-home from
# any window, so Home also works while YouTube, Netflix, or a Browser page is on screen.
#
# Environment:
#   CONTROL_WM              window manager command to start, or "none" (default: the first of openbox,
#                           matchbox-window-manager, xfwm4, marco, metacity that is installed)
#   CONTROL_OPENBOX_CONFIG  openbox configuration to use (default: system/openbox/rc.xml in this
#                           installation, or /etc/control-os/openbox/rc.xml when that exists)
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
root=$(dirname -- "$here")
# The openbox key bindings run control-os-home through this variable.
export CONTROL_OS_ROOT=$root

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
  if [[ ${wm_cmd[0]} == openbox && ${#wm_cmd[@]} -eq 1 ]]; then
    config=${CONTROL_OPENBOX_CONFIG:-}
    if [[ -z $config ]]; then
      if [[ -f /etc/control-os/openbox/rc.xml ]]; then config=/etc/control-os/openbox/rc.xml
      else config=$root/system/openbox/rc.xml
      fi
    fi
    [[ -f $config ]] && wm_cmd+=(--config-file "$config")
  fi
  if [[ ${CONTROL_LAUNCH_DRY_RUN:-0} == 1 ]]; then
    printf '%q ' "${wm_cmd[@]}"
    printf '\n'
  else
    "${wm_cmd[@]}" >/dev/null 2>&1 &
  fi
fi

exec "$here/control-os-session.sh" --session "$@"
