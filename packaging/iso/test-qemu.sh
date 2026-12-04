#!/usr/bin/env bash
# Boot a Control OS image headless in QEMU and save screenshots, to check that it reaches the boot
# menu and then Control OS Home.
#
#   packaging/iso/test-qemu.sh <iso> <mode> <screenshot-dir> [minutes]
#
# Modes:
#   bios       the ISO as a CD/DVD, legacy BIOS (SeaBIOS)
#   uefi       the ISO as a CD/DVD, UEFI (OVMF)
#   uefi-sb    the ISO as a CD/DVD, UEFI with Secure Boot enforced (OVMF + Microsoft keys)
#   usb-bios   the ISO file as a raw USB stick (what Etcher / Rufus DD / dd produce), legacy BIOS
#   usb-uefi   the ISO file as a raw USB stick, UEFI
#
# Takes screenshots every few seconds during the first minute (boot menu, splash), then every 30
# seconds for [minutes] (default 15). Writes <mode>-NNNs.png and the serial console to
# <mode>-serial.log. The QEMU human monitor socket is /tmp/control-os-test-<mode>.mon while it runs,
# so keys can be sent from another shell ("sendkey ret"). Uses KVM when available, otherwise TCG
# emulation (slow: allow 10+ minutes on an ARM host). Needs qemu-system-x86, ovmf.
set -euo pipefail
iso=$(readlink -f -- "$1"); mode=$2; shots=$3; minutes=${4:-15}
mkdir -p "$shots"; shots=$(cd "$shots" && pwd)
run=$(mktemp -d)
mon=${TMPDIR:-/tmp}/control-os-test-$mode.mon
qpid=
trap 'kill "$qpid" 2>/dev/null || true; rm -rf "$run" "$mon"' EXIT

accel=(-accel tcg,thread=multi -cpu max)
if [[ -w /dev/kvm && $(uname -m) == x86_64 ]]; then accel=(-enable-kvm -cpu host); fi
machine=(-machine q35)
firmware=()
case $mode in
  uefi|usb-uefi)
    cp /usr/share/OVMF/OVMF_VARS_4M.fd "$run/vars.fd"
    firmware=(-drive "if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd"
              -drive "if=pflash,format=raw,file=$run/vars.fd") ;;
  uefi-sb)
    cp /usr/share/OVMF/OVMF_VARS_4M.ms.fd "$run/vars.fd"
    machine=(-machine q35,smm=on -global driver=cfi.pflash01,property=secure,value=on)
    firmware=(-drive "if=pflash,format=raw,unit=0,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.secboot.fd"
              -drive "if=pflash,format=raw,unit=1,file=$run/vars.fd") ;;
  bios|usb-bios) ;;
  *) echo "test-qemu: unknown mode '$mode'" >&2; exit 2 ;;
esac
case $mode in
  usb-*) media=(-device qemu-xhci,id=xhci -drive "if=none,id=stick,format=raw,snapshot=on,file=$iso"
                -device usb-storage,bus=xhci.0,drive=stick,removable=on,bootindex=0) ;;
  *) media=(-drive "file=$iso,media=cdrom,readonly=on,if=ide,index=2" -boot d) ;;
esac

qemu-system-x86_64 "${accel[@]}" "${machine[@]}" "${firmware[@]}" -smp 2 -m 4096 \
  "${media[@]}" \
  -vga std -display none -nic user,model=virtio-net-pci \
  -audiodev none,id=snd0 -device intel-hda -device hda-duplex,audiodev=snd0 \
  -device qemu-xhci,id=input -device usb-kbd,bus=input.0 -device usb-tablet,bus=input.0 \
  -serial "file:$shots/$mode-serial.log" -monitor "unix:$mon,server,nowait" &
qpid=$!

hmp() {
  python3 - "$mon" "$1" <<'PY'
import socket, sys, time
s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1]); s.settimeout(5)
try: s.recv(4096)
except Exception: pass
s.sendall((sys.argv[2] + "\n").encode()); time.sleep(1.5); s.close()
PY
}
shot() { hmp "screendump $1 -f png" && [[ -s $1 ]] && echo "$1"; }

sleep 3
elapsed=3
for t in 8 14 20 28 36 45 55; do
  sleep $((t - elapsed)); elapsed=$t
  kill -0 "$qpid" 2>/dev/null || { echo "QEMU exited"; exit 1; }
  shot "$(printf '%s/%s-%03ds.png' "$shots" "$mode" "$t")" || true
done
for ((t = 90; t <= minutes * 60; t += 30)); do
  sleep $((t - elapsed)); elapsed=$t
  kill -0 "$qpid" 2>/dev/null || { echo "QEMU exited"; exit 1; }
  shot "$(printf '%s/%s-%03ds.png' "$shots" "$mode" "$t")" || true
  if [[ -f $shots/$mode.stop ]]; then rm -f "$shots/$mode.stop"; break; fi
done
