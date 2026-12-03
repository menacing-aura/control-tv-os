#!/bin/bash
# Runs inside the image (chroot) during build-iso.sh, after the overlay/ files are copied in.
# Environment: CONTROL_OS_VERSION (0.2.0), CONTROL_OS_SHORT_VERSION (0.2), SUITE, MIRROR.
set -euxo pipefail
: "${CONTROL_OS_VERSION:?}" "${CONTROL_OS_SHORT_VERSION:?}" "${SUITE:?}"

# Locale and time zone defaults (the installer asks for the real ones)
sed -i 's/^# *\(en_US.UTF-8 UTF-8\)/\1/' /etc/locale.gen
locale-gen
update-locale LANG=en_US.UTF-8
ln -sf /usr/share/zoneinfo/Etc/UTC /etc/localtime
echo Etc/UTC > /etc/timezone

# Identity: os-release, issue
if [[ -L /etc/os-release || ! -e /etc/os-release.debian ]]; then
  dpkg-divert --local --rename --divert /etc/os-release.debian --add /etc/os-release
fi
cat > /etc/os-release <<EOF
PRETTY_NAME="Control OS ${CONTROL_OS_SHORT_VERSION} (Debian based)"
NAME="Control OS"
VERSION_ID="${CONTROL_OS_SHORT_VERSION}"
VERSION="${CONTROL_OS_VERSION} (${SUITE})"
VERSION_CODENAME=${SUITE}
DEBIAN_CODENAME=${SUITE}
ID=control-os
ID_LIKE=debian
HOME_URL="https://github.com/menacing-aura/control-tv-os"
SUPPORT_URL="https://github.com/menacing-aura/control-tv-os/issues"
BUG_REPORT_URL="https://github.com/menacing-aura/control-tv-os/issues"
EOF
printf 'Control OS %s (Debian based) \\n \\l\n\n' "$CONTROL_OS_SHORT_VERSION" > /etc/issue
printf 'Control OS %s (Debian based)\n' "$CONTROL_OS_SHORT_VERSION" > /etc/issue.net
# GRUB on an installed system names its menu entries after this
mkdir -p /etc/default/grub.d
echo 'GRUB_DISTRIBUTOR="Control OS"' > /etc/default/grub.d/control-os.cfg

# Openbox: keys that work on top of the full-screen Control OS window
#   Ctrl+Alt+T  terminal (xterm), for nmtui Wi-Fi setup and troubleshooting
#   Ctrl+Alt+I  install Control OS to disk (live system only)
rc=/etc/xdg/openbox/rc.xml
if ! grep -q control-os-install-to-disk "$rc"; then
  python3 - "$rc" <<'PY'
import sys
p = sys.argv[1]
s = open(p).read()
keys = """  <keybind key="C-A-t"><action name="Execute"><command>xterm -fa Monospace -fs 14 -geometry 100x30</command></action></keybind>
  <keybind key="C-A-i"><action name="Execute"><command>/usr/local/bin/control-os-install-to-disk</command></action></keybind>
</keyboard>"""
s = s.replace("</keyboard>", keys, 1)
open(p, "w").write(s)
PY
fi

# Calamares: Control OS branding, offline bootloader repository, default host name
cp -n /etc/calamares/branding/debian/show.qml /etc/calamares/branding/debian/slide1.png \
  /etc/calamares/branding/controlos/
sed -i "s/@SHORT_VERSION@/${CONTROL_OS_SHORT_VERSION}/g" /etc/calamares/branding/controlos/branding.desc
sed -i 's/^branding: .*/branding: controlos/' /etc/calamares/settings.conf
if ! grep -q '^hostname:' /etc/calamares/modules/users.conf; then
  cat >> /etc/calamares/modules/users.conf <<'EOF'
hostname:
  location: EtcFile
  writeHostsFile: true
  template: "control-os"
EOF
fi
# The installed system needs about 3 GB; ask for 8 GB of disk instead of Debian's 15
sed -i 's/^\( *requiredStorage: *\).*/\18/' /etc/calamares/modules/welcome.conf
# The ISO carries the bootloader packages in a small apt repository for "$SUITE"
sed -i "s/^RELEASE=.*/RELEASE=\"${SUITE}\"/" /usr/share/calamares/helpers/calamares-sources-media
# Calamares launcher entry (for desktops other than the TV session)
sed -i 's/^Name=.*/Name=Install Control OS/' /usr/share/applications/calamares-install-debian.desktop || true
rm -f /etc/xdg/autostart/calamares-desktop-icon.desktop

# Services
systemctl enable control-os-live-setup.service
systemctl enable NetworkManager.service
systemctl enable lightdm.service || true
echo /usr/sbin/lightdm > /etc/X11/default-display-manager
systemctl set-default graphical.target
# Ethernet DHCP: NetworkManager manages every interface (no ifupdown config in the image)
mkdir -p /etc/NetworkManager/conf.d
printf '[main]\nplugins=keyfile\n\n[ifupdown]\nmanaged=true\n' > /etc/NetworkManager/conf.d/10-control-os.conf

# Live boot: the initramfs must carry the live-boot scripts
for initrd in /boot/initrd.img-*; do
  if ! lsinitramfs "$initrd" | grep -q '^usr/lib/live/boot\|^scripts/live$'; then
    update-initramfs -u -k all
    break
  fi
done

# Clean up so every machine gets its own identity
apt-get clean
rm -rf /var/log/*.log /var/log/apt/* /root/.bash_history
: > /etc/machine-id
rm -f /var/lib/dbus/machine-id
