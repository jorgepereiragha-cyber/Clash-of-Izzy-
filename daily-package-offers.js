// Paid gems only. Each tier can be bought at most once per rolling 24-hour period,
// counting settled (approved) orders per authenticated player.
export const DAILY_PACKAGES = Object.freeze([
  Object.freeze({name:"Pacote Inicial de Eldoria",priceBRL:3.99,gems:35}),
  Object.freeze({name:"Pacote Reforço Diário de Eldoria",priceBRL:6.99,gems:65}),
  Object.freeze({name:"Pacote Diário de Eldoria",priceBRL:9.99,gems:100}),
  Object.freeze({name:"Pacote Premium Diário de Eldoria",priceBRL:49.99,gems:600}),
  Object.freeze({name:"Pacote Real Diário de Eldoria",priceBRL:150,gems:1950}),
  Object.freeze({name:"Pacote Imperial Diário de Eldoria",priceBRL:200,gems:2700}),
  Object.freeze({name:"Pacote Soberano Diário de Eldoria",priceBRL:300,gems:4200}),
  Object.freeze({name:"Pacote Lendário Diário de Eldoria",priceBRL:350,gems:5000})
]);
const packagesByName = new Map(DAILY_PACKAGES.map(item => [item.name, item]));
export const DAILY_PACKAGE_COOLDOWN_HOURS = 24;

export function isDailyPackage(name) {
  return packagesByName.has(name);
}

export function matchesDailyPackage(name, price, gems) {
  const offer = packagesByName.get(name);
  return Boolean(offer && offer.priceBRL === price && offer.gems === gems);
}

export function isRetiredPackage(kind, name) {
  return kind === "vip_package" && !isDailyPackage(name);
}

export function dailyPackageSaleError(kind, name, price, gems) {
  if (isRetiredPackage(kind, name)) {
    return {error:"Este pacote antigo foi retirado da loja.",code:"LEGACY_PACKAGE_DISABLED"};
  }
  if (kind === "vip_package" && !matchesDailyPackage(name, price, gems)) {
    return {error:"Preço ou quantidade de diamantes diverge do catálogo diário.",code:"DAILY_PACKAGE_CATALOG_MISMATCH"};
  }
  return null;
}
