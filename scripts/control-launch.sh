#!/usr/bin/env bash
# Start a Control OS streaming app full screen in Chromium or Google Chrome.
#
#   scripts/control-launch.sh <app-id>        e.g. store-youtube, store-netflix
#
# Only apps listed in configs/apps.json can be started.
# Environment:
#   CONTROL_BROWSER         browser to use instead of detection (a Chromium-based browser)
#   CONTROL_BROWSER_FLAGS   extra browser flags, separated by spaces (e.g. --ozone-platform=wayland)
#   CONTROL_APPS_CONFIG     path to an alternative apps.json
#   CONTROL_CURSOR          0 leaves out the remote cursor extension (extensions/remote-cursor)
#   CONTROL_LAUNCH_DRY_RUN  1 prints the browser command instead of starting it
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
root=$(dirname -- "$here")
config=${CONTROL_APPS_CONFIG:-$root/configs/apps.json}
# shellcheck source-path=SCRIPTDIR source=lib/browser.sh
source "$here/lib/browser.sh"

die() { echo "control-launch: $1" >&2; exit "${2:-1}"; }

id=${1:-}
[[ $id =~ ^[a-z0-9][a-z0-9-]{0,63}$ ]] || die "usage: control-launch.sh <app-id>" 2
command -v python3 >/dev/null 2>&1 || die "python3 is required to read $config"

# Read and validate the app entry. Fields come back NUL-separated: url, mode, user agent, drm.
fields=()
while IFS= read -r -d '' field; do fields+=("$field"); done < <(python3 - "$config" "$id" <<'PY'
import json, sys
from urllib.parse import urlsplit

path, app_id = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as handle:
    app = json.load(handle).get("apps", {}).get(app_id)
if not isinstance(app, dict):
    sys.exit(3)
url = str(app.get("url", ""))
parts = urlsplit(url)
mode = str(app.get("mode", "kiosk"))
agent = str(app.get("userAgent", ""))
if parts.scheme != "https" or not parts.hostname or mode not in ("kiosk", "app"):
    sys.exit(4)
if any(ch in url + agent for ch in "\0\r\n"):
    sys.exit(4)
sys.stdout.write("\0".join([url, mode, agent, "drm" if app.get("drm") else ""]) + "\0")
PY
)
[[ ${#fields[@]} -eq 4 ]] || die "'$id' is not an allowed app in $config" 3
url=${fields[0]} mode=${fields[1]} agent=${fields[2]} drm=${fields[3]}

if ! find_browser "$drm"; then
  if dry_run; then BROWSER_CMD=(chromium) BROWSER_KIND=chromium
  else die "no Chromium or Google Chrome found (tried chromium, chromium-browser, google-chrome, flatpak org.chromium.Chromium)"
  fi
fi
if [[ $drm == drm && $BROWSER_KIND != chrome ]]; then
  echo "control-launch: $id needs Widevine DRM; Google Chrome includes it, Chromium may not play protected video" >&2
fi

common_flags
cursor_flags "$root"
profile=$(profile_dir "$id")
cmd=("${BROWSER_CMD[@]}" "--user-data-dir=$profile" "${COMMON_FLAGS[@]}" "$(features_flag)" "${CURSOR_FLAGS[@]}")
[[ -n $agent ]] && cmd+=("--user-agent=$agent")
if [[ $mode == kiosk ]]; then cmd+=(--kiosk "--app=$url")
else cmd+=(--start-fullscreen "--app=$url")
fi

if dry_run; then
  print_command "${cmd[@]}"
  exit 0
fi
mkdir -p -- "$profile"
clean_exit "$profile"
# exec keeps this pid, so the record points at the browser (scripts/control-os-home.sh closes it).
record_window "$id" "$profile"
exec "${cmd[@]}"
