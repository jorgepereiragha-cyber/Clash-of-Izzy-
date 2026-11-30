#!/usr/bin/env bash
set -euo pipefail

# Debug uses the production host. This smoke checks the native shell only;
# it does not authenticate, purchase, mutate D1 or prove gameplay readiness.
package_name="com.clashofizzy.android.debug"
activity="com.clashofizzy.android.MainActivity"
apk="android-sideload/app/build/outputs/apk/debug/app-debug.apk"
mkdir -p test-results/android-emulator
test -s "$apk"
adb wait-for-device
adb install -r "$apk"
launch="$(adb shell am start -W -n "$package_name/$activity" | tr -d '\r')"
printf '%s\n' "$launch"
if ! grep -Fxq 'Status: ok' <<< "$launch"; then
  echo "::error::Android activity launch not confirmed."
  exit 1
fi

verify_foreground() {
  local pid state
  pid="$(adb shell pidof "$package_name" | tr -d '\r' || true)"
  if [[ ! "$pid" =~ ^[0-9]+$ ]]; then
    echo "::error::APK process absent or ambiguous." >&2
    adb logcat -d -t 350 | grep -E 'FATAL EXCEPTION|Process: com.clashofizzy' >&2 || true
    return 1
  fi
  state="$(adb shell dumpsys activity activities | tr -d '\r')"
  if ! grep -Eq '(topResumedActivity|mResumedActivity|ResumedActivity).*com\.clashofizzy\.android\.debug/(com\.clashofizzy\.android\.MainActivity|\.MainActivity)([[:space:]}]|$)' <<< "$state"; then
    echo "::error::Game activity is not resumed in the foreground." >&2
    return 1
  fi
  printf '%s\n' "$pid"
}

sleep 8
first_pid="$(verify_foreground)"
sleep 5
second_pid="$(verify_foreground)"
if [[ "$first_pid" != "$second_pid" ]]; then
  echo "::error::APK process restarted during launch smoke."
  exit 1
fi
adb exec-out screencap -p > test-results/android-emulator/launch.png
test -s test-results/android-emulator/launch.png
{
  echo "Native shell foreground and same process verified in two samples."
  echo "Debug target: production; this is NOT candidate gameplay or physical Android evidence."
  echo "Source commit: $(git rev-parse HEAD)"
} | tee test-results/android-emulator/scope.txt >> "$GITHUB_STEP_SUMMARY"
