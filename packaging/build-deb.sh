#!/usr/bin/env bash
# Build the Control OS Debian package without debhelper.
#
#   packaging/build-deb.sh            writes dist/control-os_<version>_all.deb
#   packaging/build-deb.sh --check    only checks that every place shows the VERSION, and builds nothing
#
# Needs dpkg-deb (Debian, Ubuntu, Linux Mint) and gzip. Nothing is downloaded.
set -euo pipefail

here=$(cd -- "$(dirname -- "$(readlink -f -- "${BASH_SOURCE[0]}")")" && pwd)
root=$(dirname -- "$here")
version=$(tr -d '[:space:]' <"$root/VERSION")
package=control-os
dist=$root/dist
stage=$dist/stage/${package}_${version}_all
deb=$dist/${package}_${version}_all.deb

die() { echo "build-deb: $1" >&2; exit 1; }
check_only=0
[[ ${1:-} == --check ]] && check_only=1
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "VERSION must look like 1.2.3, not '$version'"
grep -q "v$version " "$root/ui/index.html" || die "ui/index.html does not show v$version"
grep -q "Version $version " "$root/ui/components/system-panels.js" || die "About does not show $version"
head -n 1 "$here/debian/changelog" | grep -q "($version)" || die "packaging/debian/changelog does not start with $version"
for page in "$here"/man/*.1; do
  grep -q "\"control-os $version\"" "$page" || die "$(basename -- "$page") does not show $version"
done
grep -q "\"version\": \"$version\"" "$root/extensions/remote-cursor/manifest.json" || die "the remote cursor extension is not $version"
python3 -c 'import json,sys; p=json.load(open(sys.argv[1])); sys.exit(0 if p.get("PasswordManagerEnabled") is False else 1)' \
  "$root/configs/chromium-policy.json" 2>/dev/null || die "configs/chromium-policy.json must set PasswordManagerEnabled to false"
if [[ $check_only == 1 ]]; then
  echo "build-deb: version $version is consistent"
  exit 0
fi
command -v dpkg-deb >/dev/null 2>&1 || die "dpkg-deb is required (sudo apt install dpkg)"

# Reproducible timestamps inside the package: the last commit, or now outside git.
SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH:-$(git -C "$root" log -1 --format=%ct 2>/dev/null || date +%s)}
export SOURCE_DATE_EPOCH

rm -rf -- "$stage"
umask 022
share=$stage/usr/share
app=$share/$package
doc=$share/doc/$package
mkdir -p -- "$stage/DEBIAN" "$stage/usr/bin" "$app" "$doc" "$share/man/man1" \
  "$share/applications" "$share/xsessions" "$share/icons/hicolor/scalable/apps" "$share/lintian/overrides"

# Application files. Only what runs: the interface, the app list, and the scripts.
cp -R -- "$root/ui" "$app/ui"
mkdir -p -- "$app/configs" "$app/scripts/lib" "$app/system/openbox"
install -m 0644 -- "$root/configs/apps.json" "$app/configs/apps.json"
install -m 0644 -- "$root/configs/keymap.example.json" "$app/configs/keymap.example.json"
install -m 0644 -- "$root/system/openbox/rc.xml" "$app/system/openbox/rc.xml"
install -m 0644 -- "$root/VERSION" "$app/VERSION"
for script in control-os-session.sh control-os-xsession.sh control-launch.sh control-browse.sh control-terminal.sh control-os-home.sh control-update.sh launch-bridge.py; do
  install -m 0755 -- "$root/scripts/$script" "$app/scripts/$script"
done
install -m 0644 -- "$root/scripts/lib/browser.sh" "$app/scripts/lib/browser.sh"
# 0.8 system services behind the bridge's /sys/<name> routes.
mkdir -p -- "$app/scripts/controlsys"
for module in "$root"/scripts/controlsys/*.py; do
  install -m 0644 -- "$module" "$app/scripts/controlsys/$(basename -- "$module")"
done
# The remote cursor extension; ui/core/remote-cursor.js links to its cursor.js.
mkdir -p -- "$app/extensions/remote-cursor"
for file in manifest.json config.js cursor.js; do
  install -m 0644 -- "$root/extensions/remote-cursor/$file" "$app/extensions/remote-cursor/$file"
done
find "$app" -name .gitkeep -delete
find "$app" -type d -exec chmod 0755 {} +
find "$app/ui" -type f -exec chmod 0644 {} +

# Chromium managed policy: no "Save password?", autofill, Translate, sign-in, or sync prompts in the
# kiosk windows (configs/chromium-policy.json). Debian and Linux Mint Chromium read this folder.
policy=etc/chromium/policies/managed/control-os.json
mkdir -p -- "$stage/$(dirname -- "$policy")"
install -m 0644 -- "$root/configs/chromium-policy.json" "$stage/$policy"
# 0.8.4: members of the control-os group may install downloaded Control Room TV OS updates (Settings ›
# System updates) through scripts/control-update.sh. The group starts empty; images add the TV user.
mkdir -p -- "$stage/etc/sudoers.d"
install -m 0440 -- "$here/sudoers/control-os" "$stage/etc/sudoers.d/control-os"

install -m 0755 -- "$here/bin/control-os" "$stage/usr/bin/control-os"
install -m 0755 -- "$here/bin/control-os-launch" "$stage/usr/bin/control-os-launch"
install -m 0755 -- "$here/bin/control-os-home" "$stage/usr/bin/control-os-home"
install -m 0644 -- "$here/desktop/control-os.desktop" "$share/applications/control-os.desktop"
install -m 0644 -- "$here/desktop/control-os-session.desktop" "$share/xsessions/control-os.desktop"
install -m 0644 -- "$here/icons/control-os.svg" "$share/icons/hicolor/scalable/apps/control-os.svg"
for page in control-os.1 control-os-launch.1 control-os-home.1; do
  gzip -9n <"$here/man/$page" >"$share/man/man1/$page.gz"
done
install -m 0644 -- "$here/lintian/control-os" "$share/lintian/overrides/control-os"
install -m 0644 -- "$here/debian/copyright" "$doc/copyright"
gzip -9n <"$here/debian/changelog" >"$doc/changelog.gz"
gzip -9n <"$root/README.md" >"$doc/README.md.gz"
gzip -9n <"$root/docs/REMOTE.md" >"$doc/REMOTE.md.gz"
gzip -9n <"$root/docs/OEM-INTEGRATION.md" >"$doc/OEM-INTEGRATION.md.gz"
chmod 0644 "$share"/man/man1/*.gz "$doc"/*.gz

install -m 0755 -- "$here/debian/postinst" "$stage/DEBIAN/postinst"
install -m 0755 -- "$here/debian/postrm" "$stage/DEBIAN/postrm"
installed_size=$(du -sk --exclude=DEBIAN -- "$stage" | cut -f1)
sed -e "s/@VERSION@/$version/" -e "s/@INSTALLED_SIZE@/$installed_size/" \
  "$here/debian/control.in" >"$stage/DEBIAN/control"
(cd "$stage" && find usr -type f -print0 | sort -z | xargs -0 md5sum) >"$stage/DEBIAN/md5sums"
printf '/%s\n' "$policy" etc/sudoers.d/control-os >"$stage/DEBIAN/conffiles"
chmod 0644 "$stage/DEBIAN/control" "$stage/DEBIAN/md5sums" "$stage/DEBIAN/conffiles"
find "$stage" -exec touch -h -d "@$SOURCE_DATE_EPOCH" {} +

mkdir -p -- "$dist"
dpkg-deb --build --root-owner-group -Zxz "$stage" "$deb" >/dev/null
rm -rf -- "$dist/stage"
echo "$deb"
