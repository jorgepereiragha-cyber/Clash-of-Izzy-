import test from "node:test";
import assert from "node:assert/strict";
import { betaProgressionPreview } from "../scripts/beta-progression-preview.js";
import { DAILY_PACKAGES } from "../daily-package-offers.js";
import { betaPaymentDisabled } from "../beta-access.js";

test("beta previews only canonical daily offers without exposing purchase IDs",()=>{
  const env={ENVIRONMENT:"beta",LEVEL_PACKS_ENABLED:"true",MASTER_PACK_ENABLED:"true"};
  const preview=betaProgressionPreview(env);
  assert.equal(preview.previewOnly,true);
  assert.equal(preview.purchaseEnabled,false);
  assert.deepEqual(preview.packages,DAILY_PACKAGES.map(offer=>({
    name:offer.name,price_brl:offer.priceBRL,gems:offer.gems,dailyLimitHours:24
  })));
  assert.equal(betaProgressionPreview({ENVIRONMENT:"production"}),null);
  assert.equal(betaPaymentDisabled("/api/store/purchase-request","POST",env),true);
});
