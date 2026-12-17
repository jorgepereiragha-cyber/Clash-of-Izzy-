# Arven • Ecos da Fenda

[Jogar no navegador](https://arven-ecos-da-fenda-g23.dicedorbit5.chatgpt.site/)

A campanha solo abre sem login. Em **Chefe online**, entre com o ChatGPT para enfrentar um dragão com outros participantes. O aplicativo tem publicação e banco próprios. Não usa o Worker, o D1, a economia ou os logins do Clash of Izzy.

## Campanha

Escolha um dos 82 heróis no retrato. Abra o mapa local para visitar serviços, atravessar portais ou ir a um ponto de caça. Na praça, **Iniciar caça** abre o campo recomendado. Ande com o direcional ou toque no terreno. Toque no alvo ou use **Auto**. Esquive-se quando a área vermelha começar a encher.

A campanha vai até o nível 450. O duelo e o cerco da campanha são treinos contra o jogo. O progresso solo permanece neste navegador por personagem, nas chaves originais de armazenamento. Não apague os dados do site se quiser manter a campanha. Voltar à mesma caça recria o grupo, mantendo o progresso salvo.

Em **Gráficos e câmera**, a opção **Máxima** prioriza nitidez. A opção **Automática** ajusta a resolução conforme a cadência dos quadros. **Leve** usa menos partículas e texturas menores. O menu também permite controlar a distância da câmera e o contador de FPS.

## Fenda online

Uma rodada de cinco minutos é compartilhada. Cada conta pode enviar um golpe por turno de três segundos. O ataque comum vale 36, o especial vale 96 e recarrega em quatro turnos. Rebater vale 132 e só fica disponível quando o dragão ataca. A vitória encerra os golpes até a próxima rodada. O dano final é limitado à vida restante do chefe.

O servidor recebe a identidade autenticada pela hospedagem, valida cada ação e usa uma chave por rodada, participante e turno para impedir duplicações. A tabela registra uma identificação derivada por rodada, o índice do herói, a ação e o dano. O placar expõe o herói e a pontuação. O modo não grava e-mails, nomes de conta ou equipamentos da campanha. Golpes antigos são removidos em novas rodadas com atividade. Não há transferência de recursos entre os modos.

## Verificação e publicação

Use Node 24 a partir desta pasta. Instale primeiro as dependências do projeto com `npm ci` para a compilação.

```sh
npx eslint public/*.mjs server/*.mjs
node tests/validate.mjs
node tests/graphics.mjs
node tests/grounding.mjs
node tests/raid.mjs
node tests/input.mjs
node tests/valen.mjs
npm run build
```

O teste de contato verifica conexões entre volumes convexos e o solo. O teste da Fenda usa SQLite local e duas identidades fictícias. O teste da campanha verifica os sete mapas, 17 portais, 22 áreas de caça, progressão de cinco classes e retomada.

O cliente está em `public/`. O build do Vinext copia o cliente para `dist/client/` e gera o servidor a partir de `worker/index.ts` e `server/`. A hospedagem exige o vínculo D1 `DB`, migrações em `drizzle/`, arquivos públicos do cliente e autenticação nativa. Os cabeçalhos de identidade só são confiáveis atrás do serviço de autenticação da hospedagem. Use o projeto próprio do Arven para publicar. Não aplique essas migrações ao banco do Clash of Izzy.

Execute `node maps-build.mjs` após editar os mapas. Os limites inferiores são inclusivos, os superiores exclusivos. O eixo y do mapa corresponde ao eixo z do renderizador. O arquivo `materials-build.cjs` usa sharp para recriar as três texturas procedurais já incluídas.

## Créditos

Os retratos, títulos e lemas dos 65 heróis regulares, cinco de Valhalla e 12 conceitos vêm do catálogo de Clash of Izzy autorizado pelo proprietário. O Arven usa modelos de campo por classe, equipamentos e animações próprios. A licença do Three.js está em `public/vendor/LICENSE`.

## Sentinela de Valen

O desafio original permanece em [Caçada cooperativa](https://arven-ecos-da-fenda-g23.dicedorbit5.chatgpt.site/valen.html), acessível pelo menu **Chefe online**. A Sentinela é compartilhada e concede uma Medalha de Valen por conta que participou da vitória. O resultado permanece no banco. O encontro é separado das rodadas de dragões e da campanha.
