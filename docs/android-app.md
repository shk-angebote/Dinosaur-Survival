# Android-App (Capacitor)

Stand: Test-App. Sie lädt die Spieloberfläche vom eigenen Server (`capacitor.config.ts`), Änderungen am Spiel
kommen also ohne neue APK an. Nur Gast-Anmeldung, die Google-Anmeldung sperrt Google in eingebauten Browsern.

## APK bauen (Windows)

Voraussetzungen: Node 24, Java 21, Android SDK. In `android/local.properties` steht `sdk.dir=C:/Users/<Name>/AppData/Local/Android/Sdk`.

```powershell
npx cap sync android
```

```powershell
$env:GRADLE_USER_HOME="G:\Games\Ashvale Tribes\gradle-cache"; Set-Location android; .\gradlew.bat assembleDebug
```

Ergebnis: `android/app/build/outputs/apk/debug/app-debug.apk` (Testversion, mit dem Test-Schlüssel dieses PCs signiert).

## Im Emulator gegen den Testserver

`ASHVALE_APP_URL=http://10.0.2.2:<Port>` beim `cap sync` setzen. Zusätzlich vorübergehend
`android/app/src/debug/AndroidManifest.xml` anlegen mit `android:usesCleartextTraffic="true"` und der Berechtigung
`android.permission.ACCESS_LOCAL_NETWORK` (danach `adb shell pm grant com.ashvaletribes.game android.permission.ACCESS_LOCAL_NETWORK`).
Die Datei vor dem Bauen der echten App wieder löschen.

## Vor dem Store offen

Eigenes Firebase-Projekt und Google-Anmeldung, Oberfläche fest einbauen, eigener Signaturschlüssel (**nie in Git**).
