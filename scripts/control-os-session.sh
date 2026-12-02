#!/usr/bin/env bash
# Run Control OS full screen on a Linux device: a local web server for ui/, the launch bridge,
# and the interface in a kiosk browser window. Closing the window ends the session.
#
#   scripts/control-os-session.sh
#
# Environment:
#   CONTROL_UI_PORT         port for the interface (default 8000)
#   CONTROL_BRIDGE_PORT     port for the launch bridge (default 8787)
#   CONTROL_NO_BRIDGE       1 runs without the bridge; streaming apps then open in a browser window
#   CONTROL_BROWSER, CONTROL_BROWSER_FLAGS, CONTROL_LAUNCH_DRY_RUN   as in control-launch.sh
set -euo pipefail

here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(dirname -- "$here")
# shellcheck source-path=SCRIPTDIR source=lib/browser.sh
source "$here/lib/browser.sh"

ui_port=${CONTROL_UI_PORT:-8000}
bridge_port=${CONTROL_BRIDGE_PORT:-8787}
for port in "$ui_port" "$bridge_port"; do
  if ! [[ $port =~ ^[0-9]{2,5}$ ]] || (( port > 65535 )); then
    echo "control-os: invalid port '$port'" >&2
    exit 2
  fi
done

url="http://127.0.0.1:$ui_port/"
[[ ${CONTROL_NO_BRIDGE:-0} == 1 ]] || url+="?bridge=$bridge_port"

if ! find_browser; then
  # shellcheck disable=SC2034 # read by profile_dir
  if dry_run; then BROWSER_CMD=(chromium) BROWSER_KIND=chromium
  else echo "control-os: no Chromium or Google Chrome found" >&2; exit 1
  fi
fi
common_flags
profile=$(profile_dir control-os)
browser=("${BROWSER_CMD[@]}" "--user-data-dir=$profile" "${COMMON_FLAGS[@]}" --kiosk "--app=$url")
server=(python3 -m http.server "$ui_port" --bind 127.0.0.1 --directory "$root/ui")
bridge=(python3 "$here/launch-bridge.py" --port "$bridge_port")

if dry_run; then
  print_command "${server[@]}"
  [[ ${CONTROL_NO_BRIDGE:-0} == 1 ]] || print_command "${bridge[@]}"
  print_command "${browser[@]}"
  exit 0
fi

pids=()
cleanup() {
  local pid
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
}
trap cleanup EXIT
trap 'exit 130' INT TERM

"${server[@]}" >/dev/null 2>&1 &
pids+=("$!")
if [[ ${CONTROL_NO_BRIDGE:-0} != 1 ]]; then
  "${bridge[@]}" &
  pids+=("$!")
fi

# Wait up to five seconds for the interface to answer.
for _ in $(seq 50); do
  if python3 -c 'import sys, urllib.request; urllib.request.urlopen(sys.argv[1], timeout=0.5)' "http://127.0.0.1:$ui_port/" 2>/dev/null; then
    break
  fi
  sleep 0.1
done

mkdir -p -- "$profile"
"${browser[@]}"
