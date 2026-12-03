#!/usr/bin/env bash
set -euo pipefail
image=$(realpath -- "${1:?Usage: verify.sh image.img}")
tmp=$(mktemp -d)
loop=
cleanup() {
  sudo umount "$tmp/boot" 2>/dev/null || :
  sudo umount "$tmp/root" 2>/dev/null || :
  if [[ -n $loop ]]; then sudo losetup -d "$loop" || :; fi
  rmdir "$tmp/boot" "$tmp/root" "$tmp"
}
trap cleanup EXIT
mkdir "$tmp/boot" "$tmp/root"
loop=$(sudo losetup --find --show --read-only --partscan "$image")
sudo udevadm settle
sudo mount -o ro "${loop}p1" "$tmp/boot"
sudo mount -o ro,noload "${loop}p2" "$tmp/root"
[[ -s "$tmp/boot/kernel_2712.img" ]]
[[ -s "$tmp/boot/bcm2712-rpi-5-b.dtb" ]]
root_id=$(sudo blkid -s PARTUUID -o value "${loop}p2")
[[ -n $root_id ]]
grep -Fq "root=PARTUUID=$root_id" "$tmp/boot/cmdline.txt"
grep -Eq '(^|[[:space:]])dtoverlay=vc4-kms-v3d([,[:space:]]|$)' "$tmp/boot/config.txt"
[[ $(sudo chroot "$tmp/root" dpkg --print-architecture) == arm64 ]]
[[ $(sudo chroot "$tmp/root" dpkg-query -W -f='${Version}' control-os) == 0.5.0 ]]
[[ $(sudo chroot "$tmp/root" control-os --version) == "control-os 0.5.0" ]]
sudo chroot "$tmp/root" /usr/bin/chromium --version
sudo grep -q 'Development Preview' "$tmp/root/usr/share/control-os/ui/index.html"
sudo test -x "$tmp/root/usr/bin/startx"
sudo test -x "$tmp/root/usr/bin/openbox"
sudo test -f "$tmp/root/etc/profile.d/50-control-os-pi5.sh"
sudo sh -n "$tmp/root/etc/profile.d/50-control-os-pi5.sh"
sudo awk -F: '$1=="pi" {found=1; if ($2 !~ /^[!*]/) exit 1} END {if (!found) exit 1}' "$tmp/root/etc/shadow"
if sudo test -e "$tmp/root/etc/systemd/system/multi-user.target.wants/ssh.service"; then
  echo "Unexpected enabled SSH service." >&2; exit 1
fi
echo "Verified Pi 5 firmware, boot partition, ARM64 root filesystem, and Control OS 0.5.0 payload."
