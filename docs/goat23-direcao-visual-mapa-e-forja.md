# Clash of Izzy — padrão visual do jogo, mapa e forja

## Referências e decisões

O site do Clash of Izzy é a referência de arte: metal envelhecido, luz quente, pedra texturizada, vegetação escura e silhuetas limpas. O objetivo é reconhecer cada peça, criatura ou castelo no próprio jogo. Não se copia arte nem interface de terceiros.

- [Clash of Kings, Elex](https://apps.apple.com/us/app/clash-of-kings-cok/id945274928): caça de feras e eventos dão propósito ao mapa; o Trono precisa ser fácil de encontrar e distinguir de um castelo normal.
- [Rise of Kingdoms, Lilith](https://apps.apple.com/us/app/rise-of-kingdoms/id1354260888): o zoom contínuo conecta visão de reino, cidade e alvo. No Clash of Izzy, cada escala precisa revelar informação útil sem deslocar coordenadas ou destinos.
- [Lords Mobile, IGG](https://apps.apple.com/ke/app/lords-mobile-kingdom-wars/id1071976327): a interface da caça no mapa merece tratamento próprio. No Clash of Izzy, o alvo deve ter silhueta e nível reconhecíveis no mapa; vida, custo, prontidão e expedição ficam no bestiário e no painel de formação.

## O que existia e o que mudou na candidata

As seis espécies já tinham posições e progressão no servidor, e o mesmo SVG atendia mapa e bestiário. Nesta candidata, os seis símbolos ganharam materiais e detalhes próprios sem aumentar a quantidade de pedidos de imagem; os cartões ganharam retratos maiores e os alvos mantêm nível, prontidão textual e área de toque mínima de 44 px. Não mudam níveis, coordenadas, vida, energia, saque, respawn ou requisitos de caça.

A forja usava nome, emoji e cor de raridade. As cinco peças lendárias existentes (Mjölnir, Coroa de Izzy, Égide, Grevas e Talismã) têm ilustrações próprias na trilha de forja e no item selecionado. A classificação de cada peça continua a do servidor. VIP do Castelo é progressão, não um catálogo de equipamentos VIP; nenhum pacote comercial foi inventado ou habilitado.

## Critérios para aprovar no jogo

1. Comparar em captura real a mesma cidade, skin e castelo no 2D, 3D e mapa; verificar que a skin equipada persiste e continua distinguível à distância.
2. Verificar em Android físico retratos de cada herói e peça disponível, com nomes legíveis e sem retrato genérico substituindo arte ausente. Revisar 360, 390 e 430 px.
3. Em cada escala do mapa, conferir legibilidade de biomas, Trono, recursos, monstros e marchas. Ao tocar um monstro, conferir seleção e expedição; validar retorno com saque e o estado de reaparecimento.
4. Conferir primeiro a coleta protegida e depois o APK assinado no mesmo beta privado. Medir fluidez em aparelhos físicos. Teste com dados simulados não prova disponibilidade ao vivo.
5. Sem novo painel ou compras. WhatsApp comercial só depois da aprovação de prontidão e da confirmação do número a publicar; pacotes VIP e Pix seguem separados.
