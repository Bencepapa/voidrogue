#!/usr/bin/env bash
# Both builds of the APK in a running emulator (see .github/workflows/release.yml).
set -ex
app=com.puligames.voidrogue
adb shell settings put secure immersive_mode_confirmations confirmed
adb install files/*.apk
adb shell am start -W -n $app/.MainActivity
sleep 45
adb exec-out screencap -p > try/android-release.png
adb shell pidof $app
# over it, as an update would come: the same key
adb install -r try/app-debug.apk
adb logcat -c
adb shell am start -W -n $app/.MainActivity
sleep 10
adb forward tcp:9444 "localabstract:webview_devtools_remote_$(adb shell pidof $app | tr -d '\r')"
node tools/smoke.mjs 9444 try/android-page.png || { adb logcat -d | grep -i "chromium\|voidrogue\|AndroidRuntime" | grep -v SafeAreaInset | tail -60; exit 1; }
adb exec-out screencap -p > try/android-game.png
# past the opening film, if it still runs
node tools/smoke.mjs 9444 '' 'document.body.classList.contains("film") ? goBack() : true'
sleep 15
adb exec-out screencap -p > try/android-deck.png
# the back button opens the settings and does not leave
adb shell input keyevent BACK
sleep 5
node tools/smoke.mjs 9444 '' 'document.getElementById("settings").open'
adb exec-out screencap -p > try/android-settings.png
adb shell dumpsys activity activities | grep -m1 "ResumedActivity.*$app"
