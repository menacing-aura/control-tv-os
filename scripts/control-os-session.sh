#!/usr/bin/env bash
# Run Control Room TV OS on a Linux device: a local web server for ui/, the launch bridge, and the
# interface in a full-screen kiosk browser window. Closing the window ends the session.
#
#   scripts/control-os-session.sh [--windowed] [--session] [--no-browser]
#
# Works the same from a repository checkout and from an installed copy (/usr/share/control-os);
# the package's /usr/bin/control-os runs this script. Per-user state (browser profiles, logs)
# lives in ${XDG_DATA_HOME:-~/.local/share}/control-os and is never written next to this script.
#
# Options:
#   --windowed     open the interface in a normal app window instead of kiosk full screen
#   --session      login-session mode: restart the browser when it crashes, end when it is closed
#   --no-browser   start the server and bridge only, print the address, and wait (also CONTROL_NO_BROWSER=1)
#   --version      print the version
#
# Environment:
#   CONTROL_UI_PORT         port for the interface (default 8000; the next free port is used when it is busy)
#   CONTROL_BRIDGE_PORT     port for the launch bridge (default 8787; same fallback)
#   CONTROL_NO_BRIDGE       1 runs without the bridge; streaming apps then open in a browser window
#   CONTROL_KEYMAP          a keymap.json to use instead of /etc/control-os/keymap.json (docs/OEM-INTEGRATION.md)
#   CONTROL_BROWSER, CONTROL_BROWSER_FLAGS, CONTROL_LAUNCH_DRY_RUN   as in control-launch.sh
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
root=$(dirname -- "$here")
# shellcheck source-path=SCRIPTDIR source=lib/browser.sh
source "$here/lib/browser.sh"

version=$(cat -- "$root/VERSION" 2>/dev/null || echo unknown)
windowed=0 session=0 no_browser=${CONTROL_NO_BROWSER:-0}

usage() {
  sed -n '2,/^set -euo/{/^set -euo/d;s/^# \{0,1\}//;p}' -- "${BASH_SOURCE[0]}"
}

# Tell the user about a fatal problem, also on screen when there is no terminal (app menu, login session).
fail() {
  echo "control-os: $1" >&2
  if [[ ! -t 2 && -n ${DISPLAY:-}${WAYLAND_DISPLAY:-} ]]; then
    if command -v notify-send >/dev/null 2>&1; then notify-send -i control-os "Control Room TV OS" "$1" 2>/dev/null || true
    elif command -v zenity >/dev/null 2>&1; then zenity --error --title="Control Room TV OS" --text="$1" 2>/dev/null || true
    fi
  fi
  exit "${2:-1}"
}

while (($#)); do
  case $1 in
    --windowed) windowed=1 ;;
    --session) session=1 ;;
    --no-browser) no_browser=1 ;;
    --version) echo "control-os $version"; exit 0 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "control-os: unknown option '$1' (try --help)" >&2; exit 2 ;;
  esac
  shift
done

use_bridge=1
[[ ${CONTROL_NO_BRIDGE:-0} == 1 ]] && use_bridge=0

# pick_port <preferred> <explicit:0|1> [exclude]
# Prints the preferred port when it is free. A default port that is busy falls back to the next free
# one of the following 20, then to any free port; a port the user chose must be free.
pick_port() {
  python3 - "$@" <<'PY'
import socket, sys

preferred, explicit = int(sys.argv[1]), sys.argv[2] == "1"
exclude = {int(p) for p in sys.argv[3:]}

def free(port):
    if port in exclude:
        return False
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        # Match http.server, which reuses ports left in TIME_WAIT by the previous session.
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            return False
    return True

candidates = [preferred] if explicit else [preferred + i for i in range(21) if preferred + i <= 65535]
for port in candidates:
    if free(port):
        print(port)
        sys.exit(0)
if explicit:
    sys.exit(1)
while True:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    if port not in exclude:
        print(port)
        break
PY
}

valid_port() { [[ $1 =~ ^[0-9]{2,5}$ ]] && (($1 <= 65535)); }

ui_port=${CONTROL_UI_PORT:-8000}
bridge_port=${CONTROL_BRIDGE_PORT:-8787}
for port in "$ui_port" "$bridge_port"; do
  valid_port "$port" || fail "invalid port '$port'" 2
done
command -v python3 >/dev/null 2>&1 || fail "python3 is required"
[[ -f $root/ui/index.html ]] || fail "interface not found in $root/ui"

if [[ $no_browser != 1 ]] && ! find_browser ""; then
  # shellcheck disable=SC2034 # read by profile_dir
  if dry_run; then BROWSER_CMD=(chromium) BROWSER_KIND=chromium
  else fail "no Chromium or Google Chrome found. Install Google Chrome or Chromium (sudo apt install chromium) and try again."
  fi
fi

state=$(data_dir)
logs=$state/logs

if ! dry_run; then
  mkdir -p -- "$logs"
  # One Control Room TV OS per user: the interface keeps its data per address, so a second copy on other
  # ports would look empty. flock comes with util-linux; skip the check where it is missing.
  if command -v flock >/dev/null 2>&1; then
    exec {lock_fd}>"$state/session.lock"
    flock -n "$lock_fd" || fail "Control Room TV OS is already running"
  fi
  explicit_ui=0 explicit_bridge=0
  [[ -n ${CONTROL_UI_PORT:-} ]] && explicit_ui=1
  [[ -n ${CONTROL_BRIDGE_PORT:-} ]] && explicit_bridge=1
  picked=$(pick_port "$ui_port" "$explicit_ui") || fail "port $ui_port is already in use (CONTROL_UI_PORT)"
  ui_port=$picked
  if ((use_bridge)); then
    picked=$(pick_port "$bridge_port" "$explicit_bridge" "$ui_port") \
      || fail "port $bridge_port is already in use (CONTROL_BRIDGE_PORT)"
    bridge_port=$picked
  fi
fi

url="http://127.0.0.1:$ui_port/"
((use_bridge)) && url+="?bridge=$bridge_port"
# A TV maker's keymap (docs/OEM-INTEGRATION.md): the interface asks the bridge for it at GET /keymap.
((use_bridge)) && keymap_file "$root" >/dev/null && url+="&keymap=1"

server=(python3 -m http.server "$ui_port" --bind 127.0.0.1 --directory "$root/ui")
bridge=(python3 "$here/launch-bridge.py" --port "$bridge_port")
# The bridge may end this session (Control Center › Power › Exit Control Room TV OS) by signalling this script.
bridge+=(--allow-exit)

browser=()
if [[ $no_browser != 1 ]]; then
  common_flags
  profile=$(profile_dir control-os)
  browser=("${BROWSER_CMD[@]}" "--user-data-dir=$profile" "${COMMON_FLAGS[@]}" "$(features_flag)" --class=control-os)
  if ((windowed)); then browser+=(--start-maximized "--app=$url")
  else browser+=(--kiosk "--app=$url")
  fi
fi

if dry_run; then
  print_command "${server[@]}"
  ((use_bridge)) && print_command "${bridge[@]}"
  ((${#browser[@]})) && print_command "${browser[@]}"
  exit 0
fi

log=$logs/session.log
[[ -f $log ]] && mv -f -- "$log" "$log.old"
: >"$log"
exec 3>>"$log"

run=$(run_dir)
pids=()
browser_pid=
exit_status=0

# spawn <command...>: start a child in its own process group, so stopping it also stops the
# processes it starts (browser helpers, snap and flatpak wrappers). Sets SPAWNED to its pid.
spawn() {
  if command -v setsid >/dev/null 2>&1; then setsid "$@" >&3 2>&1 &
  else "$@" >&3 2>&1 &
  fi
  SPAWNED=$!
}
# shellcheck disable=SC2317 # called from cleanup, which runs from a trap
signal_child() { kill "-$1" -- "-$2" 2>/dev/null || kill "-$1" "$2" 2>/dev/null || true; }

# Stop every child: ask politely, then force after three seconds.
# shellcheck disable=SC2317 # runs from the EXIT trap
cleanup() {
  local pid _
  trap - EXIT INT TERM HUP USR1
  [[ -n $browser_pid ]] && pids+=("$browser_pid")
  for pid in "${pids[@]}"; do signal_child TERM "$pid"; done
  for _ in $(seq 30); do
    local alive=0
    for pid in "${pids[@]}"; do kill -0 "$pid" 2>/dev/null && alive=1; done
    ((alive)) || break
    sleep 0.1
  done
  for pid in "${pids[@]}"; do signal_child KILL "$pid"; done
  wait 2>/dev/null || true
  rm -f -- "$run/bridge.port"
  echo "control-os: stopped" >&3
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
trap 'echo "control-os: exit requested from the interface" >&3; exit 0' USR1

echo "control-os $version: starting $(date '+%F %T')" >&3
spawn "${server[@]}"
pids+=("$SPAWNED")
if ((use_bridge)); then
  spawn "${bridge[@]}"
  pids+=("$SPAWNED")
  # control-os-home (the Home hotkey) finds the bridge here.
  mkdir -p -- "$run"
  printf '%s\n' "$bridge_port" >"$run/bridge.port"
fi

# Wait up to five seconds for the interface (and the bridge) to answer.
ready() {
  python3 - "$@" <<'PY' 2>/dev/null
import sys, urllib.request
# Talk to 127.0.0.1 directly, even when http_proxy is set.
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
for url in sys.argv[1:]:
    opener.open(url, timeout=0.5).close()
PY
}
checks=("http://127.0.0.1:$ui_port/")
((use_bridge)) && checks+=("http://127.0.0.1:$bridge_port/health")
up=0
for _ in $(seq 50); do
  if ready "${checks[@]}"; then up=1; break; fi
  for pid in "${pids[@]}"; do kill -0 "$pid" 2>/dev/null || fail "a Control Room TV OS service stopped while starting; see $log"; done
  sleep 0.1
done
((up)) || fail "Control Room TV OS did not start within five seconds; see $log"
echo "control-os: interface $url" >&3

if [[ $no_browser == 1 ]]; then
  echo "control-os $version: interface at $url (Ctrl+C to stop; log $log)"
  # Stay until a signal arrives or a service stops.
  while true; do
    for pid in "${pids[@]}"; do kill -0 "$pid" 2>/dev/null || fail "a Control Room TV OS service stopped; see $log"; done
    sleep 1 &
    wait $! || true
  done
fi

mkdir -p -- "$profile"
crashes=()
while true; do
  clean_exit "$profile"
  spawn "${browser[@]}"
  browser_pid=$SPAWNED
  status=0
  wait "$browser_pid" || status=$?
  browser_pid=
  echo "control-os: browser exited with status $status" >&3
  # Closing the window (Ctrl+Shift+Q, Ctrl+W, or Alt+F4) exits with 0 and ends the session.
  if ((status == 0 || session == 0)); then
    exit_status=$status
    break
  fi
  # In a login session, restart after a crash, but give up after five crashes in a minute.
  now=$(date +%s)
  recent=()
  for t in "${crashes[@]}" "$now"; do ((now - t < 60)) && recent+=("$t"); done
  crashes=("${recent[@]}")
  if ((${#crashes[@]} >= 5)); then
    echo "control-os: the browser crashed five times in a minute; ending the session" >&3
    exit_status=$status
    break
  fi
  sleep 1
done
exit "$exit_status"
