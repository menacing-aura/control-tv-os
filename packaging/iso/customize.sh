#!/bin/bash
# Runs inside the image (chroot) during build-iso.sh, after the overlay/ files are copied in and the
# control-os .deb is installed. Environment: CONTROL_OS_VERSION (0.8.5), SUITE, MIRROR.
set -euxo pipefail
: "${CONTROL_OS_VERSION:?}" "${SUITE:?}"
V=$CONTROL_OS_VERSION

# Locale and time zone defaults (the installer asks for the real ones)
sed -i 's/^# *\(en_US.UTF-8 UTF-8\)/\1/' /etc/locale.gen
locale-gen
update-locale LANG=en_US.UTF-8
ln -sf /usr/share/zoneinfo/Etc/UTC /etc/localtime
echo Etc/UTC > /etc/timezone

# Identity: os-release, issue (the Debian file is kept as /etc/os-release.debian)
if [[ ! -e /etc/os-release.debian ]]; then
  dpkg-divert --local --rename --divert /etc/os-release.debian --add /etc/os-release
fi
rm -f /etc/os-release
cat > /etc/os-release <<EOF
PRETTY_NAME="Control Room TV OS ${V}"
NAME="Control Room TV OS"
VERSION_ID="${V}"
VERSION="${V}"
VERSION_CODENAME=${SUITE}
DEBIAN_CODENAME=${SUITE}
ID=control-os
ID_LIKE=debian
HOME_URL="https://conake.com/"
SUPPORT_URL="https://github.com/menacing-aura/control-tv-os/issues"
BUG_REPORT_URL="https://github.com/menacing-aura/control-tv-os/issues"
EOF
printf 'Control Room TV OS %s \\n \\l\n\n' "$V" > /etc/issue
printf 'Control Room TV OS %s\n' "$V" > /etc/issue.net
# GRUB on an installed system names its menu entries after this and boots quietly to the splash
mkdir -p /etc/default/grub.d
cat > /etc/default/grub.d/control-os.cfg <<'EOF'
GRUB_DISTRIBUTOR="Control Room TV OS"
GRUB_TIMEOUT=2
GRUB_CMDLINE_LINUX_DEFAULT="quiet splash loglevel=3 vt.global_cursor_default=0"
EOF

# Boot splash: Control Room TV OS Plymouth theme, zstd initramfs
plymouth-set-default-theme control-os
mkdir -p /etc/initramfs-tools/conf.d
echo 'COMPRESS=zstd' > /etc/initramfs-tools/conf.d/control-os.conf

# Openbox for the Control Room TV OS session: the package's own key bindings plus
#   Ctrl+Alt+T  terminal (xterm), for troubleshooting with a keyboard
#   Ctrl+Alt+I  install Control Room TV OS to disk (live system only)
mkdir -p /etc/control-os/openbox
python3 - /usr/share/control-os/system/openbox/rc.xml /etc/control-os/openbox/rc.xml <<'PY'
import sys
s = open(sys.argv[1]).read()
keys = """  <keybind key="C-A-t"><action name="Execute"><command>xterm -fa Monospace -fs 14 -geometry 100x30</command></action></keybind>
  <keybind key="C-A-i"><action name="Execute"><command>/usr/local/bin/control-os-install-to-disk</command></action></keybind>
</keyboard>"""
if "control-os-install-to-disk" not in s:
    s = s.replace("</keyboard>", keys, 1)
open(sys.argv[2], "w").write(s)
PY

# NetworkManager: the person at the TV can join Wi-Fi from Control Room TV OS Settings › Network.
# Members of netdev or sudo may change system connections without a password prompt.
install -d -m 0755 /etc/polkit-1/rules.d
cat > /etc/polkit-1/rules.d/50-control-os-network.rules <<'RULES'
// Control Room TV OS: Settings › Network joins Wi-Fi through nmcli without a password dialog.
polkit.addRule(function(action, subject) {
  if (action.id.indexOf("org.freedesktop.NetworkManager.") == 0 &&
      (subject.isInGroup("netdev") || subject.isInGroup("sudo"))) {
    return polkit.Result.YES;
  }
});
RULES
mkdir -p /etc/NetworkManager/conf.d
printf '[main]\nplugins=keyfile\n\n[ifupdown]\nmanaged=true\n' > /etc/NetworkManager/conf.d/10-control-os.conf

# Calamares: Control Room TV OS branding, offline bootloader repository, autologin into Control Room TV OS
if [[ -d /etc/calamares ]]; then
  for f in show.qml slide1.png; do
    [[ -e /etc/calamares/branding/debian/$f ]] && cp -n "/etc/calamares/branding/debian/$f" /etc/calamares/branding/controlos/
  done
  sed -i "s/@SHORT_VERSION@/${V}/g" /etc/calamares/branding/controlos/branding.desc
  sed -i 's/^branding: .*/branding: controlos/' /etc/calamares/settings.conf
  users=/etc/calamares/modules/users.conf
  if [[ -f $users ]]; then
    grep -q '^hostname:' "$users" || cat >> "$users" <<'EOF'
hostname:
  location: EtcFile
  writeHostsFile: true
  template: "control-os"
EOF
    if grep -q '^doAutologin:' "$users"; then sed -i 's/^doAutologin:.*/doAutologin: true/' "$users"
    else echo 'doAutologin: true' >> "$users"; fi
    # 0.8.4: the TV user may install Control Room TV OS updates (Settings › System updates) through the
    # control-os group (/etc/sudoers.d/control-os). Debian's users.conf lists defaultGroups one per line.
    if grep -q '^defaultGroups:' "$users" && ! grep -q 'control-os' "$users"; then
      sed -i '/^defaultGroups:/a\    - control-os' "$users"
    fi
  fi
  # Also install the removable-media boot path (EFI/BOOT/BOOTX64.EFI), which mini PCs that forget
  # their boot entries fall back to
  [[ -f /etc/calamares/modules/bootloader.conf ]] && sed -i 's/^installEFIFallback:.*/installEFIFallback: true/' /etc/calamares/modules/bootloader.conf
  # The installed system needs about 5 GB; ask for 10 GB of disk instead of Debian's default
  [[ -f /etc/calamares/modules/welcome.conf ]] && sed -i 's/^\( *requiredStorage: *\).*/\110/' /etc/calamares/modules/welcome.conf
  # The ISO carries the bootloader packages in a small apt repository for "$SUITE"
  for helper in /usr/share/calamares/helpers/calamares-sources-media /usr/sbin/sources-media; do
    [[ -f $helper ]] && sed -i "s/^RELEASE=.*/RELEASE=\"${SUITE}\"/" "$helper"
  done
  sed -i 's/^Name=.*/Name=Install Control Room TV OS/' /usr/share/applications/calamares-install-debian.desktop 2>/dev/null || true
  rm -f /etc/xdg/autostart/calamares-desktop-icon.desktop
fi

# Services
systemctl enable control-os-live-setup.service
systemctl enable NetworkManager.service
systemctl enable lightdm.service || true
echo /usr/sbin/lightdm > /etc/X11/default-display-manager
systemctl set-default graphical.target

# Initramfs with the live-boot scripts and the splash. build-iso.sh replaced update-initramfs with a
# no-op while the packages were installed, so it is built once here.
if dpkg-divert --list /usr/sbin/update-initramfs | grep -q update-initramfs.real; then
  rm -f /usr/sbin/update-initramfs
  dpkg-divert --local --rename --divert /usr/sbin/update-initramfs.real --remove /usr/sbin/update-initramfs
fi
rm -f /boot/initrd.img-*
update-initramfs -c -k all

# Clean up so every machine gets its own identity
apt-get clean
rm -rf /var/log/*.log /var/log/apt/* /root/.bash_history
: > /etc/machine-id
rm -f /var/lib/dbus/machine-id
