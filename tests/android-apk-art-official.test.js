import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const res = "android-sideload/app/src/main/res/";

test("APK usa somente nome oficial e arte oficial de ícone e splash", async () => {
  const [gradle, manifest, activity, foreground, legacy, legacyRound, systemSplash] =
    await Promise.all([
      read("android-sideload/app/build.gradle"),
      read("android-sideload/app/src/main/AndroidManifest.xml"),
      read("android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java"),
      read(res + "drawable/ic_launcher_foreground.xml"),
      read(res + "mipmap-anydpi/ic_launcher.xml"),
      read(res + "mipmap-anydpi/ic_launcher_round.xml"),
      read(res + "values-v31/styles.xml"),
    ]);
  // Nome exibido oficial e package id preservado.
  assert.match(gradle, /applicationId 'com\.clashofizzy\.android'/);
  assert.equal((gradle.match(/appLabel: 'Clash of Izzy Oficial'/g) || []).length, 2);
  assert.match(manifest, /android:label="\$\{appLabel\}"/);
  assert.match(activity, /loadingTitle\.setText\("Clash of Izzy Oficial"\)/);
  // Ícone oficial (rei coroado) em todas as superfícies do launcher e splash do sistema.
  assert.match(foreground, /android:width="84dp" android:height="84dp"/);
  for (const xml of [foreground, legacy, legacyRound]) {
    assert.match(xml, /@drawable\/coi_icon/);
    assert.doesNotMatch(xml, /royal_king/);
  }
  assert.match(systemSplash, /windowSplashScreenAnimatedIcon">@drawable\/ic_launcher_foreground/);
  // Splash de entrada com a arte oficial do rei/castelo/dragão e nome oficial na arte.
  assert.match(activity, /splashArt\.setImageResource\(R\.drawable\.coi_splash\)/);
  assert.match(activity, /heroEmblem\.setImageResource\(R\.drawable\.coi_icon\)/);
  // Nenhuma marca antiga nas superfícies do APK.
  for (const text of [gradle, manifest, activity, foreground, legacy, legacyRound]) {
    assert.doesNotMatch(text, /GOAT ?23|goat23|Clash of Kings/i);
  }
  // Artes oficiais em alta resolução embutidas (derivadas de android/ic_launcher e android/splash).
  for (const [path, minBytes] of [
    [res + "drawable-nodpi/coi_icon.webp", 30000],
    [res + "drawable-nodpi/coi_splash.webp", 80000],
  ]) {
    const info = await stat(new URL("../" + path, import.meta.url));
    assert.ok(info.size > minBytes, path + " deve ser arte em alta resolução");
    const head = (await readFile(new URL("../" + path, import.meta.url))).subarray(0, 12);
    assert.equal(head.toString("ascii", 0, 4), "RIFF", path);
    assert.equal(head.toString("ascii", 8, 12), "WEBP", path);
  }
});
