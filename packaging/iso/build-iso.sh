#!/usr/bin/env bash
# Build a bootable, installable Control OS live ISO (amd64, BIOS + UEFI hybrid).
#
#   packaging/iso/build-iso.sh <path-to-control-os.deb> [out-dir]
#
# Output: <out-dir>/control-os-<version>-amd64.iso and .iso.sha256 (out-dir defaults to ./dist).
# The version comes from the .deb, so the image can be rebuilt with any control-os package.
#
# Needs root (re-runs itself with sudo), and: mmdebstrap, squashfs-tools, dpkg-dev, apt-utils.
# On a non-amd64 host (for example arm64) it also needs qemu-user-static with the x86_64 binfmt
# handler registered; every amd64 program then runs under emulation, which is slow but works.
#
# Environment:
#   SUITE       Debian suite (default: trixie)
#   MIRROR      Debian mirror (default: http://deb.debian.org/debian)
#   WORK_DIR    scratch directory, about 8 GB (default: <out-dir>/.work-<version>)
#   KEEP_WORK   1 keeps WORK_DIR afterwards. Finished stages are skipped when it is reused.
#   SQUASHFS_COMP  mksquashfs compressor (default: xz)
set -euo pipefail

usage() { sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
[[ ${1:-} == -h || ${1:-} == --help ]] && usage 0
[[ $# -ge 1 && $# -le 2 ]] || usage 2

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
deb=$(readlink -f -- "$1")
out_dir=$(mkdir -p -- "${2:-dist}" && cd -- "${2:-dist}" && pwd)
[[ -f $deb ]] || { echo "build-iso: no such file: $1" >&2; exit 1; }

if [[ $(id -u) -ne 0 ]]; then
  exec sudo --preserve-env=SUITE,MIRROR,WORK_DIR,KEEP_WORK,SQUASHFS_COMP "$0" "$deb" "$out_dir"
fi

SUITE=${SUITE:-trixie}
MIRROR=${MIRROR:-http://deb.debian.org/debian}
SQUASHFS_COMP=${SQUASHFS_COMP:-xz}
pkg=$(dpkg-deb -f "$deb" Package)
version=$(dpkg-deb -f "$deb" Version)
[[ $pkg == control-os ]] || { echo "build-iso: $deb is package '$pkg', expected control-os" >&2; exit 1; }
short_version=$(printf '%s' "$version" | cut -d. -f1,2)   # 0.2.0 -> 0.2
work=${WORK_DIR:-$out_dir/.work-$version}
rootfs=$work/rootfs
iso_tree=$work/iso
iso=$out_dir/control-os-$version-amd64.iso
volid=CONTROL_OS_$(printf '%s' "$short_version" | tr . _)

log() { printf '\n==> %s\n' "$*"; }
for tool in mmdebstrap mksquashfs dpkg-scanpackages apt-ftparchive; do
  command -v "$tool" >/dev/null || { echo "build-iso: '$tool' is missing (apt install mmdebstrap squashfs-tools dpkg-dev apt-utils)" >&2; exit 1; }
done
if [[ $(dpkg --print-architecture) != amd64 ]]; then
  if [[ ! -e /proc/sys/fs/binfmt_misc/qemu-x86_64 ]]; then
    echo "build-iso: this host is $(dpkg --print-architecture); install qemu-user-static and register the" >&2
    echo "  x86_64 binfmt handler (e.g. cat /usr/lib/binfmt.d/qemu-x86_64.conf > /proc/sys/fs/binfmt_misc/register)" >&2
    exit 1
  fi
  log "Foreign host ($(dpkg --print-architecture)): amd64 programs run under qemu-user"
fi

mkdir -p "$work"
mounted=()
mount_chroot() {
  local d
  for d in proc sys dev dev/pts run; do
    mkdir -p "$rootfs/$d"
    case $d in
      proc) mount -t proc proc "$rootfs/proc" ;;
      sys) mount -t sysfs sys "$rootfs/sys" ;;
      dev) mount --bind /dev "$rootfs/dev" ;;
      dev/pts) mount -t devpts devpts "$rootfs/dev/pts" ;;
      run) mount -t tmpfs tmpfs "$rootfs/run" ;;
    esac
    mounted=("$rootfs/$d" "${mounted[@]}")
  done
}
umount_chroot() {
  local m
  for m in "${mounted[@]}"; do umount -l "$m" 2>/dev/null || true; done
  mounted=()
}
cleanup() {
  umount_chroot
  if [[ ${KEEP_WORK:-0} != 1 && -d $work ]]; then rm -rf --one-file-system "$work"; fi
}
trap cleanup EXIT
in_chroot() { chroot "$rootfs" /usr/bin/env -i HOME=/root PATH=/usr/sbin:/usr/bin:/sbin:/bin \
  LANG=C.UTF-8 DEBIAN_FRONTEND=noninteractive "$@"; }

# 1. Debian base system with every package from packages.list and the control-os .deb ----------
if [[ ! -f $work/.rootfs-done ]]; then
  log "Bootstrapping Debian $SUITE (amd64) with control-os $version"
  rm -rf --one-file-system "$rootfs"
  mapfile -t packages < <(sed -e 's/#.*//' -e 's/[[:space:]]//g' -e '/^$/d' "$here/packages.list")
  include=$(IFS=,; printf '%s' "${packages[*]}")
  mmdebstrap \
    --mode=root --architectures=amd64 --variant=apt \
    --components="main contrib non-free non-free-firmware" \
    --include="$include" \
    --aptopt='APT::Install-Recommends "false"' \
    --dpkgopt='path-exclude=/usr/share/doc/*' \
    --dpkgopt='path-include=/usr/share/doc/*/copyright' \
    --dpkgopt='path-exclude=/usr/share/man/*' \
    --dpkgopt='path-exclude=/usr/share/info/*' \
    --dpkgopt='path-exclude=/usr/share/locale/*' \
    --dpkgopt='path-include=/usr/share/locale/locale.alias' \
    --dpkgopt='path-include=/usr/share/locale/en*' \
    --skip=cleanup/apt/lists \
    "$SUITE" "$rootfs" "$MIRROR"
  touch "$work/.rootfs-done"
fi

# 2. Control OS customisation (users, autologin, branding, installer) ---------------------------
if [[ ! -f $work/.custom-done ]]; then
  log "Customising the image"
  tar -C "$here/overlay" --owner=0 --group=0 -cf - . | tar -C "$rootfs" -xpf - --no-overwrite-dir
  install -m 0644 "$here/branding/control-os-logo.png" "$rootfs/etc/calamares/branding/controlos/logo.png"
  install -m 0644 "$here/branding/control-os-welcome.png" "$rootfs/etc/calamares/branding/controlos/welcome.png"
  install -m 0755 "$here/customize.sh" "$rootfs/tmp/customize.sh"
  cp "$deb" "$rootfs/tmp/control-os.deb"
  rm -f "$rootfs/etc/resolv.conf" && cp -L /etc/resolv.conf "$rootfs/etc/resolv.conf"
  mount_chroot
  log "Installing $(basename "$deb")"
  in_chroot apt-get install -y --no-install-recommends /tmp/control-os.deb
  in_chroot env CONTROL_OS_VERSION="$version" CONTROL_OS_SHORT_VERSION="$short_version" \
    SUITE="$SUITE" MIRROR="$MIRROR" /bin/bash /tmp/customize.sh
  umount_chroot
  rm -f "$rootfs/tmp/customize.sh" "$rootfs/tmp/control-os.deb"
  : > "$rootfs/etc/resolv.conf"   # NetworkManager fills it in on the running system
  touch "$work/.custom-done"
fi

# 3. Offline apt repository on the ISO with the bootloader packages Calamares installs ----------
#    (calamares-settings-debian runs "apt-get install grub-pc" or "grub-efi" from the live medium)
if [[ ! -f $work/.pool-done ]]; then
  log "Collecting bootloader packages for the offline installer repository"
  rm -rf "$iso_tree" && mkdir -p "$iso_tree/live" "$iso_tree/pool/main" "$iso_tree/dists/$SUITE/main/binary-amd64"
  cp -L /etc/resolv.conf "$rootfs/etc/resolv.conf"
  mount_chroot
  in_chroot apt-get clean
  in_chroot apt-get -y -d --reinstall install grub-pc grub-pc-bin grub-common grub2-common
  in_chroot apt-get -y -d --reinstall install grub-efi grub-efi-amd64 grub-efi-amd64-bin grub-efi-amd64-unsigned
  in_chroot apt-get -y -d install cryptsetup-initramfs || true
  umount_chroot
  : > "$rootfs/etc/resolv.conf"
  mv "$rootfs"/var/cache/apt/archives/*.deb "$iso_tree/pool/main/"
  ( cd "$iso_tree" &&
    dpkg-scanpackages --arch amd64 pool/main /dev/null > "dists/$SUITE/main/binary-amd64/Packages" 2>/dev/null &&
    gzip -9kn "dists/$SUITE/main/binary-amd64/Packages" &&
    apt-ftparchive -o APT::FTPArchive::Release::Suite="$SUITE" -o APT::FTPArchive::Release::Codename="$SUITE" \
      -o APT::FTPArchive::Release::Components=main -o APT::FTPArchive::Release::Architectures=amd64 \
      -o APT::FTPArchive::Release::Label="Control OS installer media" \
      release "dists/$SUITE" > "$work/Release" && mv "$work/Release" "dists/$SUITE/Release" )
  touch "$work/.pool-done"
fi

# 4. Kernel, initrd and the compressed root file system -----------------------------------------
if [[ ! -f $work/.squashfs-done ]]; then
  log "Compressing the root file system ($SQUASHFS_COMP)"
  kernel=$(find "$rootfs/boot" -maxdepth 1 -name 'vmlinuz-*' | sort -V | tail -n1)
  initrd=$(find "$rootfs/boot" -maxdepth 1 -name 'initrd.img-*' | sort -V | tail -n1)
  cp "$kernel" "$iso_tree/live/vmlinuz"
  cp "$initrd" "$iso_tree/live/initrd.img"
  rm -f "$iso_tree/live/filesystem.squashfs"
  mksquashfs "$rootfs" "$iso_tree/live/filesystem.squashfs" -noappend -comp "$SQUASHFS_COMP" \
    -b 1M -wildcards -e 'proc/*' 'sys/*' 'dev/*' 'run/*' 'tmp/*' 'var/cache/apt/archives/*.deb' \
    'var/lib/apt/lists/*_Packages' 'var/lib/apt/lists/*_Translation-*'
  du -sx --block-size=1 "$rootfs" | cut -f1 > "$iso_tree/live/filesystem.size"
  touch "$work/.squashfs-done"
fi

# 5. GRUB menus and the hybrid ISO (BIOS El Torito + MBR, UEFI ESP) -----------------------------
log "Writing the ISO"
mkdir -p "$iso_tree/boot/grub" "$iso_tree/.disk"
sed -e "s/@SHORT_VERSION@/$short_version/g" -e "s/@VERSION@/$version/g" -e "s/@VOLID@/$volid/g" \
  "$here/grub.cfg" > "$iso_tree/boot/grub/grub.cfg"
cp "$here/branding/control-os-logo.png" "$iso_tree/boot/grub/control-os.png" 2>/dev/null || true
printf 'Control OS %s amd64 (Debian %s based) %s\n' "$version" "$SUITE" "$(date -u +%Y%m%d)" > "$iso_tree/.disk/info"
# grub-mkrescue runs from inside the image, which carries the amd64 GRUB platform files
# (grub-pc-bin, grub-efi-amd64-bin), xorriso and mtools.
mount_chroot
mkdir -p "$rootfs/mnt/iso" "$rootfs/mnt/out"
mount --bind "$iso_tree" "$rootfs/mnt/iso"; mounted=("$rootfs/mnt/iso" "${mounted[@]}")
mount --bind "$out_dir" "$rootfs/mnt/out"; mounted=("$rootfs/mnt/out" "${mounted[@]}")
rm -f "$iso" "$iso.sha256"
in_chroot grub-mkrescue -o "/mnt/out/$(basename "$iso")" /mnt/iso -- -volid "$volid"
umount_chroot
( cd "$out_dir" && sha256sum "$(basename "$iso")" > "$(basename "$iso").sha256" )
log "Done: $iso ($(du -h "$iso" | cut -f1))"
cat "$iso.sha256"
