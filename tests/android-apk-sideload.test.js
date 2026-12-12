import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const activity = read('android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java');
const manifest = read('android-sideload/app/src/main/AndroidManifest.xml');
const gradle = read('android-sideload/app/build.gradle');
const workflow = read('.github/workflows/android-apk.yml');

test('APK abre o jogo no mesmo Worker HTTPS de producao', () => {
  assert.match(activity, /https:\/\/clash-of-izzy\.jorgepereiragha\.workers\.dev\/kingdom\.html/);
  assert.match(activity, /isGameUrl\(uri\)/);
  assert.match(activity, /openOutsideApp\(uri\)/);
});
test('WebView bloqueia acesso a arquivos, mixed content e SSL invalido', () => {
  for (const item of [
    'settings.setAllowFileAccess(false)',
    'settings.setAllowContentAccess(false)',
    'settings.setAllowFileAccessFromFileURLs(false)',
    'settings.setAllowUniversalAccessFromFileURLs(false)',
    'settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW)',
    'handler.cancel()'
  ]) assert.ok(activity.includes(item), item);
  assert.doesNotMatch(activity, /addJavascriptInterface\s*\(/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:hardwareAccelerated="true"/);
});
test('build de teste nao tem o mesmo ID da release e requer Android moderno', () => {
  assert.match(gradle, /applicationId 'com\.clashofizzy\.android'/);
  assert.match(gradle, /applicationIdSuffix '\.debug'/);
  assert.match(gradle, /minSdk 24/);
  assert.match(gradle, /targetSdk 35/);
});
test('release nunca e publicada unsigned e nao toca D1', () => {
  assert.match(workflow, /ANDROID_RELEASE_KEYSTORE_BASE64/);
  assert.match(workflow, /test -n "\$KEYSTORE_B64"/);
  assert.match(workflow, /apksigner" verify/);
  assert.doesNotMatch(workflow, /wrangler|d1 migrations|deploy-cloudflare/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
});

test('Falhas HTTP 4xx/5xx da pagina principal mostram recuperacao sem bloquear APIs', () => {
  assert.match(activity, /void onReceivedHttpError\(/);
  assert.match(activity, /request\.isForMainFrame\(\) && errorResponse\.getStatusCode\(\) >= 400/);
  assert.match(activity, /offlinePanel\.setVisibility\(View\.VISIBLE\)/);
});

test('APK publicado inclui checksum e assinatura verificada', () => {
  assert.match(workflow, /apksigner" verify --verbose "\$dir\/app-debug\.apk"/);
  assert.match(workflow, /apksigner" verify --verbose "\$dir\/app-release\.apk"/);
  assert.match(workflow, /sha256sum app-debug\.apk > app-debug\.apk\.sha256/);
  assert.match(workflow, /sha256sum app-release\.apk > app-release\.apk\.sha256/);
  assert.match(workflow, /app-debug\.apk\*/);
  assert.match(workflow, /app-release\.apk\*/);
});

test('APK client keeps city navigation and official game backend separate', () => {
  const city = read('kingdom.html');
  assert.match(city, /coi:command-state/);
  assert.match(city, /href="\/world\.html"/);
  assert.match(city, /src="\/scripts\/kingdom-command-hud\.js"/);
  assert.match(activity, /https:\/\/clash-of-izzy\.jorgepereiragha\.workers\.dev\/kingdom\.html/);
});

test('Tela de abertura nativa usa a identidade do jogo e libera acesso quando a pagina conclui', () => {
  assert.match(activity, /GradientDrawable\.Orientation\.TOP_BOTTOM/);
  assert.match(activity, /loadingTitle\.setText\("Clash of Izzy Oficial"\)/);
  assert.match(activity, /setStartupOverlayVisible\(false\)/);
  assert.match(activity, /if \(!hasLoadedPage\) \{\s*setStartupOverlayVisible\(true\);\s*startupProgress\.setProgress\(0\);/);
  assert.match(activity, /progress\.setProgressTintList/);
  assert.match(activity, /offlinePanel\.setVisibility\(View\.VISIBLE\)/);
  assert.doesNotMatch(activity, /WebView\.setWebContentsDebuggingEnabled\(true\)/);
});

test('A recuperação offline usa cartão medieval, botão acessível e largura limitada', () => {
  assert.match(activity, /recoveryCardBackground\.setCornerRadius\(dp\(18\)\)/);
  assert.match(activity, /recoveryCardBackground\.setStroke\(dp\(1\)/);
  assert.match(activity, /retry\.setMinimumHeight\(dp\(54\)\)/);
  assert.match(activity, /retry\.setBackground\(retryBackground\)/);
  assert.match(activity, /Math\.min\(dp\(420\), availableWidth\)/);
  assert.match(activity, /hasLoadedPage = false;/);
});

test('Recuperação offline permite alcançar o botão em telas baixas sem alterar o cartão', () => {
  const recovery = activity.slice(activity.indexOf('offlinePanel = new LinearLayout(this)'),
    activity.indexOf('private void setStartupOverlayVisible'));
  assert.match(activity, /import android\.widget\.ScrollView;/);
  assert.match(recovery, /recoveryCard\.addView\(retry,/);
  assert.match(recovery, /ScrollView recoveryScroll = new ScrollView\(this\);/);
  assert.match(recovery, /recoveryScroll\.addView\(recoveryCard, new FrameLayout\.LayoutParams\(\s*ViewGroup\.LayoutParams\.MATCH_PARENT, ViewGroup\.LayoutParams\.WRAP_CONTENT\)\);/);
  assert.match(recovery, /offlinePanel\.addView\(recoveryScroll, cardParams\);/);
  assert.doesNotMatch(recovery, /offlinePanel\.addView\(recoveryCard,/);
  assert.match(recovery, /Math\.min\(dp\(420\), availableWidth\), ViewGroup\.LayoutParams\.WRAP_CONTENT/);
});

test('Android pausa a renderização WebView em segundo plano e retoma sem recarregar a página',()=>{
  assert.match(activity,/protected void onPause\(\)/);
  assert.match(activity,/if \(webView != null\) webView\.onPause\(\)/);
  assert.match(activity,/protected void onResume\(\)/);
  assert.match(activity,/if \(webView != null\) webView\.onResume\(\)/);
  const resume = activity.slice(activity.indexOf('protected void onResume()'),activity.indexOf('protected void onDestroy()'));
  assert.doesNotMatch(resume,/loadUrl\(|recreate\(/);
});

test('Checkout Mercado Pago abre navegador externo sem substituir o reino no WebView', () => {
  const arena = read('arena.html');
  assert.match(arena, /window\.open\('about:blank','_blank'\)/);
  assert.match(arena, /checkoutWindow\.location\.href=checkoutUrl\.href/);
  assert.match(activity, /settings\.setSupportMultipleWindows\(true\)/);
  assert.match(activity, /settings\.setJavaScriptCanOpenWindowsAutomatically\(false\)/);
  assert.match(activity, /boolean onCreateWindow\(WebView view, boolean isDialog,/);
  assert.match(activity, /if \(!isUserGesture \|\| resultMsg == null \|\| popupWebView != null\) return false/);
  assert.match(activity, /transport\.setWebView\(popup\)/);
  assert.match(activity, /handlePopupNavigation\(popup, request\.getUrl\(\), handled\)/);
  assert.match(activity, /openOutsideApp\(uri\)/);
  assert.match(activity, /if \(popupWebView != null\) closePopup\(popupWebView\)/);
  assert.match(activity, /popupSettings\.setJavaScriptEnabled\(false\)/);
  assert.match(activity, /popupSettings\.setAllowFileAccess\(false\)/);
  assert.match(activity, /popupSettings\.setAllowContentAccess\(false\)/);
});

test('Abertura WebView tem limite de espera, cancela em sucesso e recupera conexao', () => {
  assert.match(activity, /STARTUP_TIMEOUT_MS = 45_000L/);
  assert.match(activity, /void scheduleStartupTimeout\(\)/);
  assert.match(activity, /root\.postDelayed\(pendingLoadTimeout, STARTUP_TIMEOUT_MS\)/);
  assert.match(activity, /root\.removeCallbacks\(pendingLoadTimeout\)/);
  assert.match(activity, /if \(isFinishing\(\) \|\| webView == null \|\| hasLoadedPage \|\| mainFrameFailed\) return/);
  assert.match(activity, /setStartupOverlayVisible\(false\);\s*offlinePanel\.setVisibility\(View\.VISIBLE\)/);
  assert.match(activity, /view\.postVisualStateCallback\(generation, new WebView\.VisualStateCallback\(\)/);
  assert.match(activity, /requestId != navigationGeneration \|\| hasLoadedPage\) return;\s*cancelStartupTimeout\(\)/);
  assert.match(activity, /onDestroy\(\) \{\s*cancelStartupTimeout\(\)/);
});

test('tela nativa segue o visual rei guerreiro azul e ouro sem downloads na abertura',()=>{
  assert.match(activity,/royalOverline\.setText\("A ERA DOS REIS"\)/);
  assert.match(activity,/Color\.argb\(90, 15, 49, 103\)/);
  assert.match(activity,/GradientDrawable emblemBorder/);
  assert.match(activity,/Color\.rgb\(255, 232, 169\)/);
  assert.match(activity,/heroEmblem\.setImageResource\(R\.drawable\.coi_icon\)/);
  const start=activity.slice(activity.indexOf('loadingPanel = new LinearLayout'),activity.indexOf('webView.setWebChromeClient'));
  assert.doesNotMatch(start,/https?:\/\//);
  assert.match(read('android-sideload/app/src/main/res/values/styles.xml'),/#081831/);
});


test("TLS invalido de subrecurso nao bloqueia o jogo, e URL HTTP externa fica bloqueada", () => {
  const ssl = activity.slice(activity.indexOf("public void onReceivedSslError("),
    activity.indexOf("public boolean onRenderProcessGone(WebView view,", activity.indexOf("public void onReceivedSslError(")));
  assert.ok(ssl.includes("handler.cancel()"));
  assert.ok(ssl.includes("String failedUrl = error != null ? error.getUrl() : null;"));
  assert.ok(ssl.includes("!failedUrl.equals(pageUrl) && !failedUrl.equals(originalUrl)) return;"));
  const external = activity.slice(activity.indexOf("private void openOutsideApp("),
    activity.indexOf("private int dp("));
  assert.ok(external.includes('"https".equalsIgnoreCase(scheme)'));
  assert.ok(external.includes('"mailto".equalsIgnoreCase(scheme)'));
  assert.ok(!external.includes('"http".equalsIgnoreCase(scheme)'));
});

test("Renderizador WebGL tem limite de reinicializacao para impedir loop", () => {
  assert.ok(activity.includes("RENDERER_RESTART_WINDOW_MS = 60_000L"));
  assert.ok(activity.includes("lastRendererFailureMs = now"));
  assert.ok(activity.includes("if (recentRendererFailures <= 2) {"));
  assert.ok(activity.includes("recreate();"));
  assert.ok(activity.includes("Atualize o Android System WebView"));
  assert.ok(activity.includes("finish();"));
});

test('Modo imersivo Android restaura tela cheia sem bloquear gestos do sistema', () => {
  assert.match(activity, /void enterImmersiveGameMode\(\)/);
  assert.match(activity, /BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/);
  assert.match(activity, /WindowInsets\.Type\.statusBars\(\)/);
  assert.match(activity, /WindowInsets\.Type\.navigationBars\(\)/);
  assert.match(activity, /SYSTEM_UI_FLAG_IMMERSIVE_STICKY/);
  assert.match(activity, /onWindowFocusChanged\(boolean hasFocus\)/);
  assert.match(manifest, /android:screenOrientation="unspecified"/);
});

test('candidato Android 2.0 valida versao e preserva pacote de teste separado', () => {
  assert.match(workflow, /ANDROID_VERSION_NAME: '2\.0\.0'/);
  assert.match(workflow, /ANDROID_VERSION_CODE: '20000'/);
  assert.ok(workflow.includes("name='com.clashofizzy.android.debug'"));
  assert.ok(workflow.includes("versionName='2.0.0-teste'"));
  assert.ok(workflow.includes("versionCode='20000'"));
  assert.ok(workflow.includes("aapt\" dump badging"));
});

test('Checkout WebView handles renderer termination independently without reusing the dead view', () => {
  const popupStart = activity.indexOf('popup.setWebViewClient(new WebViewClient()');
  const popupEnd = activity.indexOf('root.addView(popup,', popupStart);
  assert.ok(popupStart >= 0 && popupEnd > popupStart);
  const popup = activity.slice(popupStart, popupEnd);
  assert.match(popup, /public boolean onRenderProcessGone\(WebView child, RenderProcessGoneDetail detail\)/);
  assert.match(popup, /if \(child == popupWebView\) \{\s*popupWebView = null;\s*root\.removeView\(child\);\s*child\.destroy\(\);\s*\}\s*return true;/);
  assert.doesNotMatch(popup, /child\.stopLoading\(|child\.reload\(|child\.loadUrl\(/);
});


test('abertura nativa tem progresso real, visualização protegida e não libera callbacks obsoletos',()=>{
  assert.match(activity,/startupProgress\.setProgress\(Math\.min\(newProgress, 95\)\)/);
  assert.match(activity,/loadingTitle\.setTypeface\(android\.graphics\.Typeface\.create\("serif", android\.graphics\.Typeface\.BOLD\)\)/);
  assert.match(activity,/navigationGeneration\+\+;/);
  assert.match(activity,/view != webView \|\| mainFrameFailed/);
  assert.match(activity,/requestId != navigationGeneration \|\| hasLoadedPage\) return;/);
  const finished=activity.slice(activity.indexOf('public void onPageFinished(WebView view'),activity.indexOf('public void onReceivedSslError(WebView view'));
  assert.ok(finished.indexOf('postVisualStateCallback')<finished.indexOf('setStartupOverlayVisible(false)'));
  assert.match(finished,/startupProgress\.setProgress\(100\);/);
});


test('splash nao fica presa: arte e painel somem e voltam juntos', () => {
  assert.match(activity, /private ImageView splashArt;/);
  assert.doesNotMatch(activity, /ImageView splashArt = new ImageView/);
  assert.match(activity, /splashArt = new ImageView\(this\);/);
  const overlay = activity.slice(
    activity.indexOf('private void setStartupOverlayVisible(boolean visible)'),
    activity.indexOf('private void scheduleStartupTimeout()'),
  );
  assert.match(overlay, /splashArt\.setVisibility\(visibility\)/);
  assert.match(overlay, /loadingPanel\.setVisibility\(visibility\)/);
  assert.doesNotMatch(activity, /loadingPanel\.setVisibility\(View\.(?:GONE|VISIBLE)\)/);
  assert.doesNotMatch(activity, /splashArt\.setVisibility\(View\.(?:GONE|VISIBLE)\)/);
  const calls = activity.match(/setStartupOverlayVisible\((?:true|false)\)/g) || [];
  assert.equal(calls.length, 7, 'inicio, rede, HTTP, visual, SSL, retry e timeout de 45s');
  assert.equal(calls.filter(call => call.endsWith('(true)')).length, 2);
  assert.equal(calls.filter(call => call.endsWith('(false)')).length, 5);
});

test('Prazo da abertura inicia antes de loadUrl e não depende do primeiro callback',()=>{
  assert.match(activity,/offlinePanel\.setVisibility\(View\.GONE\);\s*(?:\/\/[^\n]*\n\s*)?scheduleStartupTimeout\(\);\s*webView\.loadUrl\(GAME_URL\);/);
  assert.match(activity,/if \(pendingLoadTimeout == null\) scheduleStartupTimeout\(\);/);
  assert.match(activity,/hasLoadedPage = false;\s*mainFrameFailed = false;\s*setStartupOverlayVisible\(true\);\s*scheduleStartupTimeout\(\);/);
});

test('release 2.0.1 exige versão e pacote oficiais e registra a origem do APK', () => {
  const build = workflow.split('- name: Compilar APK de release assinado')[1]
    .split('- name: Publicar APK de release')[0];
  assert.match(build, /ANDROID_VERSION_NAME: '2\.0\.1'/);
  assert.match(build, /ANDROID_VERSION_CODE: '5'/);
  assert.ok(build.includes("name='com.clashofizzy.android'"));
  assert.ok(build.includes("versionName='2.0.1'"));
  assert.ok(build.includes("versionCode='5'"));
  assert.match(build, /app-release\.apk\.provenance\.txt/);
  assert.match(build, /source_commit/);
  assert.match(build, /physical Android validation required/);
});
