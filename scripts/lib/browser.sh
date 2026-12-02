# shellcheck shell=bash disable=SC2034 # BROWSER_CMD, BROWSER_KIND, COMMON_FLAGS are read by the calling script
# Shared helpers for the Control OS launch scripts. Source this file; it defines functions only.

# find_browser [drm]
# Sets BROWSER_CMD (array) and BROWSER_KIND (chrome | chromium | flatpak-chromium | custom).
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
      case $name in google-chrome*) BROWSER_KIND=chrome ;; *) BROWSER_KIND=chromium ;; esac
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

# profile_dir <name>
# Prints a persistent browser profile directory, so each app keeps its own sign-in.
# Flatpak Chromium can always write inside its own data directory.
profile_dir() {
  local base
  if [[ $BROWSER_KIND == flatpak-chromium ]]; then
    base="$HOME/.var/app/org.chromium.Chromium/data/control-os/profiles"
  else
    base="${XDG_DATA_HOME:-$HOME/.local/share}/control-os/profiles"
  fi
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
