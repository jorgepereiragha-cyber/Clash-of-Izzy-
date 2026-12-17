#!/usr/bin/env python3
"""Teste visual automatico do Izzy (Fase A) — somente leitura, nao publica nada.

Captura https://clash-of-izzy.jorgepereiragha.workers.dev/jogar em viewport
de celular 390x780 com Chromium headless (Playwright) e salva PNGs nesta pasta:
  01-selecao.png  tela inicial (selecao de classe)
  02-mundo.png    apos escolher o Guerreiro e entrar no mundo
  resultado.json  URL, status HTTP, erros de console/pagina e arquivos gerados

Como reproduzir:
  python3 -m venv /tmp/izzy-venv
  /tmp/izzy-venv/bin/pip install playwright
  /tmp/izzy-venv/bin/python capturar.py
O script usa um Chromium ja instalado (variavel CHROME_BIN ou caminhos
conhecidos); se nao achar, usa o Chromium do proprio Playwright
(`playwright install chromium`). Alternativa leve que funcionou nesta
maquina em 17/12/2026 (o download do Playwright caiu no meio):
  npx -y @puppeteer/browsers install chrome-headless-shell@stable --path ~/.cache/izzy-browsers
URL pode ser trocada com IZZY_URL.
"""
import json
import os
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

URL = os.environ.get("IZZY_URL", "https://clash-of-izzy.jorgepereiragha.workers.dev/jogar")
OUT = Path(__file__).resolve().parent
_puppeteer = sorted(Path.home().glob(".cache/izzy-browsers/**/chrome-headless-shell"))
CANDIDATES = [
    os.environ.get("CHROME_BIN"),
    str(_puppeteer[-1]) if _puppeteer else None,
    "/opt/meta-chromium/chrome",
    shutil.which("chromium"),
    shutil.which("chromium-browser"),
    shutil.which("google-chrome"),
    shutil.which("google-chrome-stable"),
]


def main() -> int:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("ERRO: playwright nao instalado. Rode: pip install playwright", file=sys.stderr)
        return 2

    exe = next((c for c in CANDIDATES if c and Path(c).exists()), None)
    result = {
        "url": URL,
        "viewport": {"width": 390, "height": 780},
        "chromium": exe or "playwright-bundled",
        "quando_utc": datetime.now(timezone.utc).isoformat(),
        "status_http": None,
        "erros_console": [],
        "erros_pagina": [],
        "arquivos": [],
    }
    with sync_playwright() as p:
        launch = {"headless": True, "args": ["--no-sandbox", "--disable-dev-shm-usage"]}
        if exe:
            launch["executable_path"] = exe
        # Rede desta maquina sai por proxy (HTTPS_PROXY); o Chromium precisa
        # recebe-lo explicitamente. Credencial fica so no ambiente, nunca no log.
        from urllib.parse import unquote, urlparse

        proxy_env = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
        if proxy_env:
            u = urlparse(proxy_env)
            proxy = {"server": f"{u.scheme}://{u.hostname}:{u.port}"}
            if u.username:
                proxy["username"] = unquote(u.username)
                proxy["password"] = unquote(u.password or "")
            launch["proxy"] = proxy
            result["proxy"] = proxy["server"]
        browser = p.chromium.launch(**launch)

        def new_page(route_via_python=False):
            page = browser.new_page(
                viewport={"width": 390, "height": 780},
                device_scale_factor=1,
                is_mobile=True,
                has_touch=True,
                user_agent=(
                    "Mozilla/5.0 (Linux; Android 14; SM-G990B) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"
                ),
            )
            page.on("console", lambda m: result["erros_console"].append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: result["erros_pagina"].append(str(e)))
            if route_via_python:
                # O proxy desta maquina recusa o tunel do Chromium
                # (ERR_TUNNEL_CONNECTION_FAILED), mas aceita Python/curl.
                # Fallback: interceptar e buscar cada URL ao vivo via Python
                # (mesmo proxy do ambiente), entregando ao navegador.
                import subprocess
                import tempfile

                cache = {}

                def fetch(url):
                    # curl atravessa o proxy do ambiente; urllib cortava a
                    # resposta grande do /jogar (IncompleteRead).
                    with tempfile.NamedTemporaryFile(delete=False) as tmp:
                        path = tmp.name
                    try:
                        out = subprocess.run(
                            ["curl", "-sL", "--max-time", "60", "-o", path,
                             "-w", "%{http_code} %{content_type}", url],
                            capture_output=True, text=True, timeout=70,
                        )
                        code, _, ctype = out.stdout.strip().partition(" ")
                        body = Path(path).read_bytes()
                        return int(code or 502), (ctype or "application/octet-stream").split(";")[0], body
                    finally:
                        Path(path).unlink(missing_ok=True)

                def handler(route):
                    req = route.request
                    if req.method != "GET":
                        route.fulfill(status=204, body=b"")
                        return
                    if req.url not in cache:
                        try:
                            cache[req.url] = fetch(req.url)
                        except Exception as e:  # noqa: BLE001
                            cache[req.url] = (502, "text/plain", str(e).encode())
                    status, ctype, body = cache[req.url]
                    route.fulfill(status=status, content_type=ctype, body=body)

                page.route("**/*", handler)
            return page

        page = new_page()
        try:
            resp = page.goto(URL, wait_until="networkidle", timeout=60000)
            result["rede"] = "direta/proxy do Chromium"
        except Exception as e:  # noqa: BLE001
            result["rede_direta_erro"] = str(e).splitlines()[0]
            page.close()
            page = new_page(route_via_python=True)
            resp = page.goto(URL, wait_until="networkidle", timeout=60000)
            result["rede"] = "fallback: busca ao vivo via curl (proxy do ambiente), render no Chromium"
        result["status_http"] = resp.status if resp else None
        page.wait_for_timeout(2500)
        page.screenshot(path=str(OUT / "01-selecao.png"))
        result["arquivos"].append("01-selecao.png")
        card = page.locator('[data-cls="guerreiro"]')
        if card.count():
            card.first.click()
            page.wait_for_timeout(14000)
            page.screenshot(path=str(OUT / "02-mundo.png"))
            result["arquivos"].append("02-mundo.png")
        else:
            result["erros_pagina"].append("cartao do Guerreiro nao encontrado")
        browser.close()
    (OUT / "resultado.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["status_http"] == 200 and len(result["arquivos"]) == 2 else 1


if __name__ == "__main__":
    raise SystemExit(main())
