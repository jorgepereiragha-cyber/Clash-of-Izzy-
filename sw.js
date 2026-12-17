const CACHE_NAME="clash-of-izzy-shell-v207";
const CORE_ASSETS=["/","/index.html","/portal.html","/assets/brand/izzy-king.webp","/assets/brand/izzy-worldmap.webp","/assets/brand/izzy-city.webp","/assets/brand/izzy-hero.webp","/assets/brand/hero-emblem.svg","/assets/brand/royal-king.webp","/account.html","/arena.html","/kingdom.html","/world.html","/world-map.js","/world-map-3d.js","/world-map-viewport.js","/scripts/march-visual-path.js","/rally-ui.js","/styles/rally.css","/styles/goat23-visual-padrao-cok.css","/events.html","/events.js","/event-catalog.js","/styles/events-hub.css","/styles/goat23-natal.css","/assets/art/events/angel-of-death.svg","/assets/art/events/valhalla.svg","/assets/art/events/wild-hunt.svg","/assets/art/events/shiva.svg","/assets/art/events/khali.svg","/assets/art/events/siege-of-eldoria.svg","/assets/art/events/champions-tournament.svg","/scripts/kingdom-3d.js","/scripts/castle-skin-visuals.js","/assets/art/buildings/icons.svg","/assets/art/hud/icons.svg","/scripts/castle-visual-upgrades.js","/scripts/castle-stage-art.js","/castle-catalog.js","/castle-vip.js","/castle-science.js","/kingdom-queue-rules.js","/march-slots.js","/city-defense-rules.js","/city-layout-rules.js","/assets/art/castle/izzy-castelo-p1.webp","/assets/art/castle/izzy-castelo-p3.webp","/assets/art/castle/izzy-castelo-p5.webp","/scripts/kingdom-quality.js","/scripts/kingdom-materials.js","/scripts/pwa-runtime.js","/styles/android-experience.css","/assets/3d/manifest.json","/assets/art/landing-kingdom.svg","/assets/art/heroes/portraits.svg","/assets/art/heroes/izzy-odin-desperto.webp","/assets/art/heroes/izzy-thor-ragnarok.webp","/assets/art/heroes/izzy-freya-vanir.webp","/assets/art/heroes/izzy-loki-caos.webp","/assets/art/heroes/izzy-rei-valhalla.webp","/assets/art/heroes/izzy-lyria-falcobruma.webp","/assets/art/heroes/izzy-arthelion-aurendal.webp","/assets/art/heroes/izzy-meridran-astrolume.webp","/assets/art/heroes/izzy-kharzun-ventobravo.webp","/assets/art/heroes/izzy-anubis.webp","/assets/art/heroes/izzy-isis.webp","/assets/art/heroes/izzy-horus.webp","/assets/art/heroes/izzy-vhaldrin.webp","/assets/art/heroes/izzy-tyren.webp","/assets/art/heroes/izzy-fenrion.webp","/assets/art/heroes/izzy-saryndra.webp","/assets/art/heroes/izzy-aurelion-auriforte.webp","/assets/art/heroes/izzy-zerya-coroasolar.webp","/assets/art/heroes/izzy-serah-valen.webp","/assets/art/heroes/izzy-beren-escamaluz.webp","/assets/art/heroes/izzy-caldor-lendaurora.webp","/assets/art/heroes/izzy-sylena-dragonave.webp","/assets/art/heroes/izzy-eryon-coracaoruna.webp","/assets/art/heroes/izzy-ivar-ferronevoa.webp","/assets/art/heroes/izzy-sekhmet.webp","/assets/art/heroes/izzy-vardek-solferro.webp","/assets/art/castle/izzy-cidade-guardioes-portoes.webp","/assets/art/equipment/izzy-grevas-valquiria.webp","/assets/art/heroes/izzy-lysandra-coronalume.webp","/assets/art/heroes/izzy-draven-corsal.webp","/assets/art/heroes/izzy-rovan-brasaferro.webp","/assets/art/heroes/izzy-veyron-escamaforte.webp","/assets/art/heroes/izzy-corvin-lumealto.webp","/assets/art/heroes/izzy-aelira-valnox.webp","/assets/art/heroes/izzy-miren-aureliar.webp","/assets/art/heroes/izzy-keldra-pratoceu.webp","/assets/art/heroes/izzy-iskaria-alvorada.webp","/assets/art/heroes/izzy-maeritha-fenixmar.webp","/assets/art/heroes/izzy-orarya-tronoalto.webp","/assets/art/heroes/izzy-amon-ra.webp","/assets/art/heroes/izzy-eldrin-setearcos.webp","/assets/art/heroes/izzy-thalia-neromanto.webp","/assets/art/heroes/izzy-kael.webp","/assets/art/heroes/izzy-maelis-pratalua.webp","/assets/art/heroes/izzy-serin-longavento.webp","/assets/art/heroes/izzy-lyss-tecevento.webp","/assets/art/heroes/izzy-adria-talhapedra.webp","/assets/art/heroes/izzy-veyla-marebrava.webp","/assets/art/heroes/izzy-garric-ventroura.webp","/assets/art/heroes/izzy-isen-roscaelo.webp","/assets/art/heroes/izzy-selene-cinderval.webp","/assets/art/heroes/izzy-tork-brumamar.webp","/assets/art/heroes/izzy-naia-cristalflo.webp","/assets/art/heroes/izzy-aeron-falcorruna.webp","/assets/art/heroes/izzy-livra-vesper.webp","/assets/art/heroes/izzy-darian-ferrovale.webp","/assets/art/heroes/izzy-torven-galopardo.webp","/assets/art/heroes/izzy-elara-ervalume.webp","/assets/art/heroes/izzy-brann-corvapedra.webp","/assets/art/heroes/izzy-ina-rosaforte.webp","/assets/art/heroes/izzy-taren-bosquedouro.webp","/assets/art/heroes/izzy-milla-valtim.webp","/assets/art/heroes/izzy-orin-pedrafria.webp","/assets/art/heroes/izzy-sela-campolume.webp","/assets/art/heroes/izzy-fenric-arcoledo.webp","/assets/art/heroes/izzy-nara-ambravia.webp","/assets/art/heroes/izzy-alden-ponteluz.webp","/assets/art/heroes/izzy-tessa-grangarda.webp","/assets/art/heroes/izzy-rurik-vinhamar.webp","/assets/art/heroes/izzy-elin-corvassol.webp","/assets/art/heroes/izzy-ciro-palhaforte.webp","/assets/art/heroes/izzy-vina-cristalina.webp","/assets/art/monsters/izzy-fera-juizo-chefe.webp","/assets/art/monsters/izzy-pantera-alebrije-chefe.webp","/assets/art/pets/izzy-corvo-odin.webp","/assets/art/pets/izzy-lobo-fenrir.webp","/assets/art/pets/izzy-pantera-alada-vip.webp","/assets/art/pets/izzy-pantera-alada-blindada-vip.webp","/assets/art/pets/izzy-fera-juizo-vip.webp","/assets/art/pets/izzy-fera-juizo-sombria-vip.webp","/assets/art/pets/izzy-guardiao-blindado-vip.webp","/assets/art/castle/izzy-castelo-guardiao-alado-vip.webp","/assets/art/castle/izzy-castelo-bastiao-primeira-pedra.webp","/assets/art/castle/izzy-castelo-torreao-vento-norte.webp","/assets/art/castle/izzy-castelo-cidadela-lago-espelhado.webp","/assets/art/castle/izzy-castelo-fortaleza-chama-serena.webp","/assets/art/castle/izzy-castelo-muralha-estrela-guia.webp","/assets/art/castle/izzy-castelo-palacio-horizonte-dourado.webp","/assets/art/castle/izzy-castelo-solar-aurendal.webp","/assets/art/castle/izzy-castelo-obsidiana-duat.webp","/assets/art/castle/izzy-castelo-trono-apocaliptico.webp","/assets/art/castle/izzy-castelo-soberano-alebrije.webp","/assets/art/castle/izzy-castelo-sol-nascente.webp","/assets/art/castle/izzy-castelo-cacador-ancestral.webp","/assets/art/castle/izzy-castelo-julgamento-eterno.webp","/assets/art/castle/izzy-castelo-abismo-violeta.webp","/assets/art/castle/izzy-castelo-tempestade-celeste.webp","/assets/art/castle/izzy-capital-do-reino.webp","/assets/art/castle/izzy-castelo-alado-soberano.webp","/assets/art/dragons/izzy-dragao-sombras-cena.webp","/assets/art/events/izzy-fera-cacada-selvagem.webp","/assets/art/equipment/izzy-coroa-real.webp","/assets/art/equipment/izzy-egide-asgard.webp","/assets/art/equipment/izzy-talisma-valquirias.webp","/assets/art/equipment/izzy-escudo-guardiao.webp","/assets/art/skins/pantheon-relics.svg","/styles/heroes.css","/engine/asset-loader.js","/engine/resource-disposal.js","/engine/texture-manager.js","/equipment-ui.html","/equipment-system.js","/equipment-styles.css","/admin.html","/valhalla-admin-ui.js","/styles/valhalla-admin.css","/valhalla-shop-ui.js","/styles/valhalla-shop.css","/player-engagement.js","/apoie.html","/navigation.js","/styles/navigation.css","/alliance.html","/styles/coi-theme.css","/styles/goat23-game-art.css","/scripts/kingdom-entity-art-boot.js","/scripts/world-map-terrain.js","/styles/skin-art.css","/scripts/skin-art.js","/styles/castle-styles.css","/styles/rewards-backpack.css","/scripts/rewards-backpack.js","/styles/troop-evolution.css","/scripts/troop-evolution.js","/styles/legendary-set.css","/scripts/legendary-set.js","/assets/art/items/icons.svg","/scripts/city-faction-styles.js","/scripts/castle-style-preview.js","/assets/art/factions/brasoes.svg","/assets/art/skins/castle-previews.svg","/styles/landing.css","/landing.js","/manifest.json","/icon-192.svg","/icon-512.svg","/favicon.svg","/logo.svg","/styles/premium-ui.css","/scripts/ambient-particles.js","/scripts/advanced-shaders.js","/offline.html","/styles/kingdom-4x-command.css","/scripts/kingdom-command-hud.js","/scripts/kingdom-command-state.js","/scripts/realtime-client.js","/market.html","/market.css","/market.js","/styles/vip-showcase.css","/scripts/vip-showcase.js","/styles/monster-dragon.css","/styles/quickshare-art.css","/scripts/quickshare-art.js","/styles/qualidade-final.css","/scripts/qualidade-final.js","/styles/hero-entrada-video.css","/scripts/hero-entrada-video.js","/scripts/monster-dragon-visual.js","/styles/march-dragon.css","/scripts/march-dragon-visual.js","/assets/art/dragons/izzy-dragao-brasa-de-arven.webp","/assets/art/dragons/izzy-dragao-garra-da-nevoa.webp","/assets/art/dragons/izzy-dragao-aurora-glacial.webp","/assets/art/dragons/izzy-dragao-furia-runica.webp","/assets/art/dragons/izzy-dragao-guardiao-esmeralda.webp","/assets/art/dragons/izzy-dragao-asa-do-abismo.webp","/assets/art/dragons/izzy-dragao-ascendente-solar.webp","/assets/art/dragons/izzy-dragao-egide-astral.webp","/assets/art/dragons/izzy-dragao-sylvanus-esmeralda.webp","/assets/art/dragons/izzy-dragao-leviathan-perola.webp","/assets/art/dragons/izzy-dragao-ferrum-bronze.webp","/assets/art/dragons/izzy-dragao-vipera-rosa.webp","/assets/art/dragons/izzy-dragao-chronos-dourado.webp","/assets/art/dragons/izzy-dragao-drakonis-prata.webp","/assets/art/dragons/izzy-dragao-crystallis-prisma.webp","/assets/art/dragons/izzy-dragao-fenriris-gelo.webp","/assets/art/dragons/izzy-dragao-nyx-sombra.webp","/assets/art/dragons/izzy-dragao-brimstone-fogo.webp","/assets/art/dragons/izzy-dragao-ragnarok-cosmico.webp","/assets/art/dragons/izzy-dragao-vip-dourado-castelo.webp","/assets/art/dragons/izzy-dragao-vip-celestial-branco.webp","/assets/art/dragons/izzy-dragao-vip-vulcanico-lava.webp","/assets/art/dragons/izzy-dragao-vip-cristal-esmeralda.webp","/assets/art/dragons/izzy-dragao-vip-neon.webp","/assets/art/dragons/izzy-dragao-vip-azul-mares.webp","/assets/art/dragons/izzy-dragao-vip-areias.webp","/assets/art/equipment/izzy-kit-soberano-diamante-vip.webp","/assets/art/equipment/izzy-kit-soberano-ouro-vip.webp","/assets/art/equipment/izzy-kit-soberano-roxo-vip.webp","/assets/art/equipment/izzy-kit-soberano-prata-vip.webp","/scripts/kingdom-2d-art-atlas.js","/assets/art/eldoria/hud.svg","/assets/art/eldoria/monsters.svg","/assets/art/eldoria/legendary-forge.svg","/scripts/kingdom-visual-boot.js","/scripts/kingdom-visual-preferences.js","/scripts/world-map-visual-boot.js","/assets/art/izzy-altar-convocacao.webp","/assets/art/maps/izzy-mapa-mundo-pintado.webp","/assets/art/maps/izzy-mapa-reino-soberano.webp","/assets/art/maps/izzy-mapa-estrategico-soberano.webp","/assets/art/monsters/izzy-lobo-cinzas-retrato.webp","/assets/art/monsters/izzy-lobo-cinzas-anciao.webp","/assets/art/events/izzy-lobo-cinzas-evento.webp","/assets/art/events/izzy-lobo-cinzas-paisagem.webp","/assets/art/monsters/izzy-monstro-goblin-saqueador.webp","/assets/art/monsters/izzy-monstro-lobo-atroz.webp","/assets/art/monsters/izzy-monstro-esqueleto-guerreiro.webp","/assets/art/monsters/izzy-monstro-troll-montanha.webp","/assets/art/monsters/izzy-monstro-grifo-real.webp","/assets/art/monsters/izzy-monstro-golem-magma.webp","/assets/art/monsters/izzy-monstro-hidra-veneno.webp","/assets/art/equipment/izzy-epico-arma.webp","/assets/art/equipment/izzy-epico-elmo.webp","/assets/art/equipment/izzy-epico-armadura.webp","/assets/art/equipment/izzy-epico-botas.webp","/assets/art/equipment/izzy-epico-luvas.webp","/assets/art/equipment/izzy-epico-amuleto.webp","/assets/art/equipment/izzy-epico-anel.webp","/assets/art/equipment/izzy-epico-escudo.webp","/assets/art/equipment/izzy-abismo-violeta-amuleto-anel-vip.webp","/assets/art/equipment/izzy-abismo-violeta-espadas-vip.webp","/assets/art/equipment/izzy-abismo-violeta-armadura-vip.webp","/assets/art/equipment/izzy-abismo-violeta-elmo-luvas-vip.webp","/assets/art/equipment/izzy-abismo-violeta-escudo-botas-vip.webp","/assets/art/equipment/izzy-abismo-violeta-golem-vip.webp","/assets/art/equipment/izzy-abismo-violeta-hidra-vip.webp","/assets/art/equipment/izzy-abismo-violeta-lobo-cinzas-vip.webp","/assets/art/equipment/izzy-abismo-violeta-cavaleiro-vip.webp","/assets/art/equipment/izzy-abismo-violeta-mago-vip.webp","/assets/art/equipment/izzy-abismo-violeta-rogue-vip.webp","/assets/art/equipment/izzy-abismo-violeta-set-completo-vip.webp","/assets/art/skins/common.svg","/assets/art/skins/rare-epic.svg","/assets/art/skins/norse.svg","/assets/art/skins/seasonal.svg","/assets/art/skins/legendary-fusion.svg","/termos.html","/reembolso.html","/privacidade.html","/assets/art/izzy-banner-loja-vip-herois.webp","/assets/art/izzy-banner-site-oficial.webp","/assets/art/izzy-banner-site-oficial-leve.webp","/assets/art/izzy-banner-site-por-do-sol.webp","/assets/art/izzy-banner-site-por-do-sol-leve.webp","/assets/art/maps/izzy-mapa-mundo-pintado-grande.webp"];
CORE_ASSETS.push("/scripts/scene-controls.js","/styles/scene-controls.css","/scripts/world-chat-ui.js");
CORE_ASSETS.push("/assets/art/skins/common.svg", "/assets/art/skins/rare-epic.svg", "/assets/art/skins/norse.svg", "/assets/art/skins/seasonal.svg", "/assets/art/skins/legendary-fusion.svg");
CORE_ASSETS.push("/termos.html","/reembolso.html","/privacidade.html","/assets/art/izzy-banner-loja-vip-herois.webp");
CORE_ASSETS.push("/assets/art/izzy-banner-site-oficial.webp","/assets/art/izzy-banner-site-oficial-leve.webp","/assets/art/izzy-banner-site-por-do-sol.webp","/assets/art/izzy-banner-site-por-do-sol-leve.webp");
// Fallback leve do evento fica disponível offline; a capa WebP continua sob demanda.
CORE_ASSETS.push("/assets/art/events/festa-luzes-inverno.svg");
// Monstros do mapa (10 retratos próprios): precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/monsters/izzy-monstro-javali-ferro.webp","/assets/art/monsters/izzy-monstro-javali-ferro-anciao.webp","/assets/art/monsters/izzy-monstro-urso-geada.webp","/assets/art/monsters/izzy-monstro-urso-geada-anciao.webp","/assets/art/monsters/izzy-monstro-serpe-pantano.webp","/assets/art/monsters/izzy-monstro-serpe-pantano-ancia.webp","/assets/art/monsters/izzy-monstro-guardiao-pedra.webp","/assets/art/monsters/izzy-monstro-guardiao-pedra-anciao.webp","/assets/art/monsters/izzy-monstro-draco-brasas.webp","/assets/art/monsters/izzy-monstro-draco-brasas-anciao.webp");
// Marcha no mapa: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/scripts/march-presentation.js","/styles/march-presentation.css");
// Edifícios da cidade: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/city-buildings-catalog.js","/scripts/city-buildings-panel.js","/styles/city-buildings.css");
// Castelos celestiais P1–P7: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/castle/izzy-castelo-celestial-p1.webp","/assets/art/castle/izzy-castelo-celestial-p2.webp","/assets/art/castle/izzy-castelo-celestial-p3.webp","/assets/art/castle/izzy-castelo-celestial-p4.webp","/assets/art/castle/izzy-castelo-celestial-p5.webp","/assets/art/castle/izzy-castelo-celestial-p6.webp","/assets/art/castle/izzy-castelo-celestial-p7-svip.webp");
// Asas celestiais T1–T7 e Coleção de Asas VIP: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/equipment/izzy-asa-celestial-t1.webp","/assets/art/equipment/izzy-asa-celestial-t2.webp","/assets/art/equipment/izzy-asa-celestial-t3.webp","/assets/art/equipment/izzy-asa-celestial-t4.webp","/assets/art/equipment/izzy-asa-celestial-t5.webp","/assets/art/equipment/izzy-asa-celestial-t6-svip.webp","/assets/art/equipment/izzy-asa-celestial-t7-svip.webp","/assets/art/equipment/izzy-asa-vip-r1c2.webp","/assets/art/equipment/izzy-asa-vip-r1c3.webp","/assets/art/equipment/izzy-asa-vip-r1c4.webp","/assets/art/equipment/izzy-asa-vip-r1c5.webp","/assets/art/equipment/izzy-asa-vip-r1c6.webp","/assets/art/equipment/izzy-asa-vip-r2c1.webp","/assets/art/equipment/izzy-asa-vip-r2c2.webp","/assets/art/equipment/izzy-asa-vip-r2c4.webp","/assets/art/equipment/izzy-asa-vip-r2c5.webp","/assets/art/equipment/izzy-asa-vip-r2c6.webp","/assets/art/equipment/izzy-asa-vip-r3c1.webp","/assets/art/equipment/izzy-asa-vip-r3c2.webp","/assets/art/equipment/izzy-asa-vip-r3c4.webp","/assets/art/equipment/izzy-asa-vip-r3c5.webp","/assets/art/equipment/izzy-asa-vip-r3c6.webp","/assets/art/equipment/izzy-asa-vip-r4c1.webp","/assets/art/equipment/izzy-asa-vip-r4c2.webp","/assets/art/equipment/izzy-asa-vip-r4c3.webp","/assets/art/equipment/izzy-asa-vip-r4c4.webp","/assets/art/equipment/izzy-asa-vip-r4c6.webp","/assets/art/equipment/izzy-asa-vip-r5c1.webp","/assets/art/equipment/izzy-asa-vip-r5c2.webp","/assets/art/equipment/izzy-asa-vip-r5c3.webp","/assets/art/equipment/izzy-asa-vip-r5c4.webp","/assets/art/equipment/izzy-asa-vip-r5c5.webp","/assets/art/equipment/izzy-asa-vip-r6c1.webp","/assets/art/equipment/izzy-asa-vip-r6c2.webp","/assets/art/equipment/izzy-asa-vip-r6c4.webp","/assets/art/equipment/izzy-asa-vip-r6c6.webp");
// Tropas pintadas por faixa T1–T19: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/scripts/troop-art.js","/assets/art/troops/izzy-tropa-infantaria-faixa1.webp","/assets/art/troops/izzy-tropa-infantaria-faixa2.webp","/assets/art/troops/izzy-tropa-infantaria-faixa3.webp","/assets/art/troops/izzy-tropa-infantaria-faixa4.webp","/assets/art/troops/izzy-tropa-infantaria-faixa5.webp","/assets/art/troops/izzy-tropa-infantaria-faixa6.webp","/assets/art/troops/izzy-tropa-infantaria-faixa7.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa1.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa2.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa3.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa4.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa5.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa6.webp","/assets/art/troops/izzy-tropa-cavalaria-faixa7.webp","/assets/art/troops/izzy-tropa-arquearia-faixa1.webp","/assets/art/troops/izzy-tropa-arquearia-faixa2.webp","/assets/art/troops/izzy-tropa-arquearia-faixa3.webp","/assets/art/troops/izzy-tropa-arquearia-faixa4.webp","/assets/art/troops/izzy-tropa-arquearia-faixa5.webp","/assets/art/troops/izzy-tropa-arquearia-faixa6.webp","/assets/art/troops/izzy-tropa-arquearia-faixa7.webp","/assets/art/troops/izzy-tropa-cerco-faixa1.webp","/assets/art/troops/izzy-tropa-cerco-faixa2.webp","/assets/art/troops/izzy-tropa-cerco-faixa3.webp","/assets/art/troops/izzy-tropa-cerco-faixa4.webp","/assets/art/troops/izzy-tropa-cerco-faixa5.webp","/assets/art/troops/izzy-tropa-cerco-faixa6.webp","/assets/art/troops/izzy-tropa-cerco-faixa7.webp");
// Formações especializadas: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/troops/izzy-formacao-milicia-fronteira.webp","/assets/art/troops/izzy-formacao-machado-mercenario.webp","/assets/art/troops/izzy-formacao-lanceiros-vigia.webp","/assets/art/troops/izzy-formacao-mercenarios.webp","/assets/art/troops/izzy-formacao-muralha-escudos.webp","/assets/art/troops/izzy-formacao-alabardeiros.webp","/assets/art/troops/izzy-formacao-espadachins-aco.webp","/assets/art/troops/izzy-formacao-guarda-elite.webp","/assets/art/troops/izzy-formacao-cavalaria-leve.webp","/assets/art/troops/izzy-formacao-lanceiros-montados.webp","/assets/art/troops/izzy-formacao-cavalaria-patrulha.webp","/assets/art/troops/izzy-formacao-cavaleiros-estandarte.webp","/assets/art/troops/izzy-formacao-escudeiros-cerco.webp","/assets/art/troops/izzy-formacao-arqueiros-cavalo.webp","/assets/art/troops/izzy-formacao-arqueiros.webp","/assets/art/troops/izzy-formacao-besteiros.webp","/assets/art/troops/izzy-formacao-cavalaria-alada.webp","/assets/art/troops/izzy-formacao-cavaleiros-grifo.webp","/assets/art/troops/izzy-formacao-lanceiros-deserto.webp","/assets/art/troops/izzy-formacao-cavaleiros-prata.webp","/assets/art/troops/izzy-formacao-ariete-blindado.webp","/assets/art/troops/izzy-formacao-balista-cerco.webp","/assets/art/troops/izzy-formacao-trabuco.webp","/assets/art/troops/izzy-formacao-torre-cerco.webp","/assets/art/troops/izzy-formacao-infantaria-dourada.webp","/assets/art/troops/izzy-formacao-cavalaria-dourada.webp","/assets/art/troops/izzy-formacao-arquearia-dourada.webp","/assets/art/troops/izzy-formacao-canhao-dourado.webp");
// Magos pintados por elemento e faixa: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/troops/izzy-mago-fogo-faixa1.webp","/assets/art/troops/izzy-mago-fogo-faixa2.webp","/assets/art/troops/izzy-mago-fogo-faixa3.webp","/assets/art/troops/izzy-mago-fogo-faixa4.webp","/assets/art/troops/izzy-mago-fogo-faixa5.webp","/assets/art/troops/izzy-mago-fogo-faixa6.webp","/assets/art/troops/izzy-mago-fogo-faixa7.webp","/assets/art/troops/izzy-mago-gelo-faixa1.webp","/assets/art/troops/izzy-mago-gelo-faixa2.webp","/assets/art/troops/izzy-mago-gelo-faixa3.webp","/assets/art/troops/izzy-mago-gelo-faixa4.webp","/assets/art/troops/izzy-mago-gelo-faixa5.webp","/assets/art/troops/izzy-mago-gelo-faixa6.webp","/assets/art/troops/izzy-mago-gelo-faixa7.webp","/assets/art/troops/izzy-mago-raio-faixa1.webp","/assets/art/troops/izzy-mago-raio-faixa2.webp","/assets/art/troops/izzy-mago-raio-faixa3.webp","/assets/art/troops/izzy-mago-raio-faixa4.webp","/assets/art/troops/izzy-mago-raio-faixa5.webp","/assets/art/troops/izzy-mago-raio-faixa6.webp","/assets/art/troops/izzy-mago-raio-faixa7.webp","/assets/art/troops/izzy-mago-cura-faixa1.webp","/assets/art/troops/izzy-mago-cura-faixa2.webp","/assets/art/troops/izzy-mago-cura-faixa3.webp","/assets/art/troops/izzy-mago-cura-faixa4.webp","/assets/art/troops/izzy-mago-cura-faixa5.webp","/assets/art/troops/izzy-mago-cura-faixa6.webp","/assets/art/troops/izzy-mago-cura-faixa7.webp");
// Edifícios pintados recortados da folha oficial: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/buildings/izzy-edificio-quartel-infantaria.webp","/assets/art/buildings/izzy-edificio-estabulo-cavalaria.webp","/assets/art/buildings/izzy-edificio-campo-arquearia.webp","/assets/art/buildings/izzy-edificio-oficina-cerco.webp","/assets/art/buildings/izzy-edificio-academia.webp","/assets/art/buildings/izzy-edificio-mercador-viajante.webp","/assets/art/buildings/izzy-edificio-covil-dragoes.webp","/assets/art/buildings/izzy-edificio-salao-guerra.webp","/assets/art/buildings/izzy-edificio-embaixada.webp","/assets/art/buildings/izzy-edificio-forja.webp","/assets/art/buildings/izzy-edificio-torre-vigia.webp","/assets/art/buildings/izzy-edificio-armazem.webp","/assets/art/buildings/izzy-edificio-muralha-portao.webp","/assets/art/buildings/izzy-edificio-torre-cristal.webp","/assets/art/buildings/izzy-edificio-castelo-bandeiras-vip.webp","/assets/art/buildings/izzy-edificio-muralha-balista-vip.webp","/assets/art/buildings/izzy-edificio-mina-mitril.webp","/assets/art/buildings/izzy-edificio-hospital.webp","/assets/art/buildings/izzy-edificio-taverna.webp","/assets/art/buildings/izzy-edificio-fazenda.webp","/assets/art/buildings/izzy-edificio-serraria.webp","/assets/art/buildings/izzy-edificio-mina-ferro.webp");
// Ampulhetas de aceleração pintadas: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-aceleracao-8h.webp","/assets/art/items/izzy-aceleracao-12h.webp","/assets/art/items/izzy-aceleracao-24h.webp","/assets/art/items/izzy-aceleracao-3d.webp");
// Aceleradores de Marcha pintados: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-acelerador-marcha-1.webp","/assets/art/items/izzy-acelerador-marcha-2.webp","/assets/art/items/izzy-acelerador-marcha-3.webp","/assets/art/items/izzy-acelerador-marcha-supremo.webp");
// Baús de Diamantes e de Ouro pintados: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-bau-diamantes.webp","/assets/art/items/izzy-bau-ouro.webp");
// Itens de evolução de tropas pintados: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-item-pergaminho-evolucao.webp","/assets/art/items/izzy-item-insignia-elite.webp","/assets/art/items/izzy-item-cristal-guerra.webp","/assets/art/items/izzy-item-estandarte-promocao.webp");
// Folha da aliança pintada: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-alianca-forte.webp","/assets/art/items/izzy-alianca-brasao-guerra.webp","/assets/art/items/izzy-alianca-estandarte.webp","/assets/art/items/izzy-alianca-torre-vigia.webp");
// Prêmios de monstro pintados: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-premio-monstro-trofeu.webp","/assets/art/items/izzy-premio-monstro-presa.webp","/assets/art/items/izzy-premio-monstro-escama.webp","/assets/art/items/izzy-premio-monstro-bau.webp");
// Folha do trono pintada: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-trono-imperial.webp","/assets/art/items/izzy-trono-coroa-soberano.webp","/assets/art/items/izzy-trono-cetro-real.webp","/assets/art/items/izzy-trono-salao.webp");
// Conjuntos de trono Gelo e Dragão pintados: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-trono-gelo.webp","/assets/art/items/izzy-trono-gelo-coroa.webp","/assets/art/items/izzy-trono-gelo-cetro.webp","/assets/art/items/izzy-trono-gelo-salao.webp","/assets/art/items/izzy-trono-dragao.webp","/assets/art/items/izzy-trono-dragao-coroa.webp","/assets/art/items/izzy-trono-dragao-cetro.webp","/assets/art/items/izzy-trono-dragao-salao.webp");
// Trono de Gelo no centro do mapa: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/scripts/ice-throne-center.js");
CORE_ASSETS.push("/assets/art/maps/izzy-mapa-mundial-oficial.webp","/assets/art/castle/izzy-trono-imperial.webp");
// Regra de aliança nos eventos do reino: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/scripts/kingdom-events-rules.js");
// Folha de Natal pintada + ativacao preparada: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-natal-arvore-real.webp","/assets/art/items/izzy-natal-presente-real.webp","/assets/art/items/izzy-natal-rena-guerra.webp","/assets/art/items/izzy-natal-castelo-nevado.webp","/scripts/christmas-activation.js");
// Itens do reino pintados: precache opcional, fora do shell essencial.
// Itens do reino pintados: precache opcional, fora do shell essencial.
CORE_ASSETS.push("/assets/art/items/izzy-item-recursos.webp","/assets/art/items/izzy-item-escudo.webp","/assets/art/items/izzy-item-teleporte.webp","/assets/art/items/izzy-item-reconhecimento.webp","/assets/art/items/izzy-item-ataque.webp","/assets/art/items/izzy-item-defesa.webp","/assets/art/items/izzy-item-expansao.webp","/assets/art/items/izzy-item-vip.webp","/assets/art/items/izzy-item-chave-bau.webp","/assets/art/items/izzy-item-construtor.webp","/assets/art/items/izzy-item-exp-heroi.webp","/assets/art/items/izzy-item-moedas-ouro.webp","/assets/art/items/izzy-item-acel-pesquisa.webp","/assets/art/items/izzy-item-acel-treino.webp","/assets/art/items/izzy-item-acel-cura.webp");
// Arte oficial dos presentes por correio (moldura dourada na tela do correio).
CORE_ASSETS.push("/assets/art/izzy-boas-vindas-pacote.webp","/assets/art/seals/izzy-selo-pioneiro.webp","/assets/art/izzy-throne.webp","/assets/art/dragons/izzy-dragao-egide-astral.webp","/assets/art/castle/izzy-castelo-p3.webp");
// As ilustrações sazonais são baixadas quando solicitadas, fora do shell inicial.
// O shell 2D mínimo deve ser atômico: se falhar, o Service Worker antigo
// continua ativo. Three.js e imagens são opcionais e nunca bloqueiam a instalação.
async function precacheApplicationShell() {
 const cache = await caches.open(CACHE_NAME);
 const required = ["/index.html", "/kingdom.html", "/offline.html"];
 // Cache.addAll does not honor Cache-Control: private/no-store or Set-Cookie.
 // Fetch anonymously and inspect *each response* before writing to storage.
 // A rejected essential response blocks this SW install; the older SW remains active.
 for (const path of required) {
  // Allow same-origin canonical redirects (/index.html -> /index), but never cache an external response.
  const response = await fetch(path, { cache: "no-store", credentials: "omit" });
  if (!canStoreResponse(response)) throw new Error("Shell essencial nao armazenavel: " + path);
  await cache.put(path, response.clone());
 }
 const manifestPath = "/vendor/three/asset-manifest.json";
 let vendorAssets = [];
 try {
  const response = await fetch(manifestPath, { cache: "no-store", credentials: "omit" });
  if (!response.ok) throw new Error("Manifesto Three.js local indisponível.");
  const manifest = await response.json();
  if (manifest?.format !== 1 || manifest?.threeVersion !== "0.187.0" || !Array.isArray(manifest.assets)
    || !manifest.assets.every(path => typeof path === "string" && path.startsWith("/vendor/three/") && !path.includes(".."))) {
   throw new Error("Manifesto Three.js inválido ou incompatível.");
  }
  vendorAssets = [manifestPath, ...manifest.assets];
 } catch (error) {
  console.warn("Clash of Izzy: pré-cache 3D opcional indisponível.", String(error));
 }
 // Arte pesada entra sob demanda pelo cache runtime; bloquear a instalacao
 // com centenas de WebP atrasava a ativacao no Android. So o shell leve
 // (documentos, manifest, CSS/JS centrais e capa) e precacheado aqui.
 const essential = ["/manifest.json","/offline.html","/portal.html","/assets/art/landing-kingdom.svg","/assets/art/skins/pantheon-relics.svg","/scripts/pwa-runtime.js","/styles/android-experience.css","/event-catalog.js","/styles/events-hub.css","/assets/art/events/shiva.svg","/assets/art/events/khali.svg","/market.html","/market.js","/assets/art/izzy-banner-site-oficial-leve.webp","/icon-192.svg","/icon-512.svg","/favicon.svg","/styles/coi-theme.css","/styles/navigation.css","/navigation.js","/styles/goat23-game-art.css","/scripts/kingdom-entity-art-boot.js","/scripts/world-map-terrain.js","/styles/skin-art.css","/scripts/skin-art.js","/assets/art/skins/castle-previews.svg","/scripts/realtime-client.js"];
 const optional = [...new Set([...essential.filter(path => CORE_ASSETS.includes(path) && !required.includes(path)), ...vendorAssets])];
 let failures = 0;
 // Limitar a 4 downloads simultâneos para evitar picos no Android.
 for (let index = 0; index < optional.length; index += 8) {
  const results = await Promise.allSettled(optional.slice(index, index + 8).map(async path => {
   // Cache.addAll() não verifica Cache-Control; nunca salvar páginas privadas.
   const response = await fetch(path, { cache: "no-store", credentials: "omit" });
   if (!canStoreResponse(response)) throw new Error("Recurso não armazenável.");
   await cache.put(path, response.clone());
  }));
  failures += results.filter(result => result.status === "rejected").length;
 }
 if (failures) console.warn("Clash of Izzy: recursos opcionais não armazenados:", failures);
 await self.skipWaiting();
}
self.addEventListener("install", event => {
 event.waitUntil(precacheApplicationShell());
});

// Keep application navigation available offline without caching arbitrary same-origin
// responses, authorization-bearing requests or URLs containing user-supplied parameters.
const RUNTIME_CACHE_NAME = CACHE_NAME.replace("clash-of-izzy-shell-", "clash-of-izzy-runtime-");
const RUNTIME_CACHE_MAX_ENTRIES = 64;
const RUNTIME_ASSET_PATTERN = /\.(?:glb|gltf|bin|ktx2|png|jpe?g|webp|avif|svg|wasm|js|css)$/i;

// Cloudflare serves .html assets at clean URLs (e.g. /kingdom.html -> /kingdom).
// Match only explicitly listed public shell pages, never arbitrary paths.
function shellCacheKey(pathname) {
  if (CORE_ASSETS.includes(pathname)) return pathname;
  const bare = pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const htmlPath = bare + ".html";
  return CORE_ASSETS.includes(htmlPath) ? htmlPath : null;
}
function isShellPath(pathname) {
  return shellCacheKey(pathname) !== null;
}

function isRuntimeAsset(pathname) {
  return (pathname.startsWith("/assets/") || pathname.startsWith("/vendor/three/")) && RUNTIME_ASSET_PATTERN.test(pathname);
}

function canStoreResponse(response) {
  if (!response || response.status !== 200 || response.type !== "basic") return false;
  // Both static files and redirected canonical URLs must remain on this Worker origin.
  if (response.url) {
    try { if (new URL(response.url).origin !== self.location.origin) return false; }
    catch { return false; }
  }
  const directives = response.headers.get("cache-control") || "";
  if (/(?:^|,)\s*(?:private|no-store|no-cache)\b/i.test(directives)) return false;
  if (response.headers.has("set-cookie")) return false;
  return true;
}

async function limitRuntimeCache(cache) {
  const keys = await cache.keys();
  const surplus = keys.length - RUNTIME_CACHE_MAX_ENTRIES;
  for (let index = 0; index < surplus; index += 1) {
    await cache.delete(keys[index]);
  }
}

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => (
          (key.startsWith("clash-of-izzy-shell-") && key !== CACHE_NAME)
          || (key.startsWith("clash-of-izzy-runtime-") && key !== RUNTIME_CACHE_NAME)
        ))
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("Authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        // Never persist live navigation HTML. It may contain account data, and
        // the browser intentionally hides Set-Cookie from Response.headers.
        // The anonymous install snapshot supplies the offline shell instead.
        return await fetch(request);
      } catch {
        // The shell is stored under pathname only. Client-side routes retain
        // their query parameters in the browser even while offline.
        return (await caches.match(shellCacheKey(url.pathname) || url.pathname, { cacheName: CACHE_NAME })) ||
          (await caches.match("/offline.html", { cacheName: CACHE_NAME })) ||
          new Response("Sem conexão. Reconecte-se para abrir o Clash of Izzy.", {
            status: 503, headers: { "content-type": "text/plain; charset=utf-8" }
          });
      }
    })());
    return;
  }

  // Realtime liveness is release-critical. Never prefer a cached module online
  // or mask an explicit server/Access refusal with an older successful response.
  if (url.pathname === "/scripts/realtime-client.js" && !url.search) {
    event.respondWith((async () => {
      try {
        return await fetch(request, { cache: "no-store" });
      } catch {
        return (await caches.match(url.pathname, { cacheName: CACHE_NAME })) ||
          new Response("Realtime client unavailable", { status: 503 });
      }
    })());
    return;
  }

  // The shell is precached at install. Only bounded static assets may be added
  // at runtime, avoiding unbounded query variants and accidental private data.
  if (url.search || (!isShellPath(url.pathname) && !isRuntimeAsset(url.pathname))) return;
  event.respondWith((async () => {
    const cacheKey = shellCacheKey(url.pathname) || url.pathname;
    const runtime = isRuntimeAsset(url.pathname) && !isShellPath(url.pathname);
    const activeCacheName = runtime ? RUNTIME_CACHE_NAME : CACHE_NAME;
    // Three.js is precached in this release's shell, even though a miss is
    // stored on demand in its runtime cache. Never search older caches.
    const fromCurrentShell = runtime && url.pathname.startsWith("/vendor/three/");
    const cached = (fromCurrentShell && await caches.match(cacheKey, { cacheName: CACHE_NAME })) ||
      await caches.match(cacheKey, { cacheName: activeCacheName });
    if (cached) return cached;
    const response = await fetch(request);
    // Avoid persisting live HTML via fetch('/kingdom') either: only the
    // anonymous install can write HTML into the shell cache.
    const isHtmlDocument = cacheKey === "/" || cacheKey.endsWith(".html");
    if (!isHtmlDocument && canStoreResponse(response)) {
      try {
        const cache = await caches.open(activeCacheName);
        await cache.put(cacheKey, response.clone());
        if (runtime) await limitRuntimeCache(cache);
      } catch {
        // Cache errors must not block the successfully fetched static resource.
      }
    }
    return response;
  })());
});
