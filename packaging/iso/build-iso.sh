#!/usr/bin/env bash
# Build the bootable Control OS image: a hybrid ISO for amd64 PCs that boots BIOS and UEFI
# (Secure Boot through Debian's signed shim + GRUB) and can be written to a USB stick as is
# (balenaEtcher, Rufus in DD mode, dd).
#
#   packaging/iso/build-iso.sh <path-to-control-os.deb> [out-dir]
#
# Output: <out-dir>/control-os-<version>-amd64.iso and .iso.sha256 (out-dir defaults to ./dist).
# The version comes from the .deb, so the image can be rebuilt with any control-os package.
#
# Base: Debian 12 "bookworm" (amd64), assembled with mmdebstrap (a debootstrap replacement),
# live-boot for the live system, squashfs, and xorriso for the hybrid ISO.
# Needs root (re-runs itself with sudo), and: mmdebstrap, squashfs-tools, dpkg-dev, apt-utils,
# xorriso, mtools, dosfstools. On a non-amd64 host (for example arm64) it also needs
# qemu-user-static with the x86_64 binfmt handler registered; every amd64 program then runs
# under emulation, which is slow but works.
#
# Environment:
#   SUITE          Debian suite (default: bookworm)
#   MIRROR         Debian mirror (default: http://deb.debian.org/debian)
#   WORK_DIR       scratch directory, about 8 GB (default: <out-dir>/.work-<version>)
#   KEEP_WORK      1 keeps WORK_DIR afterwards. Finished stages are skipped when it is reused.
#   STOP_AFTER     rootfs | custom | pool | squashfs: stop after that stage (with KEEP_WORK=1)
#   SQUASHFS_COMP  mksquashfs compressor (default: xz)
set -euo pipefail

usage() { sed -n '2,25p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
[[ ${1:-} == -h || ${1:-} == --help ]] && usage 0
[[ $# -ge 1 && $# -le 2 ]] || usage 2

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
deb=$(readlink -f -- "$1")
out_dir=$(mkdir -p -- "${2:-dist}" && cd -- "${2:-dist}" && pwd)
[[ -f $deb ]] || { echo "build-iso: no such file: $1" >&2; exit 1; }

if [[ $(id -u) -ne 0 ]]; then
  exec sudo --preserve-env=SUITE,MIRROR,WORK_DIR,KEEP_WORK,STOP_AFTER,SQUASHFS_COMP "$0" "$deb" "$out_dir"
fi

SUITE=${SUITE:-bookworm}
MIRROR=${MIRROR:-http://deb.debian.org/debian}
SQUASHFS_COMP=${SQUASHFS_COMP:-xz}
STOP_AFTER=${STOP_AFTER:-}
pkg=$(dpkg-deb -f "$deb" Package)
version=$(dpkg-deb -f "$deb" Version)
[[ $pkg == control-os ]] || { echo "build-iso: $deb is package '$pkg', expected control-os" >&2; exit 1; }
work=${WORK_DIR:-$out_dir/.work-$version}
rootfs=$work/rootfs
iso_tree=$work/iso
iso=$out_dir/control-os-$version-amd64.iso
volid=CONTROL_OS_$(printf '%s' "$version" | tr . _)

log() { printf '\n==> %s [%s]\n' "$*" "$(date -u +%H:%M:%S)"; }
for tool in mmdebstrap mksquashfs dpkg-scanpackages apt-ftparchive xorriso mcopy mkfs.vfat; do
  command -v "$tool" >/dev/null || { echo "build-iso: '$tool' is missing (apt install mmdebstrap squashfs-tools dpkg-dev apt-utils xorriso mtools dosfstools)" >&2; exit 1; }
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
stop_if() { if [[ $STOP_AFTER == "$1" ]]; then log "Stopping after stage '$1' (STOP_AFTER)"; exit 0; fi; }

# 1. Debian base system with every package from packages.list -----------------------------------
if [[ ! -f $work/.rootfs-done ]]; then
  log "Bootstrapping Debian $SUITE (amd64)"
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
    --essential-hook='chroot "$1" dpkg-divert --local --rename --divert /usr/sbin/update-initramfs.real --add /usr/sbin/update-initramfs' \
    --essential-hook='printf "#!/bin/sh\n# build-iso.sh: the initramfs is built once, in customize.sh\nexit 0\n" > "$1/usr/sbin/update-initramfs" && chmod 0755 "$1/usr/sbin/update-initramfs"' \
    --skip=cleanup/apt/lists \
    "$SUITE" "$rootfs" \
    "deb $MIRROR $SUITE main contrib non-free non-free-firmware" \
    "deb $MIRROR $SUITE-updates main contrib non-free non-free-firmware" \
    "deb http://security.debian.org/debian-security $SUITE-security main contrib non-free non-free-firmware"
  touch "$work/.rootfs-done"
fi
stop_if rootfs

# 2. Control OS: the .deb, users, autologin, branding, splash, installer ------------------------
if [[ ! -f $work/.custom-done ]]; then
  log "Customising the image"
  tar -C "$here/overlay" --owner=0 --group=0 -cf - . | tar -C "$rootfs" -xpf - --no-overwrite-dir
  install -d "$rootfs/etc/calamares/branding/controlos" "$rootfs/usr/share/plymouth/themes/control-os"
  install -m 0644 "$here/branding/control-os-logo.png" "$rootfs/etc/calamares/branding/controlos/logo.png"
  install -m 0644 "$here/branding/control-os-welcome.png" "$rootfs/etc/calamares/branding/controlos/welcome.png"
  install -m 0644 "$here"/branding/plymouth/* "$rootfs/usr/share/plymouth/themes/control-os/"
  install -m 0755 "$here/customize.sh" "$rootfs/tmp/customize.sh"
  cp "$deb" "$rootfs/tmp/control-os.deb"
  rm -f "$rootfs/etc/resolv.conf" && cp -L /etc/resolv.conf "$rootfs/etc/resolv.conf"
  mount_chroot
  log "Installing $(basename "$deb")"
  in_chroot apt-get install -y --no-install-recommends /tmp/control-os.deb
  in_chroot env CONTROL_OS_VERSION="$version" SUITE="$SUITE" MIRROR="$MIRROR" /bin/bash /tmp/customize.sh
  umount_chroot
  rm -f "$rootfs/tmp/customize.sh" "$rootfs/tmp/control-os.deb"
  : > "$rootfs/etc/resolv.conf"   # NetworkManager fills it in on the running system
  touch "$work/.custom-done"
fi
stop_if custom

# 3. Offline apt repository on the ISO with the bootloader packages the installer needs ---------
#    (calamares-settings-debian installs grub-pc or grub-efi from the live medium)
if [[ ! -f $work/.pool-done ]]; then
  log "Collecting bootloader packages for the offline installer repository"
  rm -rf "$iso_tree" && mkdir -p "$iso_tree/live" "$iso_tree/pool/main" "$iso_tree/dists/$SUITE/main/binary-amd64"
  cp -L /etc/resolv.conf "$rootfs/etc/resolv.conf"
  mount_chroot
  in_chroot apt-get clean
  in_chroot apt-get -y -d --reinstall install grub-pc grub-pc-bin grub-common grub2-common
  in_chroot apt-get -y -d --reinstall install grub-efi grub-efi-amd64 grub-efi-amd64-bin grub-efi-amd64-signed shim-signed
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
stop_if pool

# 4. Kernel, initrd and the compressed root file system -----------------------------------------
if [[ ! -f $work/.squashfs-done ]]; then
  log "Compressing the root file system ($SQUASHFS_COMP)"
  kernel=$(find "$rootfs/boot" -maxdepth 1 -name 'vmlinuz-*' | sort -V | tail -n1)
  initrd=$(find "$rootfs/boot" -maxdepth 1 -name 'initrd.img-*' | sort -V | tail -n1)
  mkdir -p "$iso_tree/live"
  cp "$kernel" "$iso_tree/live/vmlinuz"
  cp "$initrd" "$iso_tree/live/initrd.img"
  rm -f "$iso_tree/live/filesystem.squashfs"
  mksquashfs "$rootfs" "$iso_tree/live/filesystem.squashfs" -noappend -comp "$SQUASHFS_COMP" \
    -b 1M -wildcards -e 'proc/*' 'sys/*' 'dev/*' 'run/*' 'tmp/*' 'var/cache/apt/archives/*.deb' \
    'var/lib/apt/lists/*_Packages' 'var/lib/apt/lists/*_Translation-*' 'boot/initrd.img-*.bak'
  du -sx --block-size=1 "$rootfs" | cut -f1 > "$iso_tree/live/filesystem.size"
  touch "$work/.squashfs-done"
fi
stop_if squashfs

# 5. Boot loaders and the hybrid ISO --------------------------------------------------------------
#    BIOS: GRUB El Torito image + GRUB hybrid MBR (boots from CD and from USB).
#    UEFI: an EFI system partition image with shim (BOOTX64.EFI, signed by Microsoft) loading
#    Debian's signed GRUB for removable media (gcdx64.efi), so Secure Boot PCs boot it. That GRUB
#    finds the image by /.disk/info and reads /boot/grub/grub.cfg.
log "Installing boot loaders"
grubdir=$iso_tree/boot/grub
rm -rf "$grubdir" "$iso_tree/EFI" && mkdir -p "$grubdir/fonts" "$grubdir/theme" "$iso_tree/.disk" "$iso_tree/EFI/boot"
sed -e "s/@VERSION@/$version/g" -e "s/@VOLID@/$volid/g" "$here/grub.cfg" > "$grubdir/grub.cfg"
cp "$here"/branding/grub/* "$grubdir/theme/"
sed -i "s/@VERSION@/$version/g" "$grubdir/theme/theme.txt"
cp "$rootfs/usr/share/grub/unicode.pf2" "$grubdir/fonts/unicode.pf2"
printf 'Control OS %s amd64 %s\n' "$version" "$(date -u +%Y%m%d)" > "$iso_tree/.disk/info"
printf 'control-os-%s-amd64\n' "$version" > "$iso_tree/.disk/control-os"
# BIOS GRUB: modules + El Torito core image (built inside the image, which has the amd64 GRUB tools)
cp -r "$rootfs/usr/lib/grub/i386-pc" "$grubdir/i386-pc"
rm -f "$grubdir"/i386-pc/*.module "$grubdir"/i386-pc/*.image 2>/dev/null || true
# UEFI GRUB modules for firmware without Secure Boot (the signed GRUB has its modules built in)
cp -r "$rootfs/usr/lib/grub/x86_64-efi" "$grubdir/x86_64-efi"
rm -f "$grubdir"/x86_64-efi/*.module "$grubdir"/x86_64-efi/monolithic 2>/dev/null || true
rm -rf "$grubdir"/x86_64-efi/monolithic
mount_chroot
mkdir -p "$rootfs/mnt/iso" && mount --bind "$iso_tree" "$rootfs/mnt/iso"; mounted=("$rootfs/mnt/iso" "${mounted[@]}")
in_chroot grub-mkimage -O i386-pc-eltorito -p /boot/grub -o /mnt/iso/boot/grub/i386-pc/eltorito.img \
  biosdisk iso9660 part_msdos part_gpt fat ext2 normal search search_fs_file search_label configfile \
  linux echo test all_video gfxterm png font ls cat help
umount_chroot
cp "$rootfs/usr/lib/grub/i386-pc/boot_hybrid.img" "$work/boot_hybrid.img"
# UEFI: shim + signed GRUB, also loose on the ISO for firmware that reads the ISO 9660 tree
cp "$rootfs/usr/lib/shim/shimx64.efi.signed" "$iso_tree/EFI/boot/bootx64.efi"
cp "$rootfs/usr/lib/shim/mmx64.efi.signed" "$iso_tree/EFI/boot/mmx64.efi"
cp "$rootfs/usr/lib/grub/x86_64-efi-signed/gcdx64.efi.signed" "$iso_tree/EFI/boot/grubx64.efi"
mkdir -p "$iso_tree/EFI/debian"
cat > "$iso_tree/EFI/debian/grub.cfg" <<EOF
search --file --set=root /.disk/control-os
set prefix=(\$root)/boot/grub
configfile \$prefix/grub.cfg
EOF
efi_img=$grubdir/efi.img
rm -f "$efi_img"
mkfs.vfat -C -n CONTROL_EFI "$efi_img" 8192 >/dev/null
mmd -i "$efi_img" ::/EFI ::/EFI/boot ::/EFI/debian
mcopy -i "$efi_img" "$iso_tree/EFI/boot/bootx64.efi" "$iso_tree/EFI/boot/mmx64.efi" "$iso_tree/EFI/boot/grubx64.efi" ::/EFI/boot/
mcopy -i "$efi_img" "$iso_tree/EFI/debian/grub.cfg" ::/EFI/debian/
mcopy -i "$efi_img" "$iso_tree/EFI/debian/grub.cfg" ::/EFI/boot/

log "Writing the hybrid ISO"
rm -f "$iso" "$iso.sha256"
xorriso -as mkisofs -iso-level 3 -full-iso9660-filenames -joliet -joliet-long -rational-rock \
  -volid "$volid" -appid "Control OS $version" -publisher "Conake Studio" \
  --grub2-mbr "$work/boot_hybrid.img" -partition_offset 16 --mbr-force-bootable \
  -append_partition 2 0xef "$efi_img" -appended_part_as_gpt \
  -iso_mbr_part_type a2a0d0ebe5b9334487c068b6b72699c7 \
  -c /boot/boot.cat \
  -b /boot/grub/i386-pc/eltorito.img -no-emul-boot -boot-load-size 4 -boot-info-table --grub2-boot-info \
  -eltorito-alt-boot -e '--interval:appended_partition_2:::' -no-emul-boot \
  -o "$iso" "$iso_tree"
( cd "$out_dir" && sha256sum "$(basename "$iso")" > "$(basename "$iso").sha256" )
log "Done: $iso ($(du -h "$iso" | cut -f1))"
cat "$iso.sha256"
