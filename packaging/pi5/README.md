# Control OS 0.5.0 for Raspberry Pi 5 (experimental)

This is a 64-bit microSD image based on Raspberry Pi OS Lite (Trixie). It targets the Raspberry Pi 5, not a smart TV's internal hardware. The verified image checks cover the partition layout, Pi 5 kernel and device tree, and the included Control OS package. Physical boot, HDMI audio, Wi-Fi setup, and remotes have not been tested on a Pi 5.

1. Use Raspberry Pi Imager's **Use custom** option and select the image. If your Imager version does not accept .img.xz, extract it first and select the .img. Use a spare microSD card: writing the image erases the selected card.
2. Connect the Pi 5 to a TV over HDMI and attach a USB keyboard for first boot. Set your own local username and password in Raspberry Pi Imager if offered, or in the on-device first-boot setup. There is no preset password, and SSH starts disabled.
3. Log in on the directly attached display (tty1). Control OS starts in a full-screen Chromium session. Arrow keys, Enter, Escape and Q are the initial controls. Exit the session from Control Center > Power.
4. Use a wired connection for the first boot if available. HDMI-CEC and TV remotes are not promised for this preview.

Build from this branch on a native ARM64 Linux host with Docker, bash, xz, and sudo access: `bash packaging/pi5/build.sh`. This uses upstream [pi-gen](https://github.com/RPi-Distro/pi-gen/tree/ac7da68984dee90bee0e581a3dd2af067ec824bd) with the project's 0.5.0 package preinstalled. Raspberry Pi OS components retain their upstream licenses; package notices are installed in /usr/share/doc. Upstream source repositories are listed in /etc/apt/sources.list.d (enable the matching deb-src entries for apt source); a package manifest is included with the image.
