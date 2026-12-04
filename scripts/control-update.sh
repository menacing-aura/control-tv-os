#!/usr/bin/env bash
# Control Room TV OS update helper, run as root through sudo by the System Update Center
# (scripts/controlsys/updates.py). It does exactly one thing: install a control-os package that the
# calling user downloaded into their own $XDG_DATA_HOME/control-os/updates folder, which also covers
# rolling back to a saved earlier version.
#
#   sudo -n control-update.sh --check                 exits 0 (used to see whether sudo allows it)
#   sudo -n control-update.sh install <path>          apt-get install --allow-downgrades <path>
#
# packaging/sudoers/control-os lets members of the control-os group run it without a password.
set -euo pipefail
[[ ${1:-} == --check ]] && exit 0
[[ ${1:-} == install && $# -eq 2 ]] || { echo "usage: control-update.sh install <package>" >&2; exit 2; }
[[ $(id -u) -eq 0 ]] || { echo "control-update.sh must run as root" >&2; exit 1; }
package=$2
caller=${SUDO_USER:-}
[[ -n $caller && $caller != root ]] || { echo "run through sudo from the TV user" >&2; exit 1; }
caller_home=$(getent passwd "$caller" | cut -d: -f6)
real=$(readlink -f -- "$package")
name=$(basename -- "$real")
[[ $name =~ ^control-os_[0-9]+\.[0-9]+\.[0-9]+_all\.deb$ ]] || { echo "not a control-os package: $name" >&2; exit 1; }
case $real in
  "$caller_home"/.local/share/control-os/updates/*) ;;
  *) echo "packages must come from $caller_home/.local/share/control-os/updates" >&2; exit 1 ;;
esac
[[ $(dpkg-deb -f -- "$real" Package) == control-os ]] || { echo "the package is not control-os" >&2; exit 1; }
DEBIAN_FRONTEND=noninteractive apt-get install -y --allow-downgrades -- "$real"
