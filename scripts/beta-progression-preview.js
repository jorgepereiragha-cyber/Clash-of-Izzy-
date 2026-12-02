import { DAILY_PACKAGES, DAILY_PACKAGE_COOLDOWN_HOURS } from "../daily-package-offers.js";

export function betaProgressionPreview(env) {
  if (env?.ENVIRONMENT !== "beta") return null;
  return {
    previewOnly: true,
    purchaseEnabled: false,
    packages: DAILY_PACKAGES.map(({ name, priceBRL, gems }) => ({
      name,
      price_brl: priceBRL,
      gems,
      dailyLimitHours: DAILY_PACKAGE_COOLDOWN_HOURS
    }))
  };
}
