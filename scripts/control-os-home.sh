#!/usr/bin/env bash
# The Control Room TV OS Home button for the TV session. The window manager runs this when Home,
# XF86HomePage (a remote's Home button), or Super+H is pressed, even while YouTube, Netflix, a
# Browser page, or the Terminal app is on screen (see system/openbox/rc.xml).
#
#   control-os-home [--dry-run] [--no-close] [--no-raise]
#
# It tells the launch bridge that Home was pressed (POST /home), closes the streaming, Browser,
# and Terminal windows Control Room TV OS opened, brings the Control Room TV OS window to the front, and presses
# F1 in it, which the interface maps to Home. Only windows that control-launch.sh,
# control-browse.sh, and control-terminal.sh recorded in ~/.local/share/control-os/run/ are closed,
# and only when the recorded process still runs with the recorded browser profile (or, for the
# Terminal app, as the control-os-terminal shell), so a reused pid, your everyday browser, or
# another terminal is never touched.
#
# wmctrl or xdotool raise the Control Room TV OS window; xdotool also presses F1. Without them the windows
# still close and the window manager shows Control Room TV OS again.
#
# Options:
#   --dry-run    print what would happen and change nothing (also CONTROL_HOME_DRY_RUN=1)
#   --no-close   leave app windows open; only bring Control Room TV OS to the front
#   --no-raise   close app windows only
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
# shellcheck source-path=SCRIPTDIR source=lib/browser.sh
source "$here/lib/browser.sh"

dry=${CONTROL_HOME_DRY_RUN:-0}
close=1 raise=1
while (($#)); do
  case $1 in
    --dry-run) dry=1 ;;
    --no-close) close=0 ;;
    --no-raise) raise=0 ;;
    -h | --help) sed -n '2,/^set -euo/{/^set -euo/d;s/^# \{0,1\}//;p}' -- "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "control-os-home: unknown option '$1' (try --help)" >&2; exit 2 ;;
  esac
  shift
done

run=$(run_dir)
say() { printf 'control-os-home: %s\n' "$*"; }
is_dry() { [[ $dry == 1 ]]; }

# 1. Tell the interface, through the bridge, so it goes Home when it gets focus back.
notify_bridge() {
  local port
  [[ -r $run/bridge.port ]] || { say "bridge: not running"; return 0; }
  port=$(tr -dc '0-9' <"$run/bridge.port")
  if [[ ! $port =~ ^[0-9]{2,5}$ ]] || ((port > 65535)); then
    say "bridge: invalid port file"
    return 0
  fi
  if is_dry; then say "bridge: POST http://127.0.0.1:$port/home"; return 0; fi
  python3 - "$port" <<'PY' >/dev/null 2>&1 || say "bridge: no answer on port $port"
import sys, urllib.request
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
request = urllib.request.Request(f"http://127.0.0.1:{sys.argv[1]}/home", data=b"{}", method="POST",
                                 headers={"Content-Type": "application/json"})
opener.open(request, timeout=1).close()
PY
}

# command_line <pid>: the process's arguments separated by spaces, or nothing when it is gone.
command_line() {
  if [[ -r /proc/$1/cmdline ]]; then tr '\0' ' ' <"/proc/$1/cmdline" 2>/dev/null || true
  else ps -o args= -p "$1" 2>/dev/null || true
  fi
}

# 2. Close the windows Control Room TV OS started.
close_windows() {
  local file name pid profile args needle signal _ closed=()
  shopt -s nullglob
  for file in "$run"/*.pid; do
    name=$(basename -- "$file" .pid)
    pid='' profile=''
    read -r pid profile <"$file" || true
    if [[ ! $pid =~ ^[0-9]+$ || -z $profile ]]; then
      say "skip: $name (unreadable record)"
      is_dry || rm -f -- "$file"
      continue
    fi
    args=$(command_line "$pid")
    # Browser windows are recognized by their profile; the Terminal app's shell by its name
    # (a "match:<name>" record, written by control-terminal.sh).
    if [[ $profile == match:* ]]; then needle=${profile#match:} signal=HUP
    else needle="--user-data-dir=$profile" signal=TERM
    fi
    if [[ -z $args || -z $needle || $args != *"$needle"* ]]; then
      say "stale: $name pid $pid"
      is_dry || rm -f -- "$file"
      continue
    fi
    if is_dry; then
      say "close: $name pid $pid"
      continue
    fi
    # The launch bridge starts each app in its own session, so the pid is also the process group.
    # A shell ignores TERM, so the Terminal app's shell gets HUP, as if its window closed.
    kill "-$signal" -- "-$pid" 2>/dev/null || kill "-$signal" "$pid" 2>/dev/null || true
    closed+=("$pid")
    rm -f -- "$file"
    say "close: $name pid $pid"
  done
  shopt -u nullglob
  ((${#closed[@]})) || return 0
  # Give the browsers two seconds to close, then stop whatever is left.
  for _ in $(seq 20); do
    local alive=0
    for pid in "${closed[@]}"; do kill -0 "$pid" 2>/dev/null && alive=1; done
    ((alive)) || return 0
    sleep 0.1
  done
  for pid in "${closed[@]}"; do kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true; done
}

# 3. Bring the Control Room TV OS window (browser class control-os) to the front and press Home in it.
raise_window() {
  if command -v wmctrl >/dev/null 2>&1; then
    if is_dry; then say "raise: wmctrl -x -a control-os"
    else wmctrl -x -a control-os 2>/dev/null || say "raise: no Control Room TV OS window"
    fi
  elif command -v xdotool >/dev/null 2>&1; then
    if is_dry; then say "raise: xdotool search --class control-os windowactivate"
    else
      local window
      window=$(xdotool search --class '^control-os$' 2>/dev/null | head -n 1 || true)
      if [[ -n $window ]]; then xdotool windowactivate --sync "$window" 2>/dev/null || true; fi
    fi
  else
    say "raise: wmctrl and xdotool are not installed; the window manager shows Control Room TV OS when the apps close"
  fi
  command -v xdotool >/dev/null 2>&1 || return 0
  if is_dry; then say "key: F1 to the Control Room TV OS window"; return 0; fi
  # Only when Control Room TV OS really is in front, so the key never lands in another window.
  local class
  class=$(xdotool getactivewindow getwindowclassname 2>/dev/null || true)
  if [[ ${class,,} == *control-os* ]]; then xdotool key --clearmodifiers F1 2>/dev/null || true; fi
}

notify_bridge
((close)) && close_windows
((raise)) && [[ -n ${DISPLAY:-} || $dry == 1 ]] && raise_window
exit 0
