# Eldoria Beta Next — núcleo isolado

Um Worker, um Durable Object SQLite, interface web mobile, sem D1 antigo, pagamentos, cron ou dependências de deploy legadas. Reutiliza os catálogos canônicos de heróis e dragões e a função de coordenadas compartilhadas. Mapa 2D simplificado com cinco novos pontos de coleta, não é reprodução integral do mapa visual antigo. 11 tropas com treinamento básico; heróis e dragões selecionáveis livremente para teste. Limite de cadastro: 300 contas (não certifica 300 simultâneas). Não inclui combate, alianças, APK ou multiplayer de combate. O objeto único simplifica consistência, mas exige teste de carga antes de ampliar.

## Conexão Cloudflare

Mesmo account/plano contratado. No painel Workers & Pages, criar Worker novo chamado `eldoria-beta-next` e conectar o repositório, branch `eldoria-beta-rebuild`, diretório raiz de build `beta-next`, comando de build `npm test && npm run build`, comando de deploy `npx wrangler deploy`. Instalação npm no diretório beta-next. Não conectar à aplicação antiga. Configurar secret de runtime `BETA_INVITE` (mínimo 16 caracteres aleatórios; nunca registrar em Git). Configuração Wrangler cria/binda o Durable Object SQLite durante o primeiro deploy, sem UUID D1 manual. Verificar /api/health, registrationConfigured, cadastro, recuperação, logout, persistência e coleta em dispositivo real. O novo endereço é fornecido pelo painel depois do deploy, não presumir que exista. Se a integração Git não estiver disponível, usar CLI autenticada em beta-next: npm install, npm run check, npm run deploy, npx wrangler secret put BETA_INVITE.

## Segurança / operação

Credencial de recuperação de alta entropia mostrada uma vez, hash no SQLite, sessão HttpOnly Secure SameSite Strict, expiração sete dias, novo login invalida sessão anterior. Convite obrigatório e cadastro limitado; compartilhamento de convite não impede abuso, portanto manter acesso restrito. Ações com revisão otimista e transação síncrona. Sem dados antigos importados. Não desligar ou excluir recursos antigos antes de validar acesso ao novo Worker e confirmar exatamente os recursos a remover. O projeto antigo continua no GitHub.

## Verificação local

cd beta-next; npm install; npm test; npm run build; npm run check. Para teste local HTTPS, configurar convite em .dev.vars (não versionado); validar cookie Secure no navegador. Nenhuma publicação é realizada pela CI de PR.

## Pipeline protegido de conexão
O workflow Eldoria Beta Next - connect isolated Cloudflare executa smoke HTTP com SQLite local e, somente após sucesso, usa o ambiente existente beta-infrastructure, conta e token beta. Não usa token de produção, não altera o Worker antigo. Respeita as regras de aprovação do ambiente. Se o token não autorizar o novo Worker, o deploy falha sem tentar credencial alternativa. O secret opcional ELDORIA_NEXT_INVITE do ambiente configura BETA_INVITE; sem ele o cadastro fica fechado até configurar no painel. O smoke remoto exige a identidade SHA e cadastro configurado; não cria contas reais. Escolher somente um mecanismo de publicação (pipeline GitHub ou Workers Builds), não ambos.
