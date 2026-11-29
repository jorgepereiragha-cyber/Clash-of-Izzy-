#!/usr/bin/env bash
set -euo pipefail

# Read-only diagnostics from an already installed app. No install, login, traffic
# generation, global counter reset, screenshot or automatic acceptance.
# Usage: bash scripts/android-physical-evidence.sh [package] [new output directory]
package="${1:-com.clashofizzy.android.debug}"
out="${2:-test-results/android-physical-$(date -u +%Y%m%dT%H%M%SZ)}"
case "$package" in
  com.clashofizzy.android|com.clashofizzy.android.debug|com.clashofizzy.android.beta) ;;
  *) echo "Unsupported package" >&2; exit 2 ;;
esac
command -v adb >/dev/null
[[ "$(adb get-state)" == device ]] || { echo "Connect one authorized Android device." >&2; exit 2; }
qemu="$(adb shell getprop ro.kernel.qemu | tr -d '\r')"
bootqemu="$(adb shell getprop ro.boot.qemu | tr -d '\r')"
hardware="$(adb shell getprop ro.hardware | tr -d '\r')"
if [[ "$qemu" == 1 || "$bootqemu" == 1 || -z "$hardware" || "$hardware" =~ (ranchu|goldfish|vbox|cuttlefish) ]]; then
  echo "Physical-device evidence cannot be collected from an emulator or unidentified hardware." >&2; exit 2
fi
adb shell pm path "$package" | grep -q '^package:' || { echo "APK not installed." >&2; exit 2; }
mkdir -m 700 -p "$(dirname "$out")"
mkdir -m 700 "$out"
umask 077
{
  printf 'environment=physical-candidate\npackage=%s\n' "$package"
  printf 'collected_utc=%s\n' "$(date -u +%FT%TZ)"
  for key in ro.product.model ro.build.version.release ro.build.version.sdk; do
    printf '%s=' "$key"; adb shell getprop "$key" | tr -d '\r'
  done
  adb shell dumpsys package "$package" | grep -m 2 -E '^ *version(Code|Name)=' || true
  adb shell dumpsys webviewupdate | grep -m 1 'Current WebView package' || true
} > "$out/metadata.txt"
adb shell dumpsys gfxinfo "$package" framestats > "$out/ui-framestats.txt"
adb shell dumpsys meminfo "$package" > "$out/app-memory.txt"
# Battery temperature is in tenths of a degree C and is not GPU temperature.
adb shell dumpsys battery | grep -E '^ *temperature:' > "$out/battery-temperature.txt" || true
printf '%s\n' 'NOT HOMOLOGATED: capture snapshots before and after a manual 20-minute session. UI framestats are not definitive WebGL FPS. Record SurfaceFlinger/Android Performance Analyzer metrics separately; inspect results for personal data before sharing.' > "$out/limitations.txt"
printf 'Diagnostic snapshot: %s\n' "$out"
