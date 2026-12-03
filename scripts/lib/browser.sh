# shellcheck shell=bash disable=SC2034 # BROWSER_CMD, BROWSER_KIND, COMMON_FLAGS are read by the calling script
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
  printf '%s/%s\n' "$base" "$1"
}

# Flags shared by every full-screen window Control OS starts.
common_flags() {
  COMMON_FLAGS=(
    --no-first-run
    --no-default-browser-check
    --noerrdialogs
    --disable-session-crashed-bubble
    --disable-infobars
    --autoplay-policy=no-user-gesture-required
    --check-for-update-interval=31536000
  )
  if [[ -n ${CONTROL_BROWSER_FLAGS:-} ]]; then
    local -a extra
    read -r -a extra <<<"$CONTROL_BROWSER_FLAGS"
    COMMON_FLAGS+=("${extra[@]}")
  fi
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
