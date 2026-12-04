# Flashing and booting Control Room TV OS

`control-os-0.8.3-amd64.iso` is a complete, bootable system for ordinary 64-bit PCs and mini PCs
(Intel or AMD, "x86-64" / "amd64"). It carries its own kernel, boot loader, drivers, firmware and
the Control Room TV OS interface. Write it to a USB stick, boot from the stick, and the PC starts straight
into Control Room TV OS Home. Nothing on the PC's disk is touched unless you choose **Install Control Room TV OS to
disk**.

It does **not** run on ARM boards (Raspberry Pi and similar) or on Macs with Apple silicon.

## What you need

- A USB stick of **4 GB or more**. Everything on it is erased.
- The image file and its checksum file (`control-os-0.8.3-amd64.iso.sha256`).
- A PC with a 64-bit Intel or AMD processor, 4 GB of memory (2 GB works, slowly), and HDMI to the TV.
- A keyboard is handy for the first boot (Wi-Fi password, firmware menus). After that the arrow
  keys, Enter and Escape (or a TV remote / air mouse that sends them) are enough.

## 1. Check the download

Linux or macOS:

    sha256sum -c control-os-0.8.3-amd64.iso.sha256       # macOS: shasum -a 256 -c ...

Windows (PowerShell):

    Get-FileHash .\control-os-0.8.3-amd64.iso -Algorithm SHA256

The value must match the one in the `.sha256` file. If it does not, download again.

## 2. Write the image to the USB stick

The file is a *hybrid* image: the same file works as an `.iso` and as a raw disk image. You can
also rename it to `.img` if a tool insists; the contents are identical.

### balenaEtcher (Windows, macOS, Linux) — easiest

1. Open Etcher, **Flash from file**, pick `control-os-0.8.3-amd64.iso`.
2. **Select target**: your USB stick (check the size so you do not pick another disk).
3. **Flash!** and wait for "Flash Complete" (Etcher verifies the copy).

### Rufus (Windows)

1. Pick the USB stick under **Device** and the image under **Boot selection**.
2. Leave **Partition scheme** and **Target system** as Rufus sets them, press **START**.
3. Rufus asks how to write the image: choose **"Write in DD Image mode"** and press OK.
   (ISO Image mode copies files instead of the image and may not boot.)
4. Confirm that the stick will be erased.

### dd (Linux / macOS)

Find the stick first (`lsblk` on Linux, `diskutil list` on macOS) and replace `/dev/sdX` with it.
Writing to the wrong device destroys its data.

    sudo dd if=control-os-0.8.3-amd64.iso of=/dev/sdX bs=4M status=progress conv=fsync
    sync

On macOS use `/dev/rdiskN` and `bs=4m`, and run `diskutil unmountDisk /dev/diskN` first.

## 3. Boot from the stick

1. Plug the stick into the PC, switch it on, and press the **boot menu key** right away. Common
   keys: **F12** (Dell, Lenovo, Acer), **F11** (MSI, ASRock), **F8** (ASUS), **F9** (HP), **F7**
   or **F11** on many mini PCs, **Esc** on some. Choose the USB stick (it may be listed twice,
   once as "UEFI: <stick name>": prefer the UEFI entry).
2. The **Control Room TV OS 0.8.3** boot menu appears:
   - **Start Control Room TV OS** — the normal choice; starts automatically after a few seconds.
   - **Start Control Room TV OS (safe graphics)** — use this if the screen stays black or garbled
     after the logo (adds `nomodeset`, see below).
   - **Install Control Room TV OS to disk** — opens the installer (see section 5).
   - **More options** — copy the system to memory (then the stick can be removed), show boot
     messages for troubleshooting, UEFI firmware settings, restart, power off.
3. The Control Room TV OS logo shows while the system starts, then Control Room TV OS Home opens full screen.
   The first boot from a slow USB 2.0 stick can take a minute or two.

### UEFI and legacy BIOS

The image boots both ways. Newer PCs use UEFI; older ones (roughly before 2012) use legacy BIOS,
sometimes called "CSM" or "Legacy" in the firmware settings. If the stick does not appear in the
boot menu, open the firmware settings (often **Del** or **F2** at power-on) and check that
**USB boot** is enabled, and on UEFI PCs that **Fast Boot** is off while you boot from USB.

### Secure Boot

Control Room TV OS boots with **Secure Boot on**: it starts through the shim and GRUB boot loaders signed
for the Microsoft UEFI CA and a signed kernel, the same chain the major Linux distributions
use. If a PC refuses to boot the stick with Secure Boot on (some PCs ship with only the Windows
key enabled), either enable "Allow Microsoft 3rd party UEFI CA" / "Other OS" in the firmware's
Secure Boot settings, or switch Secure Boot off.

With Secure Boot on, the boot menu is GRUB's plain text menu (same four entries) instead of the
branded one: Debian's signed GRUB refuses to load fonts from disk under Secure Boot ("error:
prohibited by secure boot policy" flashes once), so the themed menu cannot draw. It boots the same.

### Black screen? Use safe graphics (nomodeset)

If the logo appears and then the screen goes black, or the picture is garbled, restart and pick
**Start Control Room TV OS (safe graphics)**. It disables the graphics driver's mode setting
(`nomodeset`) and uses a basic display mode. Video playback is slower in this mode, but it gets
you to Control Room TV OS on unusual or very new graphics hardware.

## 4. First steps in Control Room TV OS

- **Wi-Fi**: Settings › Network (or Control Center › Wi-Fi). Pick your network with the arrows and
  OK, type the password with the on-screen keyboard (or a USB keyboard), and choose Connect.
  Wired Ethernet connects by itself.
- **Sound** goes to HDMI or the PC's audio output automatically.
- **Netflix, Disney+, Prime Video, Hulu, Max, Spotify** need Widevine DRM, which the browser
  included in the image does not have (see "Known limits" below).
- Keyboard shortcuts for troubleshooting: **Ctrl+Alt+T** opens a terminal, **Ctrl+Alt+I**
  starts the installer (live system only).

## 5. Installing to the PC's disk (optional)

The live USB system forgets settings and Wi-Fi passwords when the PC restarts. To keep them,
install Control Room TV OS to the PC's internal disk:

1. Pick **Install Control Room TV OS to disk** in the boot menu (or press **Ctrl+Alt+I** in Control Room TV OS).
2. The installer asks for language, time zone, keyboard, which disk to use (**the whole disk is
   erased** if you choose "Erase disk"), and a user name and password. Leave "Log in
   automatically" ticked so the PC starts straight into Control Room TV OS.
3. When it finishes, remove the USB stick and restart. Installation needs about 10 GB of disk.

Technical details for the installer: it is Calamares on Debian 12. It installs GRUB for the way the
PC booted (UEFI with shim for Secure Boot, or BIOS), and the bootloader packages are read from the
USB stick, so no internet connection is needed.

## Known limits (0.8.3)

- **DRM streaming**: the bundled Chromium has no Widevine CDM, so Netflix, Disney+, Prime Video,
  Hulu, Max and Spotify's web player may refuse to play. YouTube, Twitch, Plex, Jellyfin, local
  media and most web video work. Google Chrome includes Widevine; Google does not allow Chrome to
  be redistributed inside another system image, so it is **not** bundled. On an installed system
  with internet, a technician can run `sudo control-os-install-chrome` (installs Chrome from
  Google's apt repository); Control Room TV OS then uses Chrome for streaming apps.
- **Live session is not persistent**: settings, Wi-Fi passwords and installed store apps reset at
  every restart unless Control Room TV OS is installed to disk.
- **Bluetooth pairing** has no Control Room TV OS screen yet; Bluetooth keyboards and remotes that come
  with a USB receiver work.
- **NVIDIA GPUs** use the open `nouveau` driver; it works for the interface, video may be slower.

## Building the image yourself (technical)

    packaging/build-deb.sh                                   # dist/control-os_0.8.3_all.deb
    sudo packaging/iso/build-iso.sh dist/control-os_0.8.3_all.deb out/

Needs a Debian or Ubuntu host with mmdebstrap, squashfs-tools, dpkg-dev, apt-utils, xorriso,
mtools and dosfstools (plus qemu-user-static with the x86_64 binfmt handler on an ARM host), about
8 GB of free space, and internet access to the Debian mirror. `packaging/iso/test-qemu.sh` boots
the result in QEMU (BIOS, UEFI, UEFI with Secure Boot, and as a raw USB stick) and saves
screenshots.
