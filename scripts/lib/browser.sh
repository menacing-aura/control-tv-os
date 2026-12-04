# shellcheck shell=bash disable=SC2034 # BROWSER_CMD, BROWSER_KIND, COMMON_FLAGS, DISABLED_FEATURES are read by the calling script
# Shared helpers for the Control OS launch scripts. Source this file; it defines functions only.

# find_browser [drm]
# Sets BROWSER_CMD (array) and BROWSER_KIND (chrome | chromium | snap-chromium | flatpak-chromium | custom).
# Ubuntu's chromium and chromium-browser are snap launchers; Linux Mint ships a real chromium deb.
# CONTROL_BROWSER overrides detection with the path or name of a Chromium-based browser.
# With "drm", Google Chrome is preferred because it ships Widevine.
find_browser() {
  local want_drm=${1:-}
  local name
  local -a chrome=(google-chrome-stable google-chrome)
  local -a chromium=(chromium chromium-browser)
  local -a order

  BROWSER_CMD=()
  BROWSER_KIND=
  if [[ -n ${CONTROL_BROWSER:-} ]]; then
    if command -v -- "$CONTROL_BROWSER" >/dev/null 2>&1; then
      BROWSER_CMD=("$CONTROL_BROWSER")
      BROWSER_KIND=custom
      return 0
    fi
    echo "control-os: CONTROL_BROWSER '$CONTROL_BROWSER' was not found" >&2
    return 1
  fi

  if [[ $want_drm == drm ]]; then order=("${chrome[@]}" "${chromium[@]}")
  else order=("${chromium[@]}" "${chrome[@]}")
  fi
  for name in "${order[@]}"; do
    if command -v -- "$name" >/dev/null 2>&1; then
      BROWSER_CMD=("$name")
      case $name in
        google-chrome*) BROWSER_KIND=chrome ;;
        *) if is_snap_command "$name"; then BROWSER_KIND=snap-chromium; else BROWSER_KIND=chromium; fi ;;
      esac
      return 0
    fi
  done
  if command -v flatpak >/dev/null 2>&1 && flatpak info org.chromium.Chromium >/dev/null 2>&1; then
    BROWSER_CMD=(flatpak run org.chromium.Chromium)
    BROWSER_KIND=flatpak-chromium
    return 0
  fi
  return 1
}

# is_snap_command <name>: true when the command is a snap, or a wrapper script that starts one
# (Ubuntu's /usr/bin/chromium-browser). Snaps cannot write hidden folders in the home directory.
is_snap_command() {
  local path real
  path=$(command -v -- "$1" 2>/dev/null) || return 1
  real=$(readlink -f -- "$path" 2>/dev/null || printf '%s' "$path")
  [[ $path == /snap/* || $real == /snap/* || $real == */snap ]] && return 0
  [[ -f $real && $(head -c 2 -- "$real" 2>/dev/null) == '#!' ]] && grep -q '/snap/bin/' -- "$real" 2>/dev/null
}

# data_dir: per-user state (browser profiles, logs). Never inside the installation.
data_dir() {
  printf '%s/control-os\n' "${XDG_DATA_HOME:-$HOME/.local/share}"
}

# profile_dir <name>
# Prints a persistent browser profile directory, so each app keeps its own sign-in.
# Flatpak and snap Chromium can always write inside their own data directories.
profile_dir() {
  local base
  case $BROWSER_KIND in
    flatpak-chromium) base="$HOME/.var/app/org.chromium.Chromium/data/control-os/profiles" ;;
    snap-chromium) base="$HOME/snap/chromium/common/control-os/profiles" ;;
    *) base="$(data_dir)/profiles" ;;
  esac
  # 0.8.4 Guest Mode: during a guest session apps get separate profiles that are deleted when it ends.
  [[ -f "$(data_dir)/guest-session" ]] && base="${base%/profiles}/guest-profiles"
  printf '%s/%s\n' "$base" "$1"
}

# Flags shared by every full-screen window Control OS starts.
# The browser's own prompts (first run, default browser, "Restore pages?", Translate, the search engine
# choice screen) never belong on a TV. The managed policy installed at
# /etc/chromium/policies/managed/control-os.json (configs/chromium-policy.json) turns off the rest:
# "Save password?", autofill, sign-in, and sync. DISABLED_FEATURES is joined into one
# --disable-features flag by features_flag, because Chromium only reads the last such flag.
common_flags() {
  COMMON_FLAGS=(
    --no-first-run
    --no-default-browser-check
    --noerrdialogs
    --disable-session-crashed-bubble
    --hide-crash-restore-bubble
    --disable-infobars
    --disable-search-engine-choice-screen
    --autoplay-policy=no-user-gesture-required
    --check-for-update-interval=31536000
  )
  DISABLED_FEATURES=(Translate TranslateUI)
  if [[ -n ${CONTROL_BROWSER_FLAGS:-} ]]; then
    local -a extra
    read -r -a extra <<<"$CONTROL_BROWSER_FLAGS"
    COMMON_FLAGS+=("${extra[@]}")
  fi
}

# features_flag: prints the single --disable-features flag for DISABLED_FEATURES (common_flags and
# cursor_flags fill it).
features_flag() {
  local IFS=,
  printf -- '--disable-features=%s\n' "${DISABLED_FEATURES[*]}"
}

# clean_exit <profile>: mark the last run of this profile as a clean exit, so a power cut or a crash
# never brings up "Chromium didn't shut down correctly. Restore pages?" on the next start.
clean_exit() {
  local prefs=$1/Default/Preferences
  [[ -f $prefs ]] || return 0
  sed -i -e 's/"exited_cleanly":[[:space:]]*false/"exited_cleanly":true/g' \
    -e 's/"exit_type":[[:space:]]*"[A-Za-z]*"/"exit_type":"Normal"/g' -- "$prefs" 2>/dev/null || true
}

# dry_run: true when CONTROL_LAUNCH_DRY_RUN=1, in which case scripts print commands instead of running them.
dry_run() { [[ ${CONTROL_LAUNCH_DRY_RUN:-0} == 1 ]]; }

print_command() {
  printf '%q ' "$@"
  printf '\n'
}

# run_dir: per-user runtime state shared by the session, the launch scripts, and control-os-home.
# It holds <name>.pid files for the app windows Control OS started and bridge.port for the bridge.
run_dir() {
  printf '%s/run\n' "$(data_dir)"
}

# record_window <name> <profile>
# Records the calling script's pid (which becomes the browser's pid after exec) and its profile, so
# control-os-home can close the windows Control OS opened, and only those.
record_window() {
  local dir
  dir=$(run_dir)
  mkdir -p -- "$dir" 2>/dev/null || return 0
  printf '%s %s\n' "$$" "$2" >"$dir/$1.pid" 2>/dev/null || true
}

# keymap_file <root>: the first keymap override that exists, in the order the launch bridge reads them:
# $CONTROL_KEYMAP, /etc/control-os/keymap.json, ~/.config/control-os/keymap.json, <root>/configs/keymap.json.
keymap_file() {
  local candidate
  for candidate in "${CONTROL_KEYMAP:-}" /etc/control-os/keymap.json \
    "${XDG_CONFIG_HOME:-$HOME/.config}/control-os/keymap.json" "$1/configs/keymap.json"; do
    if [[ -n $candidate && -f $candidate && -r $candidate ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

# cursor_flags <root>
# Sets CURSOR_FLAGS to load the remote cursor extension (extensions/remote-cursor) into the window:
# arrows move a pointer, OK clicks, holding OK switches to Scroll mode, Menu or C turns it off.
# The extension is copied beside the browser profiles (snap and flatpak Chromium cannot read
# /usr/share), with a config.js written from Settings › Remote (<data_dir>/cursor.json, saved by the
# launch bridge). CONTROL_CURSOR=0, or the cursor turned off in Settings › Remote, leaves it out.
# Google Chrome 137 and later ignore --load-extension unless the DisableLoadExtensionCommandLineSwitch
# feature is turned off, so it joins DISABLED_FEATURES (call common_flags first); Chromium honours
# --load-extension as is.
cursor_flags() {
  local root=$1 source dest prefs config
  CURSOR_FLAGS=()
  [[ ${CONTROL_CURSOR:-1} == 0 ]] && return 0
  source="$root/extensions/remote-cursor"
  [[ -f $source/manifest.json && -f $source/cursor.js ]] || return 0
  prefs="$(data_dir)/cursor.json"
  config=$(python3 - "$prefs" <<'PY'
import json, sys
try:
    with open(sys.argv[1], encoding="utf-8") as handle:
        saved = json.load(handle)
except (OSError, ValueError):
    saved = {}
if not isinstance(saved, dict):
    saved = {}
hold = saved.get("hold")
values = {
    "enabled": saved.get("enabled") is not False,
    "speed": saved.get("speed") if saved.get("speed") in ("slow", "normal", "fast") else "normal",
    "hold": hold if isinstance(hold, int) and not isinstance(hold, bool) and 300 <= hold <= 1500 else 600,
    "motion": saved.get("motion") if saved.get("motion") in ("full", "reduced", "off") else "full",
    "keyboard": saved.get("keyboard") is not False,
}
print(json.dumps(values))
PY
) || config='{"enabled": true, "speed": "normal", "hold": 600, "motion": "full", "keyboard": true}'
  [[ $config == *'"enabled": false'* ]] && return 0
  dest="$(dirname -- "$(profile_dir x)")/../extensions/remote-cursor"
  dest=$(realpath -m -- "$dest")
  if ! dry_run; then
    mkdir -p -- "$dest" || return 0
    cp -fL -- "$source/manifest.json" "$source/cursor.js" "$dest/" || return 0
    printf '// Written by Control OS from Settings › Remote.\nwindow.__controlCursorConfig = %s;\n' "$config" >"$dest/config.js" || return 0
  fi
  CURSOR_FLAGS=("--load-extension=$dest")
  [[ $BROWSER_KIND == chrome ]] && DISABLED_FEATURES+=(DisableLoadExtensionCommandLineSwitch)
  return 0
}
