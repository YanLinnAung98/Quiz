# ရွှေဉာဏ်စမ်း · ShweQuiz Android

WebView wrapper for the live PWA: https://yanlinnaung98.github.io/Quiz/

- Package: `com.shwequiz.app`
- App name: ရွှေဉာဏ်စမ်း
- Portrait, fullscreen immersive, splash, back = web history then exit
- Offline: bundled `offline.html` fallback with retry
- External links open in browser; game + workers.dev stay in app

## Build

GitHub Actions: `.github/workflows/build-apk.yml` (expects this folder at repo root as `android/`)
builds debug APK on push to main (android/**) or manual dispatch.
Artifact: `shwequiz-debug-apk` -> `app-debug.apk` (install directly on phone, allow unknown apps).

Local: JDK 17 + Gradle 8.13 -> `gradle assembleDebug` in this folder.
compileSdk/targetSdk 36 (Android 16), minSdk 26, AGP 8.11.1, Kotlin 2.2.21,
versionName 1.1 (versionCode 2). Edge-to-edge immersive; predictive back
(web history first, system exit animation otherwise); on large screens
(sw600dp+) Android 16 ignores the portrait lock, so the WebView fills the
window in landscape too.
Launcher icon is a text-only vector adaptive icon (gold ? on indigo,
`res/mipmap-anydpi-v26/` + `res/drawable/ic_launcher_*.xml`) — no PNGs;
minSdk 26 (Android 8+) for adaptive icons.
No gradle wrapper jar committed yet — Actions uses setup-gradle; add wrapper with
`gradle wrapper --gradle-version 8.13` if building locally without Gradle.

## Release later

- Signed release AAB needs a keystore (keep private, never commit) + Play Console account.
- Play policy: coin packs sold for real money inside a Play-distributed app generally
  must use Google Play Billing. KBZPay/WavePay manual payment is fine for direct APK
  distribution outside Play; if publishing on Play, switch coin packs to Play Billing
  or remove in-app purchase prompts from the Play build.
- TWA alternative: Trusted Web Activity needs Digital Asset Links on
  yanlinnaung98.github.io (/.well-known/assetlinks.json at domain root — not possible
  from the /Quiz/ project path alone), so WebView wrapper is used. WebView shares
  Chrome engine updates via system WebView; service worker/offline solo works after
  first load, live/account need internet.
