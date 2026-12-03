#!/usr/bin/env bash
# Boot a Control OS ISO headless in QEMU and save screenshots, to check that it reaches the
# Control OS interface.
#
#   packaging/iso/test-qemu.sh <iso> <bios|uefi> <screenshot-dir> [minutes]
#
# Takes a few screenshots in the first 24 seconds (boot menu), then one every 30 seconds (PNG, needs python3-pil) for [minutes] (default 15) and
# writes the serial console to <screenshot-dir>/<mode>-serial.log. Uses KVM when available,
# otherwise TCG emulation (slow: allow 10+ minutes on an ARM host).
set -euo pipefail
iso=$(readlink -f -- "$1"); mode=$2; shots=$3; minutes=${4:-15}
mkdir -p "$shots"; shots=$(cd "$shots" && pwd)
run=$(mktemp -d)
trap 'kill "$qpid" 2>/dev/null || true; rm -rf "$run"' EXIT

accel=(-accel tcg,thread=multi -cpu max)
if [[ -w /dev/kvm && $(uname -m) == x86_64 ]]; then accel=(-enable-kvm -cpu host); fi
firmware=()
if [[ $mode == uefi ]]; then
  code=/usr/share/OVMF/OVMF_CODE_4M.fd vars=/usr/share/OVMF/OVMF_VARS_4M.fd
  cp "$vars" "$run/vars.fd"
  firmware=(-machine q35 -drive "if=pflash,format=raw,readonly=on,file=$code" -drive "if=pflash,format=raw,file=$run/vars.fd")
fi

qemu-system-x86_64 "${accel[@]}" "${firmware[@]}" -smp 2 -m 4096 \
  -drive "file=$iso,media=cdrom,readonly=on" -boot d \
  -vga std -display none -nic user,model=virtio-net-pci \
  -audiodev none,id=snd0 -device intel-hda -device hda-duplex,audiodev=snd0 \
  -serial "file:$shots/$mode-serial.log" -monitor "unix:$run/mon,server,nowait" &
qpid=$!

shot() {
  python3 - "$run/mon" "$run/shot.ppm" <<'PY'
import socket, sys, time
s = socket.socket(socket.AF_UNIX); s.connect(sys.argv[1]); s.recv(4096)
s.sendall(f"screendump {sys.argv[2]}\n".encode()); time.sleep(2); s.close()
PY
  python3 -c "from PIL import Image; import sys; Image.open(sys.argv[1]).save(sys.argv[2])" "$run/shot.ppm" "$1"
}
# a few early shots to catch the boot menu
for t in 6 12 18 24; do
  sleep 6; shot "$(printf '%s/%s-%03ds.png' "$shots" "$mode" "$t")" && echo "$shots/$mode-${t}s"
done
sleep 1
for ((i = 1; i <= minutes * 2; i++)); do
  sleep 28
  kill -0 "$qpid" 2>/dev/null || { echo "QEMU exited"; exit 1; }
  name=$(printf '%s/%s-%03ds.png' "$shots" "$mode" $((i * 30)))
  shot "$name" && echo "$name"
done
