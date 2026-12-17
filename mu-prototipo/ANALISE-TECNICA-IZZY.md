# Izzy — análise técnica (17/12/2026)

## O que está no ar
Protótipo jogável estilo MMORPG clássico (inspiração de gênero, nomes/arte originais de Jorge), publicado no endereço oficial e em APK Android assinado (WebView). Cliente em HTML/canvas, arte pintada embutida, hospedagem Cloudflare Worker + KV, progresso salvo no aparelho (localStorage).

## Sistemas aplicados e testados
5 classes com papel/atributos/alcance/habilidade próprios; atributos força/agilidade/vitalidade/energia com pontos por nível e redistribuição; 8 monstros em escada + chefe com respawn; 12 zonas por faixa de nível com teleporte por desbloqueio; drop de ouro/itens/joias/poções; inventário, equipamento, conjunto, durabilidade, reparar/vender; forja de combinação +1 a +15 com joias e risco; asas evoluindo; reset e master reset; forma avançada; NPCs ferreiro/poções/guardião; missões; guilda, party, duelo/PvP, PK, arena, guerra de guilda, leilão e ranking (simulados locais); eventos de invasão/fortaleza automáticos; chat local simulado; mascotes com bônus +5% a +25% ataque/defesa; Skin VIP Leão Dourado +20%/+20%; loja VIP com 20 itens, pedido por WhatsApp e Pix manual, sem entrega automática; som opcional; tutorial curto.

## O que é protótipo (honesto)
Combate, economia e progresso rodam no cliente. Não há servidor autoritativo, contas no servidor, outros jogadores reais, chat/guilda/party/PvP/leilão reais, anti-cheat, push, login Google nem pagamento automático. Entrega da loja é manual após Jorge conferir o Pix. Quem editar o aparelho pode adulterar o progresso local.

## Para virar MMORPG de verdade (Unity + Nakama + PostgreSQL)
- Cliente Unity (Android/Windows), câmera isométrica 3D, animações e efeitos próprios.
- Servidor Nakama: contas, personagens, inventário/economia no servidor, chat, guildas, party, matchmaking e partidas em tempo real.
- PostgreSQL para persistência do Nakama; Docker em VPS com domínio/HTTPS, backup e monitoramento.
- Autoridade do servidor em movimento, combate, drop e economia; limites de taxa, registros de auditoria e anti-cheat.
- Testes de carga, alfa/beta, moderação, suporte, política de reembolso e integração de pagamento.
- Custo: exige VPS/servidor pago e manutenção contínua; valor depende de provedor, região e número de jogadores — não foi cotado aqui, não inventar preço.

## Arquitetura atual
Worker serve a página e o APK a partir de pedaços em KV; `/api/health` informa estado; `/izzy.apk` entrega o APK assinado. Testes automatizados em Node cobrem classes, monstros, zonas, loja, mascotes, skin, dano, level up, pedido pendente sem entrega, salvar progresso e abertura dos 7 painéis.

## Atualização 17/12/2026 (classes avançadas, armas divinas, skin)
10 classes: 5 iniciais + Anúbis (Nv30), Rá (Nv50), Enki (Nv70), Inanna (Nv90) e Anu (Nv110), desbloqueáveis pelo maior nível alcançado, com cadeado e requisito na criação. 8 armas divinas lendárias equipáveis (ataque 45–95, ligadas às classes, drop raro priorizado no chefe, forja +1 a +15 pela arma equipada). Skin VIP Leão Dourado R$149,90, +20% ataque/defesa, visual no personagem e no HUD ao equipar. Loja com 20 itens.
