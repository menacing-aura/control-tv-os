#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
version=0.5.0
pigen_commit=ac7da68984dee90bee0e581a3dd2af067ec824bd
[[ $(uname -m) == aarch64 ]] || { echo "Build on a native ARM64 Linux host." >&2; exit 1; }
[[ $(cat "$root/VERSION") == "$version" ]]
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
git init -q "$work/pi-gen"
git -C "$work/pi-gen" remote add origin https://github.com/RPi-Distro/pi-gen.git
git -C "$work/pi-gen" fetch --depth 1 origin "$pigen_commit"
git -C "$work/pi-gen" checkout --detach FETCH_HEAD
[[ $(git -C "$work/pi-gen" rev-parse HEAD) == "$pigen_commit" ]]
export PYTHONDONTWRITEBYTECODE=1
(cd "$root" && python3 -m unittest discover -s tests)
"$root/packaging/build-deb.sh"
cd "$work/pi-gen"
touch stage{3,4,5}/SKIP stage{3,4,5}/SKIP_IMAGES
touch stage2/04-cloud-init/SKIP
mkdir -p stage2/99-control-os/files
install -m 0644 "$root/dist/control-os_${version}_all.deb" stage2/99-control-os/files/control-os.deb
install -m 0644 "$root/packaging/pi5/tty1-profile.sh" stage2/99-control-os/files/50-control-os-pi5.sh
cat > stage2/99-control-os/00-packages <<'EOF'
chromium
xserver-xorg-core xserver-xorg-input-libinput xinit xauth
openbox x11-xserver-utils dbus-x11 libgl1-mesa-dri
pipewire pipewire-pulse wireplumber libspa-0.2-modules
fonts-dejavu-core xterm wmctrl xdotool
EOF
cat > stage2/99-control-os/01-run.sh <<'EOF'
#!/bin/bash -e
install -m 0644 files/control-os.deb "${ROOTFS_DIR}/tmp/control-os.deb"
install -D -m 0644 files/50-control-os-pi5.sh "${ROOTFS_DIR}/etc/profile.d/50-control-os-pi5.sh"
on_chroot <<'CHROOT'
DEBIAN_FRONTEND=noninteractive apt-get install -y /tmp/control-os.deb
rm /tmp/control-os.deb
systemctl set-default multi-user.target
test "$(control-os --version)" = "control-os 0.5.0"
CHROOT
EOF
chmod 0755 stage2/99-control-os/01-run.sh
cat > config <<'EOF'
IMG_NAME=control-os-pi5
IMG_FILENAME=control-os-0.5.0-pi5-arm64
TARGET_HOSTNAME=control-os
RELEASE=trixie
DEPLOY_COMPRESSION=none
ENABLE_SSH=0
ENABLE_CLOUD_INIT=0
PASSWORDLESS_SUDO=0
LOCALE_DEFAULT=en_US.UTF-8
KEYBOARD_KEYMAP=us
KEYBOARD_LAYOUT="English (US)"
EOF
./build-docker.sh
raw=deploy/control-os-0.5.0-pi5-arm64-lite.img
bash "$root/packaging/pi5/verify.sh" "$raw"
out="$root/dist/pi5"
mkdir -p "$out"
image="$out/control-os-0.5.0-pi5-arm64-experimental.img"
install -m 0644 deploy/control-os-0.5.0-pi5-arm64-lite.info "$out/control-os-0.5.0-pi5-build-info.txt"
mv -- "$raw" "$image"
xz -T2 -4 -- "$image"
xz -t -- "$image.xz"
(cd "$out" && sha256sum -- "$(basename "$image.xz")" > "$(basename "$image.xz").sha256")
