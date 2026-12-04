// Marketing, download e contato público. Sem login, gameplay ou recebimento de pagamento.
// Deploy separado do Worker principal que atende o aplicativo Android.
const PUBLIC_FILES = new Set([
  "/portal", "/portal.html", "/apoie", "/apoie.html", "/favicon.svg",
  "/styles/coi-theme.css", "/assets/brand/hero-emblem.svg", "/assets/brand/royal-king.webp",
  "/assets/brand/eldoria-keep.webp", "/assets/brand/eldoria-keep-cinematic.webp"
]);
const publicHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()"
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Na hospedagem promocional não há WebSocket, API nem métodos de escrita.
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Método não permitido no portal de divulgação.", {
        status: 405, headers: { ...publicHeaders, "Allow": "GET, HEAD" }
      });
    }
    const rootEntry = url.pathname === "/" || url.pathname === "/index.html";
    const portalEntry = url.pathname === "/portal" || url.pathname === "/portal.html";
    const chatSource = value => /^(?:www\.)?chatgpt\.com$/i.test(value.trim());
    const sources = url.searchParams.getAll("utm_source");
    const cleanTracking = (rootEntry || portalEntry) && sources.some(chatSource);
    if (rootEntry || cleanTracking) {
      const target = new URL(url);
      target.pathname = "/portal";
      if (cleanTracking) {
        target.searchParams.delete("utm_source");
        for (const value of sources) if (!chatSource(value)) target.searchParams.append("utm_source", value);
      }
      return new Response(null, {
        status: 302,
        headers: { ...publicHeaders, "Location": target.toString() }
      });
    }
    if (url.pathname === "/contato-compras.json") {
      // Configuração pública de contato. Nunca aceita nem persiste dados de jogador.
      const digits = /^[5]5([1-9]\d)(\d{4,5})(\d{4})$/.exec(env.PORTAL_PURCHASE_WHATSAPP || "");
      const contact = !url.search && digits ? { number: digits[0] } : null;
      const response = { status: contact ? 200 : 404, headers: { ...publicHeaders, "Content-Type": "application/json; charset=utf-8" } };
      return new Response(request.method === "HEAD" ? null : JSON.stringify(contact ?? { error: "Contato não configurado." }), response);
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
    if (["/portal", "/portal.html", "/apoie", "/apoie.html"].includes(url.pathname)) {
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(publicHeaders)) headers.set(name, value);
      return new Response(request.method === "HEAD" ? null : response.body, {
        status: response.status, statusText: response.statusText, headers
      });
    }
    return response;
  }
};
