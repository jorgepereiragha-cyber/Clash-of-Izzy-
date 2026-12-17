#!/bin/bash
set -euo pipefail
export JAVA_HOME=$HOME/workspace/tools/jdk-17.0.21.1+2
BT=$HOME/workspace/tools/android-15
export PATH=$JAVA_HOME/bin:$BT:$PATH
cd $HOME/workspace/izzy-apk
AJ=$HOME/workspace/tools/android-35/android.jar
rm -rf build2 && mkdir -p build2/classes build2/dex
# icon densities from 512 source
python3 - <<'PY'
from PIL import Image
import os
src='res/mipmap-xxxhdpi/ic_launcher.png'
im=Image.open(src).convert('RGB')
for d,s in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    os.makedirs(f'res/mipmap-{d}',exist_ok=True)
    im.resize((s,s),Image.LANCZOS).save(f'res/mipmap-{d}/ic_launcher.png',optimize=True)
print('icons ok')
PY
aapt2 compile --dir res -o build2/compiled.zip
aapt2 link -o build2/unsigned.apk -I "$AJ" --manifest AndroidManifest.xml build2/compiled.zip
javac -source 8 -target 8 -bootclasspath "$AJ" -d build2/classes $(find src -name '*.java') 2>&1 | grep -v warning || true
d8 --lib "$AJ" --min-api 24 --output build2/dex $(find build2/classes -name '*.class')
ls -l build2/dex
# CRITICAL: classes.dex at APK ROOT
cd build2/dex && zip -q ../unsigned.apk classes.dex && cd ../..
python3 -c "import zipfile;print([i.filename for i in zipfile.ZipFile('build2/unsigned.apk').infolist()])"
zipalign -f -p 4 build2/unsigned.apk build2/aligned.apk
export IZZY_KS_PASS=$(cat SENHA-KEYSTORE.txt)
apksigner sign --ks izzy.keystore --ks-key-alias izzy --ks-pass env:IZZY_KS_PASS --key-pass env:IZZY_KS_PASS \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out izzy-novo.apk build2/aligned.apk
echo BUILD_OK; ls -l izzy-novo.apk; sha256sum izzy-novo.apk
