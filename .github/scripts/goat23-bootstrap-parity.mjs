import assert from "node:assert/strict";

const hex256=/^[0-9a-f]{64}$/;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const forbidden=["COMMERCIAL_SALES_ENABLED","MP_PAYMENTS_ENABLED","NUBANK_PIX_ENABLED"];
function fingerprint(value,label) {
  assert.match(value??"",hex256,label+" indisponível");
  return value;
}
function version(value,label) {
  assert.match(value??"",uuid,label+" indisponível");
  return value;
}

// Inputs are signed-off, read-only observations from verified sources. This
// helper does not query Cloudflare, upload a Version, or promote any deployment.
export function assertBootstrapParity({live,proposal,observation}) {
  const active=version(live?.activeVersion,"versão servida");
  assert.equal(live?.latestUploadedVersion,active,"a versão carregada mais recente não é a servida");
  assert.equal(observation?.servingVersionAfter,active,"a versão servida mudou durante a comparação");
  assert.equal(proposal?.inheritFromVersion,active,"a candidata deve herdar da versão servida");
  assert.equal(proposal?.deploy,false,"a proposta não pode mover tráfego");
  assert.equal(proposal?.keep_assets,true,"a proposta não pode reenviar assets");
  assert.ok(!Object.hasOwn(proposal,"assets"),"token de upload substituiria os assets atuais");
  assert.equal(proposal?.migrations,false,"a primeira instalação não pode aplicar migrações");
  assert.equal(proposal?.flag,"PRODUCTION_MAINTENANCE_MODE");
  assert.equal(proposal?.flagValue,"false","primeira instalação não pode pausar os jogadores");
  const served=fingerprint(live?.publicRendererSha256,"hash do renderer público");
  assert.equal(fingerprint(observation?.candidateRendererSha256,"hash da cópia de teste"),served,"renderer divergente");
  assert.equal(fingerprint(observation?.candidateAssetsSha256,"manifesto da cópia de teste"),
    fingerprint(live?.assetsSha256,"manifesto da versão servida"),"conjunto de assets divergente");
  assert.equal(fingerprint(observation?.candidateBindingsSha256,"associações da cópia de teste"),
    fingerprint(live?.bindingsSha256,"associações ativas"),"associações divergentes");
  assert.equal(fingerprint(observation?.candidateFlagsSha256,"configuração da cópia de teste"),
    fingerprint(live?.flagsSha256,"configuração ativa"),"configuração divergente");
  assert.ok(forbidden.every(k=>live?.paymentFlags?.[k]==="false"),"cobranças não confirmadas como desligadas");
  return {recommendation:"review-only",ok:true};
}
