# Loaded by the login shell. Never run a graphical session as root or over SSH.
if [ "$(id -u)" -ne 0 ] && [ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}${SSH_CONNECTION:-}" ] &&
   [ "$(tty 2>/dev/null)" = /dev/tty1 ] && [ "${CONTROL_OS_DISABLE_STARTX:-0}" != 1 ]; then
    /usr/bin/startx /usr/share/control-os/scripts/control-os-xsession.sh -- vt1 -keeptty -nolisten tcp
fi
