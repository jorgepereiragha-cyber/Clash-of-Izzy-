# Izzy

MMORPG estilo MU com arte original, em português. Protótipo jogável no celular (ainda sem servidor autoritativo nem jogadores reais).

- Site (arte + baixar APK): https://clash-of-izzy.jorgepereiragha.workers.dev/
- Jogar: https://clash-of-izzy.jorgepereiragha.workers.dev/jogar
- APK: https://clash-of-izzy.jorgepereiragha.workers.dev/izzy.apk
- Versão ao vivo: 1.1.0-faseA

## Estrutura

- `mu-prototipo/index.html` — jogo (arte servida separada em `/art/<hash>.webp` com cache)
- `mu-prototipo/landing.html` — raiz do site (arte IZZY + botão BAIXAR O APK)
- `mu-prototipo/worker-fasea.js` — Worker (rotas, loja no servidor, health, telemetria mínima)
- `mu-prototipo/teste-jogador.js` — percurso completo automatizado
- `mu-prototipo/teste-visual/` — captura visual em viewport de celular
- `mu-prototipo/GUIA-DE-ESTILO.md`, `BALANCEAMENTO.csv`, `MANIFESTO-ARTES.txt`
- `izzy-apk/` — scripts e fonte do APK (sem chave nem senha; keystore fica fora do repositório)

## Segredos

Nenhum segredo neste repositório. Chave Pix, segredo de ativação e senha da keystore ficam só nos segredos do Worker / com o dono, nunca no código.

## Arte

As imagens binárias (webp/png/jpg) são servidas pelo Worker em `/art/` e listadas em `MANIFESTO-ARTES.txt`; o snapshot do conector GitHub só aceita texto UTF-8, por isso a arte não vai neste commit.
