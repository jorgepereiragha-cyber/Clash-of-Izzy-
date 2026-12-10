# Prova de recuperação D1 — Preview primeiro

## O que já existia

- Bookmarks de Time Travel são capturados e arquivados antes de migrações
  (deploy protegido, recuperação seletiva, auditoria remota somente leitura).
- Export manual foi desativado: dump FTS5 não é restaurável via importação.
- Auditoria de snapshots de marcha: `d1-march-snapshot-audit.yml`, somente
  leitura, environments separados por alvo. Disparo sempre novo; nunca aprovar
  a run antiga que aguarda em produção.
- **Nenhum restore foi provado até aqui.** Bookmark capturado não é
  recuperação provada.

## Ensaio preparado (somente Preview descartável)

`scripts/d1-preview-recovery-proof.mjs`:

1. Travas antes de qualquer rede: UUID exato do Preview fixo no código,
   produção recusada explicitamente, frase de confirmação obrigatória.
2. Cria tabela sintética `d1_recovery_proof` e um marcador único do ensaio.
3. Conta snapshots de marcha em andamento e captura o bookmark.
4. Apaga somente o marcador do ensaio (dano sintético descartável).
5. Restaura o bookmark via Time Travel.
6. Exige marcador de volta exatamente uma vez e contagens preservadas.
7. Limpa o marcador e verifica a limpeza. A evidência traz só o SHA-256 do
   bookmark, nunca o bookmark nem o token.

Pré-condição operacional: Preview quiescente (sem outra prova/migração
concorrente), porque restore volta o banco inteiro ao bookmark e apaga
escritas posteriores — no Preview descartável isso é o comportamento sob
teste; em produção seria perda de escritas de jogadores.

## Ordem de disparo (quando autorizado)

1. Auditoria D1 nova (`d1-march-snapshot-audit.yml`, branch `main`, sem
   inputs): aprovar `d1-audit-preview`, conferir evidência; só depois
   aprovar `d1-audit-production` separadamente.
2. Ensaio de recuperação no Preview com token de escrita D1 do environment
   de Preview, frase de confirmação e UUID exato; exigir
   `status: recovery_proved` e `cleanup_verified: true`.
3. Repetir a auditoria de snapshots no Preview após o restore.
4. Produção: nenhum restore de ensaio. Recuperação real só com bookmark
   pré-migração, avaliação das escritas posteriores e aprovação separada.

Migração 0070 já aplicada no Preview — não reaplicar. A 0071 da loja entra
só pelo fluxo protegido, Preview primeiro, idealmente após esta prova.
