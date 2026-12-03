#!/usr/bin/env bash
# Open the system's terminal emulator full screen, as the Control OS Terminal app.
#
#   scripts/control-terminal.sh            open the terminal
#   scripts/control-terminal.sh --check    print which terminal would open; exit 1 when there is none
#
# The terminal is the first of x-terminal-emulator, gnome-terminal, xfce4-terminal, konsole, and
# xterm that is installed. It takes no command, URL, or argument from anyone: the launch bridge runs
# this script with no arguments (POST /terminal), and the terminal always starts the user's own login
# shell through this script's --shell step, which records it so control-os-home can close it.
#
# Environment:
#   CONTROL_TERMINAL        terminal to use instead of detection: one of the five names above
#   CONTROL_LAUNCH_DRY_RUN  1 prints the terminal command instead of starting it
set -euo pipefail

self=$(readlink -f -- "${BASH_SOURCE[0]}")
here=$(dirname -- "$self")
# shellcheck source-path=SCRIPTDIR source=lib/browser.sh
source "$here/lib/browser.sh"

die() { echo "control-terminal: $1" >&2; exit "${2:-1}"; }

# The name the shell runs under. It marks the shell as a login shell (leading dash) and lets
# control-os-home recognize it in /proc/<pid>/cmdline.
marker=control-os-terminal
known=(x-terminal-emulator gnome-terminal xfce4-terminal konsole xterm)

# Step 2, inside the terminal window: record this pid, then become the user's login shell.
if [[ ${1:-} == --shell ]]; then
  [[ $# -eq 1 ]] || die "usage: control-terminal.sh [--check]" 2
  shell=${SHELL:-}
  if [[ -z $shell || ! -x $shell ]]; then shell=$(getent passwd "$(id -u)" 2>/dev/null | cut -d: -f7 || true); fi
  [[ -n $shell && -x $shell ]] || shell=/bin/bash
  record_window terminal "match:$marker"
  cd -- "$HOME" 2>/dev/null || true
  printf '\033]0;Control OS Terminal\007'
  printf 'Control OS Terminal. Type exit, or press Home on the remote, to return to Control OS.\n\n'
  exec -a "-$marker" "$shell"
fi

check=0
case ${1:-} in
  '') ;;
  --check) check=1 ;;
  -h | --help) sed -n '2,/^set -euo/{/^set -euo/d;s/^# \{0,1\}//;p}' -- "$self"; exit 0 ;;
  *) die "usage: control-terminal.sh [--check]" 2 ;;
esac
(($# <= 1)) || die "usage: control-terminal.sh [--check]" 2

# kind_of <path>: which known terminal a command really is (x-terminal-emulator is an alternatives link).
kind_of() {
  local real base
  real=$(readlink -f -- "$1" 2>/dev/null || printf '%s' "$1")
  base=$(basename -- "$real")
  case $base in
    gnome-terminal*) echo gnome-terminal ;;
    xfce4-terminal*) echo xfce4-terminal ;;
    konsole*) echo konsole ;;
    xterm* | uxterm*) echo xterm ;;
    *) echo other ;;
  esac
}

term='' kind=''
if [[ -n ${CONTROL_TERMINAL:-} ]]; then
  allowed=0
  for name in "${known[@]}"; do [[ $CONTROL_TERMINAL == "$name" ]] && allowed=1; done
  ((allowed)) || die "CONTROL_TERMINAL must be one of: ${known[*]}" 2
  term=$(command -v -- "$CONTROL_TERMINAL" 2>/dev/null) || die "CONTROL_TERMINAL '$CONTROL_TERMINAL' was not found" 3
else
  for name in "${known[@]}"; do
    if term=$(command -v -- "$name" 2>/dev/null); then break; fi
    term=''
  done
fi
if [[ -z $term ]]; then
  dry_run && ((check == 0)) && term=xterm
  [[ -n $term ]] || die "no terminal emulator found (tried ${known[*]})" 3
fi
kind=$(kind_of "$term")

if ((check)); then
  printf '%s %s\n' "$term" "$kind"
  exit 0
fi

# Full screen where the terminal supports it. An unknown x-terminal-emulator gets only the -e option
# every Debian terminal must accept; the window manager (openbox in the TV session) still maximizes it.
inner=("$self" --shell)
case $kind in
  gnome-terminal) cmd=("$term" --full-screen --wait -- "${inner[@]}") ;;
  xfce4-terminal) cmd=("$term" --disable-server --fullscreen --title "Control OS Terminal" -x "${inner[@]}") ;;
  konsole) cmd=("$term" --nofork --fullscreen -e "${inner[@]}") ;;
  xterm) cmd=("$term" -fullscreen -fa Monospace -fs 16 -bg '#05070d' -fg '#e8edf7' -T "Control OS Terminal" -e "${inner[@]}") ;;
  *) cmd=("$term" -T "Control OS Terminal" -e "${inner[@]}") ;;
esac

if dry_run; then
  print_command "${cmd[@]}"
  exit 0
fi
exec "${cmd[@]}"
