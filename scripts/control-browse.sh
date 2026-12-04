#!/usr/bin/env bash
# Open a web page full screen in Chromium or Google Chrome, as the Control OS Browser app.
#
#   scripts/control-browse.sh <http(s)-url>
#
# Only http and https addresses are accepted. The browser runs with its own profile
# (~/.local/share/control-os/profiles/browser), so sign-ins stay separate from your
# everyday browser and from the streaming apps.
# Environment:
#   CONTROL_BROWSER         browser to use instead of detection (a Chromium-based browser)
#   CONTROL_BROWSER_FLAGS   extra browser flags, separated by spaces (e.g. --ozone-platform=wayland)
#   CONTROL_BROWSE_MODE     app (default: full-screen app window, no browser toolbar)
#                           window (full-screen ordinary window with tabs and an address bar; F11 leaves full screen)
#   CONTROL_CURSOR          0 leaves out the remote cursor extension (extensions/remote-cursor)
#   CONTROL_LAUNCH_DRY_RUN  1 prints the browser command instead of starting it
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
# shellcheck source-path=SCRIPTDIR source=lib/browser.sh
source "$here/lib/browser.sh"

die() { echo "control-browse: $1" >&2; exit "${2:-1}"; }

[[ $# -eq 1 ]] || die "usage: control-browse.sh <http(s)-url>" 2
command -v python3 >/dev/null 2>&1 || die "python3 is required"

# Validate and normalize the address with the same rules as the launch bridge.
url=$(python3 - "$1" <<'PY'
import sys
from urllib.parse import urlsplit, urlunsplit

raw = sys.argv[1]
if len(raw) > 2048 or any(ord(ch) < 33 or ord(ch) == 127 or ch == "\\" for ch in raw):
    sys.exit(4)
try:
    parts = urlsplit(raw)
    port = parts.port
except ValueError:
    sys.exit(4)
if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
    sys.exit(4)
sys.stdout.write(urlunsplit(parts))
PY
) || die "only http and https addresses can be opened" 3
case $url in http://* | https://*) ;; *) die "only http and https addresses can be opened" 3 ;; esac

mode=${CONTROL_BROWSE_MODE:-app}
[[ $mode == app || $mode == window ]] || die "CONTROL_BROWSE_MODE must be app or window" 2

if ! find_browser ""; then
  if dry_run; then BROWSER_CMD=(chromium) BROWSER_KIND=chromium
  else die "no Chromium or Google Chrome found (tried chromium, chromium-browser, google-chrome, flatpak org.chromium.Chromium)"
  fi
fi

common_flags
cursor_flags "$(dirname -- "$here")"
profile=$(profile_dir browser)
cmd=("${BROWSER_CMD[@]}" "--user-data-dir=$profile" "${COMMON_FLAGS[@]}" "$(features_flag)" "${CURSOR_FLAGS[@]}" --start-fullscreen)
if [[ $mode == app ]]; then cmd+=("--app=$url")
else cmd+=(--new-window "$url")
fi

if dry_run; then
  print_command "${cmd[@]}"
  exit 0
fi
mkdir -p -- "$profile"
clean_exit "$profile"
# exec keeps this pid, so the record points at the browser (scripts/control-os-home.sh closes it).
record_window browser "$profile"
exec "${cmd[@]}"
