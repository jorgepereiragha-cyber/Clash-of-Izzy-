import test from "node:test";
import assert from "node:assert/strict";
import { assertBootstrapParity } from "./goat23-bootstrap-parity.mjs";
const id="00000000-0000-4000-8000-000000000001";
const other="00000000-0000-4000-8000-000000000002";
const h1="1".repeat(64),h2="2".repeat(64);
const seed=()=>({
 live:{activeVersion:id,latestUploadedVersion:id,publicRendererSha256:h1,assetsSha256:h2,bindingsSha256:h2,flagsSha256:h2,
  paymentFlags:{COMMERCIAL_SALES_ENABLED:"false",MP_PAYMENTS_ENABLED:"false",NUBANK_PIX_ENABLED:"false"}},
 proposal:{inheritFromVersion:id,deploy:false,keep_assets:true,migrations:false,flag:"PRODUCTION_MAINTENANCE_MODE",flagValue:"false"},
 observation:{servingVersionAfter:id,candidateRendererSha256:h1,candidateAssetsSha256:h2,candidateBindingsSha256:h2,candidateFlagsSha256:h2}
});
test("paridade é só revisão; não autoriza deploy",()=>assert.deepEqual(assertBootstrapParity(seed()),{recommendation:"review-only",ok:true}));
for (const [name,mutate,error] of [
 ["renderer mudou",x=>x.observation.candidateRendererSha256=h2,/renderer divergente/],
 ["flags foram repostas",x=>x.observation.candidateFlagsSha256=h1,/configuração divergente/],
 ["bindings não foram conferidos",x=>delete x.live.bindingsSha256,/associações ativas indisponível/],
 ["mudança concorrente",x=>x.live.latestUploadedVersion=other,/mais recente não é a servida/],
 ["a versão servida mudou",x=>x.observation.servingVersionAfter=other,/mudou durante/],
 ["enviar token substituiria os assets",x=>x.proposal.assets={},/substituiria/],
 ["alterar tráfego",x=>x.proposal.deploy=true,/não pode mover tráfego/],
 ["migração na primeira instalação",x=>x.proposal.migrations=true,/não pode aplicar/],
 ["trava ligada na primeira instalação",x=>x.proposal.flagValue="true",/não pode pausar/],
 ["Pix sem confirmação",x=>delete x.live.paymentFlags.NUBANK_PIX_ENABLED,/cobranças/]
]) test(name,()=>{const x=seed();mutate(x);assert.throws(()=>assertBootstrapParity(x),error)});
