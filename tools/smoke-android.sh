#!/usr/bin/env bash
# Both builds of the APK in a running emulator (see .github/workflows/release.yml).
set -ex
pip install --break-system-packages -q pillow
pics() { python3 - <<'P'
import base64,io,glob
from PIL import Image
for f in sorted(glob.glob('try/*.png')):
    i=Image.open(f).convert('RGB'); i.thumbnail((700,700)); b=io.BytesIO(); i.save(b,'JPEG',quality=60); d=base64.b64encode(b.getvalue()).decode()
    for k in range(0,len(d),3000): print('PIC',f,d[k:k+3000])
P
}
trap pics EXIT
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
adb logcat -d | grep -i "got err\|GL_INVALID\|emugl\|WebGL" | sort | uniq -c | sort -rn | head -10 || true
adb shell pm list packages | grep -i chrome || true
echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /tmp/ccl; adb push /tmp/ccl /data/local/tmp/chrome-command-line; adb shell am set-debug-app --persistent com.android.chrome || true
adb shell am start -a android.intent.action.VIEW -d "https://bencepapa.github.io/voidrogue/?seed=5" || true
sleep 60
adb exec-out screencap -p > try/chrome.png
