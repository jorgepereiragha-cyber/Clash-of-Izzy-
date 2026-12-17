# Reconciliação Clash of Izzy — estado ao vivo 17/12/2026

A main do GitHub está atrasada: as rodadas de 16 e 17/12 foram aplicadas direto
na Cloudflare. **Não publicar a main por cima do jogo** — ela desligaria Pix,
loja e sistemas e apagaria 237 assets que só existem no Worker.

## O que tem neste pacote
- `worker.js` — bundle exato baixado do Worker ao vivo (hash em DIVERGENCIA.md)
- `wrangler.jsonc` — flags e bindings efetivos (segredos só por nome)
- `assets-manifest.json` — 436 assets servidos, com hash e tamanho
- `DIVERGENCIA.md` — o que difere da main, arquivo a arquivo
- `snapshot/` — assets ao vivo nos caminhos servidos (no zip completo)

## Como aplicar no repositório (Jorge ou ChatGPT)
1. Criar branch a partir da main, ex.: `reconciliacao-ao-vivo-20261217`.
2. Copiar `snapshot/` por cima da raiz do repo (sem apagar nada).
3. Substituir `worker.js` e `wrangler.jsonc` pelos deste pacote.
4. Corrigir os 4 comentários falsos listados em DIVERGENCIA.md.
5. Abrir PR para revisão. **Não fazer deploy a partir da main antiga.**
6. Deploy futuro só do estado reconciliado, preservando bindings e segredos.

## Regras que não mudam
- Preços, Pix Nubank, skins Apocalipse/Hidra e progresso: intocados.
- Mercado Pago desligado; level packs desligados.
- Segredos nunca vão para o GitHub: só os nomes estão no wrangler.
