#!/usr/bin/env bash
# Fabrique la-dalle.apk avec les seuls outils du SDK Android : bash android/build.sh
# Marche sous Git Bash (Windows) et sous Linux (GitHub Actions, voir .github/workflows/apk.yml).
# VERSION : versionCode à injecter (sinon celui du manifeste) ; KEYSTORE : clé de signature (sinon la clé de debug locale)
set -euo pipefail
cd "$(dirname "$0")"
if command -v cygpath >/dev/null; then W() { cygpath -m "$1"; }; X=.exe; JAVA_BIN="$(cygpath -u "$JAVA_HOME")/bin"
else W() { echo "$1"; }; X=; JAVA_BIN="$JAVA_HOME/bin"; fi
SDK="$(W "${ANDROID_HOME:-${LOCALAPPDATA:-}/Android/Sdk}")"; BT="$SDK/build-tools/35.0.0"; JAR="$SDK/platforms/android-35/android.jar"
KS="$(W "${KEYSTORE:-$HOME/.android/debug.keystore}")"
rm -rf out; mkdir -p out/assets out/classes
cp ../index.html ../sim.js ../render3d.js ../three.min.js out/assets/
"$BT/aapt2$X" compile --dir res -o out/res.zip
"$BT/aapt2$X" link -o out/base.apk -I "$JAR" --manifest AndroidManifest.xml -A out/assets out/res.zip \
  ${VERSION:+--version-code "$VERSION" --version-name "1.$VERSION" --replace-version}
"$JAVA_BIN/javac" -encoding UTF-8 -source 8 -target 8 -Xlint:-options -nowarn -bootclasspath "$JAR" -d out/classes src/fr/ladalle/jeu/MainActivity.java
"$JAVA_BIN/java" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$JAR" --output out $(find out/classes -name '*.class')
(cd out && "$JAVA_BIN/jar" uf base.apk classes.dex)
"$BT/zipalign$X" -f 4 out/base.apk out/aligned.apk
# ponytail: clé de debug (mot de passe public « android »), la même ici et sur GitHub pour que le téléphone accepte les mises à jour ; clé de publication à créer pour le Play Store
"$JAVA_BIN/java" -jar "$BT/lib/apksigner.jar" sign --ks "$KS" --ks-pass pass:android --out ../la-dalle.apk out/aligned.apk
"$JAVA_BIN/java" -jar "$BT/lib/apksigner.jar" verify ../la-dalle.apk && echo "la-dalle.apk signée et vérifiée${VERSION:+ (version $VERSION)}"
rm -rf out ../la-dalle.apk.idsig
