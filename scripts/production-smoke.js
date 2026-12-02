import { pathToFileURL } from "node:url";
import { approvedManifestEntry } from "./art-license-policy.js";

const REQUIRED_PAGES = [
  "/",
  "/index.html",
  "/account.html",
  "/kingdom.html",
  "/world.html",
  "/events.html",
  "/alliance.html",
  "/equipment-ui.html",
  "/admin.html",
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

// Static HTML gate: Pix may appear in the selector but must start disabled.
// Old /<option\\\\b/ pattern matched a literal backslash, not a word boundary.
export function assertArenaPaymentOptionsSafe(html) {
  const options = String(html || "").match(/<option\b[^>]*>/gi) || [];
  for (const option of options) {
    const match = option.match(/\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!match) continue;
    const value = String(match[1] ?? match[2] ?? match[3]).toLowerCase();
    if (value === "bank_transfer" || value === "manual") {
      throw new Error("A loja não pode publicar opções bancárias legadas no seletor.");
    }
    if (value === "pix" && !/(?:^|\s)disabled(?:\s|=|>)/i.test(option)) {
      throw new Error("A opção Pix deve iniciar desabilitada até a verificação do recebedor.");
    }
  }
  return true;
}

async function readJson(response, label) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(label + " não retornou JSON válido.");
  }
}

/**
 * Read-only post-deploy checks against the public Worker URL.
 * No player is created and no game or payment data is changed.
 */
export async function runProductionSmokeTests({
  baseUrl,
  fetchImpl = fetch,
  timeoutMs = 12_000,
  networkRetries = 2,
  networkRetryDelayMs = 200,
} = {}) {
  assert(typeof baseUrl === "string" && baseUrl.trim(), "WORKER_BASE_URL não foi informado.");
  const base = new URL(baseUrl);
  assert(base.protocol === "https:", "O endereço público do Worker deve usar HTTPS.");
  assert(!base.username && !base.password, "A URL do Worker não pode conter credenciais.");
  base.pathname = "/";
  base.search = "";
  base.hash = "";
  assert(Number.isInteger(networkRetries) && networkRetries >= 0 && networkRetries <= 2,
    "Limite de tentativas de rede inválido para o smoke.");
  assert(Number.isInteger(networkRetryDelayMs) && networkRetryDelayMs >= 0 && networkRetryDelayMs <= 1000,
    "Intervalo de nova tentativa inválido para o smoke.");

  const get = async path => {
    const url = new URL(path.replace(/^\//, ""), base);
    const options = {
      method: "GET",
      redirect: "manual",
      headers: { "User-Agent": "Clash-of-Izzy-production-smoke/1.0" },
    };
    const isRedirect = response => response?.type === "opaqueredirect" ||
      (response?.status >= 300 && response.status < 400);
    const request = async target => {
      // Three attempts maximum per URL, only for rejected GET transport.
      for (let attempt=1; attempt<=networkRetries+1; attempt++) {
        try {
          return await fetchImpl(target, { ...options, signal: AbortSignal.timeout(timeoutMs) });
        } catch (error) {
          const code = error?.cause?.code;
          const detail = typeof code === "string" && /^[A-Z][A-Z0-9_]{1,39}$/.test(code) ? " ["+code+"]" : "";
          const safeLabel = "smoke GET "+target.pathname+": "+(error?.name==="TimeoutError"?"timeout":"fetch failed")+detail;
          if(attempt>networkRetries)throw new Error("Falha de rede no "+safeLabel+" após "+attempt+" tentativas");
          console.warn("Falha temporária no "+safeLabel+" (tentativa "+attempt+"/"+(networkRetries+1)+"); repetindo GET somente leitura.");
          if(networkRetryDelayMs>0)await new Promise(resolve=>setTimeout(resolve,networkRetryDelayMs*attempt));
        }
      }
    };
    const response = await request(url);
    if (!isRedirect(response)) return response;
    if(response.type==="opaqueredirect")throw new Error("Redirecionamento inesperado no smoke GET "+path+" (HTTP opaqueredirect).");

    // Only the exact, same-origin canonical HTML URL may be requested once.
    // Never retry an HTTP status, follow arbitrary locations, or log Location.
    const canonical = new URL(path === "/index.html" ? "/" : path.slice(0, -5), base);
    const location = response.headers?.get?.("location");
    let destination=null;
    try{if(location)destination=new URL(location,url).href;}catch{}
    assert(REDIRECT_STATUSES.includes(response.status) && [307, 308].includes(response.status) &&
      /^\/[a-z-]+\.html$/.test(path) && destination===canonical.href,
      path + ": redirecionamento inesperado (HTTP " + response.status + ").");
    const canonicalResponse = await request(canonical);
    assert(!isRedirect(canonicalResponse),
      canonical.pathname + ": redirecionamento adicional inesperado (HTTP " + (canonicalResponse.status||"opaqueredirect") + ").");
    return canonicalResponse;
  };

  const healthResponse = await get("/api/health");
  if (healthResponse.status !== 200) {
    // A 503 is a real release blocker. Report only known health booleans
    // and counts, never the response body, credentials or arbitrary strings.
    let detail = "";
    if (healthResponse.status === 503) {
      try {
        const health = await readJson(healthResponse, "API de saúde");
        const checks = {};
        for (const key of ["database", "session", "schema", "expeditionSchema", "overflowSchema"]) {
          if (typeof health?.checks?.[key] === "boolean") checks[key] = health.checks[key];
        }
        for (const key of ["missingTables", "missingTriggers"]) {
          if (Array.isArray(health?.[key])) checks[key + "Count"] = health[key].length;
        }
        detail = " Diagnóstico seguro: " + JSON.stringify(checks) + ".";
      } catch { /* Preserve HTTP failure even for HTML or unreadable body. */ }
    }
    throw new Error("API de saúde respondeu HTTP " + healthResponse.status + "." + detail);
  }
  const health = await readJson(healthResponse, "API de saúde");
  assert(health.ok === true && health.status === "ready", "Worker não está pronto: " + JSON.stringify(health.checks || {}));
  assert(health.checks?.database === true, "Banco D1 não está conectado.");
  assert(health.checks?.session === true, "SESSION_SECRET não está configurado no Worker.");
  assert(health.checks?.schema === true, "O schema D1 está incompleto.");
  assert(Array.isArray(health.missingTables) && health.missingTables.length === 0,
    "Tabelas ausentes: " + (health.missingTables || []).join(", "));

  const adminHealthResponse = await get("/api/admin/health");
  assert(adminHealthResponse.status === 401,
    "Health administrativo deve exigir autenticação; recebido HTTP " + adminHealthResponse.status + ".");

  const accountStatusResponse = await get("/api/account/status");
  assert(accountStatusResponse.status === 401, "O status da conta deve exigir sessão; recebido HTTP " + accountStatusResponse.status + ".");

  const stateResponse = await get("/api/game/state");
  assert(stateResponse.status === 401, "O estado do jogo deve exigir sessão; recebido HTTP " + stateResponse.status + ".");

  const referralResponse = await get("/api/game/referral/link");
  assert(referralResponse.status === 401, "O link de convite deve exigir sessão; recebido HTTP " + referralResponse.status + ".");

  const catalogResponse = await get("/api/store/catalog");
  assert(catalogResponse.status === 200, "Catálogo público respondeu HTTP " + catalogResponse.status + ".");
  const catalog = await readJson(catalogResponse, "Catálogo");
  assert(Array.isArray(catalog.skins), "Catálogo de skins não está disponível.");
  assert(Array.isArray(catalog.packages), "Catálogo de pacotes não está disponível.");

  for (const page of REQUIRED_PAGES) {
    const response = await get(page);
    assert(response.status === 200, page + " respondeu HTTP " + response.status + ".");
    const contentType = response.headers.get("content-type") || "";
    assert(contentType.includes("text/html"), page + " não foi servido como HTML.");
    const body = await response.text();
    assert(body.length > 100, page + " está vazio ou incompleto.");
  }

  const landingResponse = await get("/index.html");
  assert(landingResponse.status === 200, "Entrada pública respondeu HTTP " + landingResponse.status + ".");
  const landing = await landingResponse.text();
  const androidPortalUi = landing.includes('href="/portal.html"') || landing.includes('id="download-apk"');
  if (androidPortalUi) {
    // Nova distribuição: o navegador apresenta propaganda e download, não gameplay.
    const portalResponse = await get("/portal.html");
    assert(portalResponse.status === 200, "Portal Android respondeu HTTP " + portalResponse.status + ".");
    const portal = await portalResponse.text();
    assert(portal.includes('id="download-apk"') && portal.includes("releases/latest") && portal.includes(".sha256"),
      "Portal não contém fluxo de download da versão oficial com hash.");
    assert(!/href=["']\/(?:kingdom|world|arena|account|admin|events)\.html/i.test(portal),
      "Portal publica links de acesso direto ao jogo ou conta.");
    assert(!/beforeinstallprompt|install-pwa|href=["']\/manifest\.json/i.test(portal),
      "Portal não pode oferecer jogabilidade web ou instalação PWA.");
    const theme = await get("/styles/coi-theme.css");
    assert(theme.status === 200 && (theme.headers.get("content-type") || "").includes("text/css"),
      "Estilos do portal Android indisponíveis.");
  } else {
    // Suporte de diagnóstico para instalações anteriores à migração de divulgação.
    assert(landing.includes('id="beta-signup-form"') && landing.includes('name="consent"'),
      "Entrada pública não corresponde ao portal Android nem à landing legada.");
    const landingCssResponse = await get("/styles/landing.css");
    assert(landingCssResponse.status === 200, "Estilos da landing page indisponíveis.");
    assert((landingCssResponse.headers.get("content-type") || "").includes("text/css"), "Estilos da landing não foram servidos como CSS.");
    const landingCss = await landingCssResponse.text();
    assert(landingCss.includes(".landing-hero"), "Estilos da landing estão incompletos.");
    const landingJsResponse = await get("/landing.js");
    assert(landingJsResponse.status === 200, "JavaScript da landing page indisponível.");
    assert((landingJsResponse.headers.get("content-type") || "").includes("javascript"), "JavaScript da landing não foi servido com tipo correto.");
    const landingJs = await landingJsResponse.text();
    assert(landingJs.includes("showInstallGuide") && landingJs.includes("/api/game/referral/link"),
      "Fluxos de instalação e indicação não estão publicados.");
  }

  const accountPageResponse = await get("/account.html");
  assert(accountPageResponse.status === 200, "Página de conta persistente respondeu HTTP " + accountPageResponse.status + ".");
  const accountPage = await accountPageResponse.text();
  assert(accountPage.includes('id="loginForm"') && accountPage.includes('id="registerForm"'), "Tela de login/cadastro da conta não está publicada.");

  const kingdomResponse = await get("/kingdom.html");
  assert(kingdomResponse.status === 200, "Central do reino respondeu HTTP " + kingdomResponse.status + ".");
  const kingdom = await kingdomResponse.text();
  assert(kingdom.includes('id="feedbackForm"'), "Formulário de feedback não está publicado.");
  assert(kingdom.includes('kingdom.opened') && kingdom.includes('/game/analytics'),
    "Instrumentação de analytics não está publicada.");

  assert(!kingdom.includes('/scripts/cinematic/recorder-ui.js'),
    "O painel de gravação não pode ser carregado no jogo.");
  const premiumCssResponse = await get("/styles/premium-ui.css");
  assert(premiumCssResponse.status === 200, "Estilos do jogo indisponíveis.");
  const premiumCss = await premiumCssResponse.text();
  assert(premiumCss.includes("#trailer-recorder-panel{display:none!important}"),
    "Proteção visual contra a interface de gravação em cache ausente.");

  const arenaResponse = await get("/arena.html");
  assert(arenaResponse.status === 200, "Página da arena respondeu HTTP " + arenaResponse.status + ".");
  const arena = await arenaResponse.text();
  assert(arena.includes("purchase-request"), "A loja não registra pedidos vinculados ao reino.");
  assert(arena.includes("mercadopago_link"), "A loja não está configurada para Mercado Pago.");
  assert(
    arena.includes("/store/checkout") || arena.includes("https://link.mercadopago.com.br/pagamentosskin"),
    "O checkout Mercado Pago não está disponível."
  );
  assert(
    arena.includes("checkoutWindow") || arena.includes("paymentWindow"),
    "A abertura segura do checkout Mercado Pago não está disponível."
  );
  assertArenaPaymentOptionsSafe(arena);

  const mapHelperResponse = await get("/world-map-viewport.js");
  assert(mapHelperResponse.status === 200, "Módulo de navegação do mapa indisponível.");
  const mapHelper = await mapHelperResponse.text();
  assert(mapHelper.includes("clampMapViewport") && mapHelper.includes("mapViewportTransform"),
    "Módulo de navegação do mapa está incompleto.");

  const map3dResponse = await get("/world-map-3d.js");
  assert(map3dResponse.status === 200, "Módulo de renderização do mapa 3D indisponível.");
  const map3d = await map3dResponse.text();
  assert(map3d.includes("OrthographicCamera") && map3d.includes("createMarchFormation"),
    "Mapa 3D não contém a cena estratégica e as formações de marcha.");

  // The 3D runtime is generated from pinned Three.js and must be served same-origin.
  const threeManifestResponse = await get("/vendor/three/asset-manifest.json");
  assert(threeManifestResponse.status === 200, "Manifesto Three.js local indisponível.");
  const threeManifest = await readJson(threeManifestResponse, "Manifesto Three.js");
  assert(threeManifest.format === 1 && threeManifest.threeVersion === "0.187.0",
    "A versão do runtime Three.js local não é a versão fixada 0.187.0.");
  assert(Array.isArray(threeManifest.assets), "Manifesto Three.js não lista os recursos runtime.");
  const requiredThreeAssets = [
    "/vendor/three/build/three.module.js",
    "/vendor/three/examples/jsm/loaders/GLTFLoader.js",
    "/vendor/three/examples/jsm/loaders/DRACOLoader.js",
    "/vendor/three/examples/jsm/loaders/KTX2Loader.js",
    "/vendor/three/examples/jsm/libs/meshopt_decoder.module.js",
    "/vendor/three/examples/jsm/libs/draco/draco_decoder.js",
    "/vendor/three/examples/jsm/libs/draco/draco_decoder.wasm",
    "/vendor/three/examples/jsm/libs/draco/draco_wasm_wrapper.js",
    "/vendor/three/examples/jsm/libs/basis/basis_transcoder.js",
    "/vendor/three/examples/jsm/libs/basis/basis_transcoder.wasm"
  ];
  for (const assetPath of requiredThreeAssets) {
    assert(threeManifest.assets.includes(assetPath), "Manifesto Three.js não inclui " + assetPath + ".");
    const assetResponse = await get(assetPath);
    assert(assetResponse.status === 200, assetPath + " não foi publicado.");
    const assetBytes = await assetResponse.arrayBuffer();
    assert(assetBytes.byteLength > 100, assetPath + " está vazio ou incompleto.");
  }

  for (const pagePath of ["/arena.html", "/kingdom.html", "/world.html"]) {
    const pageResponse = await get(pagePath);
    assert(pageResponse.status === 200, pagePath + " indisponível para verificar o import map.");
    const html = await pageResponse.text();
    assert(html.includes('"three":"/vendor/three/build/three.module.js"'),
      pagePath + " ainda não resolve Three.js pelo runtime local.");
    assert(html.includes('"three/addons/":"/vendor/three/examples/jsm/"'),
      pagePath + " não configura o caminho local dos addons.");
    assert(!/cdn\.jsdelivr\.net\/npm\/three/i.test(html),
      pagePath + " ainda depende do CDN do Three.js.");
  }

  for (const modulePath of ["/engine/asset-loader.js", "/scripts/kingdom-3d.js", "/world-map-3d.js", "/scripts/ambient-particles.js"]) {
    const moduleResponse = await get(modulePath);
    assert(moduleResponse.status === 200, modulePath + " indisponível.");
    const moduleBody = await moduleResponse.text();
    assert(!/cdn\.jsdelivr\.net\/npm\/three/i.test(moduleBody),
      modulePath + " ainda importa Three.js de um CDN.");
    if (modulePath === "/scripts/kingdom-3d.js") {
      for (const marker of ["function addEldoriaCastle(", 'glbTemplates.get("castle_gate")',
        "gateTemplate.clone(true)", "group.userData.coICastleGateAsset",
        "node.geometry=node.geometry.clone()", "original.clone()", "skin?.stone",
        "gltfLoader.loadAsync(assetUrl)", "safeAssetUrl(asset)",
        "url.origin !== window.location.origin", "approvedManifestEntry(asset, manifest.files)",
        "glbTemplates.set(asset.type, template)", "mantendo o fallback procedural",
        'neededTypes.add("castle_gate")']) {
        assert(moduleBody.includes(marker), "Renderer Eldoria publicado não contém o contrato gráfico: " + marker);
      }
    }
  }

  // Current Eldoria keep is procedural, with an optional licensed gate GLB.
  // Validate all enabled models, props and units, not the retired Kenney wall/tower.
  const sceneManifestResponse = await get("/assets/3d/manifest.json");
  assert(sceneManifestResponse.status === 200, "Manifesto de modelos 3D não foi publicado.");
  const sceneManifest = await readJson(sceneManifestResponse, "Manifesto de modelos 3D");
  assert(sceneManifest.version === 2, "Versão do manifesto 3D incompatível.");
  for (const category of ["models", "props", "units"]) {
    assert(Array.isArray(sceneManifest[category]), "Lista 3D ausente: " + category);
  }
  const gate = sceneManifest.models.find(asset => asset.type === "castle_gate" && asset.enabled === true);
  assert(gate?.id === "quaternius-castle-gate" && gate.src === "/assets/3d/quaternius/castle-gate.glb",
    "Manifesto 3D não contém o portão Quaternius habilitado.");
  assert(!sceneManifest.models.some(asset => ["kenney-castle-watchtower", "kenney-castle-wall"].includes(asset.id) && asset.enabled === true),
    "Manifesto 3D reativou fortificações Kenney aposentadas.");
  assert(!sceneManifest.props.some(asset => asset.id === "kenney-tree-high" && asset.enabled === true),
    "Manifesto 3D contém árvores decorativas habilitadas.");
  const assets = [...sceneManifest.models, ...sceneManifest.props, ...sceneManifest.units];
  assert(assets.length <= 64, "Manifesto 3D excede o limite de modelos.");
  const seen = new Set();
  for (const asset of assets) {
    assert(asset && typeof asset.enabled === "boolean", "Estado de asset 3D inválido.");
    if (!asset.enabled) continue;
    const path = asset.src;
    assert(typeof path === "string" && path.startsWith("/assets/3d/") &&
      path.endsWith(".glb") && !path.split("/").some(part => part === "." || part === "..") &&
      !/[?#%\\\\]/.test(path), "Caminho de modelo GLB inválido no manifesto.");
    assert(approvedManifestEntry(asset, sceneManifest.files), "Modelo GLB sem procedência aprovada: " + path);
    assert(!seen.has(path), "Modelo GLB duplicado: " + path);
    seen.add(path);
    const response = await get(path);
    assert(response.status === 200, "Modelo GLB indisponível: " + path + " (HTTP " + response.status + ").");
    const bytes = await response.arrayBuffer();
    assert(bytes.byteLength >= 24 && bytes.byteLength <= 12 * 1024 * 1024,
      "Modelo GLB vazio, truncado ou acima do orçamento: " + path + ".");
    const header = new DataView(bytes);
    assert(header.getUint32(0, true) === 0x46546c67 && header.getUint32(4, true) === 2 &&
      header.getUint32(8, true) === bytes.byteLength,
      "Modelo GLB sem cabeçalho glTF 2.0 íntegro: " + path + ".");
  }

  const manifestResponse = await get("/manifest.json");
  assert(manifestResponse.status === 200, "Manifest da PWA indisponível.");
  const manifest = await readJson(manifestResponse, "Manifest da PWA");
  assert(manifest.name === "Clash of Eldoria", "Manifest não identifica o Clash of Eldoria.");

  const serviceWorkerResponse = await get("/sw.js");
  assert(serviceWorkerResponse.status === 200, "Service worker indisponível.");
  const serviceWorker = await serviceWorkerResponse.text();
  assert(
    /const\s+CACHE_NAME\s*=\s*["']clash-of-izzy-shell-v\d+["']/.test(serviceWorker),
    "Service worker não declara um nome de cache versionado."
  );
  assert(serviceWorker.includes("/account.html"), "PWA não inclui a página de conta persistente.");
  assert(serviceWorker.includes("/world-map-viewport.js"), "PWA não inclui o módulo de navegação do mapa.");
  assert(serviceWorker.includes("/world-map-3d.js"), "PWA não inclui o renderizador estratégico 3D.");
  assert(serviceWorker.includes("/admin.html"), "PWA não inclui o painel Master.");
  assert(serviceWorker.includes("/valhalla-admin-ui.js"), "PWA não inclui o controlador administrativo de Valhalla.");
  assert(serviceWorker.includes("/styles/valhalla-admin.css"), "PWA não inclui os estilos administrativos de Valhalla.");
  assert(serviceWorker.includes("/styles/landing.css"), "PWA não inclui os estilos da landing page.");
  assert(serviceWorker.includes("/landing.js"), "PWA não inclui o controlador da landing page.");
  assert(serviceWorker.includes("/valhalla-shop-ui.js"), "PWA não inclui a interface da Loja de Valhalla.");
  assert(serviceWorker.includes("/styles/valhalla-shop.css"), "PWA não inclui os estilos da Loja de Valhalla.");
  assert(!serviceWorker.includes("/scripts/cinematic/recorder-ui.js"),
    "O cache da PWA não deve instalar o gravador de trailer.");

  return {
    baseUrl: base.origin,
    checks: {
      apiHealth: true,
      d1: true,
      sessionSecret: true,
      adminHealthAuthBoundary: true,
      unauthenticatedAccessBlocked: true,
      storeCatalog: true,
      manualWhatsAppPurchaseFlow: true,
      staticPages: REQUIRED_PAGES.length,
      pwaManifest: true,
      serviceWorker: true,
      betaSignupUi: !androidPortalUi,
      androidPortalUi,
      referralAuthBoundary: true,
      landingAssets: true,
      feedbackUiAndAnalytics: true,
      worldMapNavigation: true,
      worldMap3D: true,
      threeVendorRuntime: true,
      castleGlbAssets: true,
      trailerRecorderRemovedFromGameplay: true,
    },
  };
}

async function main() {
  try {
    const result = await runProductionSmokeTests({ baseUrl: process.env.WORKER_BASE_URL });
    console.log("Production smoke test passed: " + JSON.stringify(result));
  } catch (error) {
    console.error("Production smoke test failed: " + String(error?.message || error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
