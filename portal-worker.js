// Apenas marketing e downloads: sem rotas de jogo, login, pagamentos ou APIs.
// Deploy separado do Worker principal que atende o aplicativo Android.
// Canonical asset allowlist, shared with the CI and protected deployment audit.
export const PORTAL_ASSET_PATHS = Object.freeze([
  "/portal.html", "/apoie.html", "/termos.html", "/reembolso.html", "/privacidade.html", "/favicon.svg",
  "/styles/coi-theme.css", "/assets/brand/royal-king.webp",
  "/assets/art/izzy-banner-site-oficial.webp", "/assets/art/izzy-banner-site-oficial-leve.webp",
  "/assets/art/izzy-banner-site-por-do-sol.webp", "/assets/art/izzy-banner-site-por-do-sol-leve.webp",
  "/assets/art/heroes/izzy-arthelion-aurendal.webp", "/assets/art/heroes/izzy-meridran-astrolume.webp",
  "/assets/art/heroes/izzy-kharzun-ventobravo.webp",
  "/assets/art/castle/izzy-castelo-solar-aurendal.webp",
  "/assets/art/maps/izzy-mapa-reino-soberano-grande.webp",
  "/assets/art/dragons/izzy-dragao-vip-dourado-castelo.webp"
]);
const PUBLIC_FILES = new Set([...PORTAL_ASSET_PATHS, "/portal", "/apoie"]);
const publicHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Na hospedagem promocional não há WebSocket, API nem métodos de escrita.
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Método não permitido no portal de divulgação.", {
        status: 405, headers: { ...publicHeaders, "Allow": "GET, HEAD" }
      });
    }
    // Mantem os links antigos acessiveis sem divulgar ofertas ou encaminhar ao checkout.
    if (url.pathname === "/apoie" || url.pathname === "/apoie.html") {
      return new Response(null, {
        status: 302,
        headers: { ...publicHeaders, Location: new URL("/portal.html", url).toString() }
      });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const target = new URL("/portal.html", url);
      target.search = url.search;
      for (const key of [...target.searchParams.keys()]) {
        if (/^utm_/i.test(key)) target.searchParams.delete(key);
      }
      return new Response(null, {
        status: 302,
        headers: { ...publicHeaders, "Location": target.toString() }
      });
    }
    if (!PUBLIC_FILES.has(url.pathname)) {
      return new Response("Página indisponível neste endereço. Instale o app Android pelo portal oficial.", {
        status: 404,
        headers: { ...publicHeaders, "Content-Type": "text/plain; charset=utf-8" }
      });
    }
    const response = await env.ASSETS.fetch(request);
    // HTML de distribuição deve ser consultado novamente, inclusive em HEAD
    // e redirecionamentos canônicos. Preservar status e demais cabeçalhos.
    if (["/portal", "/portal.html"].includes(url.pathname)) {
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(publicHeaders)) headers.set(name, value);
      return new Response(request.method === "HEAD" ? null : response.body, {
        status: response.status, statusText: response.statusText, headers
      });
    }
    return response;
  }
};
