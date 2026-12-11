import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DAILY_CYCLE,
  CALENDAR_DAYS,
  MILESTONE_DAYS,
  BACKPACK_CATEGORIES,
  calendarCells,
  milestoneTrack,
  rewardLabel,
  classifyItem,
  backpackItems,
  backpackCounts,
} from "../scripts/rewards-backpack.js";
import { DAILY_REWARDS } from "../daily-rewards.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("calendário espelha o ciclo real do servidor, sem economia nova", () => {
  assert.deepEqual(
    DAILY_CYCLE.map((reward) => ({ ...reward })),
    DAILY_REWARDS.map((reward) => ({ ...reward })),
  );
  // Quantidades valorizadas: nada de números inflados do mod.
  for (const reward of DAILY_CYCLE) {
    assert.ok(reward.gems <= 500, "dia " + reward.day);
    assert.ok(reward.wood <= 500 && reward.stone <= 500 && reward.iron <= 300);
    assert.ok(reward.heroFragments <= 1);
  }
  assert.equal(rewardLabel(DAILY_CYCLE[6]), "500 Diamantes + 1 Fragmento de herói");
});

test("calendário de 28 dias com marcos 7/14/21/28 e estados honestos", () => {
  const cells = calendarCells({ day: 3, claimed: false });
  assert.equal(cells.length, CALENDAR_DAYS);
  assert.deepEqual(cells.filter((cell) => cell.milestone).map((cell) => cell.position), [...MILESTONE_DAYS]);
  assert.deepEqual(cells.slice(0, 7).map((cell) => cell.status),
    ["claimed", "claimed", "today", "upcoming", "upcoming", "upcoming", "upcoming"]);
  // Semanas seguintes nunca fingem coleta.
  assert.ok(cells.slice(7).every((cell) => cell.status === "upcoming"));
  assert.ok(cells.every((cell) => cell.reward === DAILY_CYCLE[cell.cycleDay - 1]));
  const claimedToday = calendarCells({ day: 7, claimed: true });
  assert.equal(claimedToday[6].status, "claimed");
  const track = milestoneTrack({ day: 7, claimed: true });
  assert.equal(track.progressDays, 7);
  assert.equal(track.milestones[0].reached, true);
  assert.ok(track.milestones.slice(1).every((milestone) => !milestone.reached));
  assert.equal(milestoneTrack({ day: 1, claimed: false }).progressDays, 0);
});

test("mochila classifica itens reais por categoria e raridade", () => {
  const items = backpackItems({
    castleMaterials: { power_crystal: { name: "Cristal de Poder", description: "Cristal usado para fortalecer o Castelo." } },
    inventoryItems: [
      { item_key: "power_crystal", quantity: 2 },
      { item_key: "hero_fragment_common", quantity: 5 },
      { item_key: "death_essence", quantity: 0 },
      { item_key: "imperial_crest", quantity: 1 },
    ],
    shop: {
      items: { shield_8h: { name: "Escudo de 8 horas" }, accelerator_1h: { name: "Acelerador de 1 hora" } },
      inventory: [
        { item_id: "shield_8h", quantity: 3 },
        { item_id: "accelerator_1h", quantity: 4 },
      ],
    },
  });
  assert.equal(items.length, 5); // quantidade zero fora
  assert.equal(items[0].key, "imperial_crest"); // lendário primeiro
  assert.equal(items[0].rarity, "lendario");
  const byKey = Object.fromEntries(items.map((item) => [item.key, item]));
  assert.equal(byKey.power_crystal.category, "materiais");
  assert.equal(byKey.power_crystal.rarity, "epico");
  assert.equal(byKey.hero_fragment_common.category, "herois");
  assert.equal(byKey.shield_8h.category, "guerra");
  assert.equal(byKey.accelerator_1h.category, "acelerar");
  const counts = backpackCounts(items);
  assert.equal(counts.tudo, 5);
  assert.equal(counts.materiais, 2);
  assert.deepEqual(BACKPACK_CATEGORIES.map((category) => category.id),
    ["tudo", "materiais", "herois", "guerra", "acelerar", "outros"]);
  assert.equal(classifyItem("item_desconhecido").category, "outros");
  assert.equal(backpackItems({}).length, 0);
});

test("ícones próprios existem para recompensas, categorias e itens", async () => {
  const icons = await read("assets/art/items/icons.svg");
  for (const id of ["diamond", "wood", "stone", "iron", "fragment", "blueprint", "seal",
    "crystal", "crest", "medal", "essence", "shield", "book", "speedup", "chest", "scroll"]) {
    assert.match(icons, new RegExp('id="' + id + '"'), id);
  }
  for (const alien of ["BosMod", "Clash of Kings", "Revival"]) assert.ok(!icons.includes(alien), alien);
});

test("calendário e mochila ligados no reino, botão Coletar, cache v130+", async () => {
  const [kingdom, engagement, sw, css] = await Promise.all([
    read("kingdom.html"), read("player-engagement.js"), read("sw.js"), read("styles/rewards-backpack.css"),
  ]);
  assert.match(kingdom, /Recompensa Diária · Clash of Izzy Oficial/);
  assert.match(kingdom, /id="dailyClaim" disabled>Coletar</);
  assert.match(kingdom, /Mochila do reino · Clash of Izzy Oficial/);
  assert.match(kingdom, /\/scripts\/rewards-backpack\.js/);
  assert.match(kingdom, /\/styles\/rewards-backpack\.css/);
  assert.match(engagement, /__coiRenderDailyCalendar/);
  const cache = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1]);
  assert.ok(cache >= 130, "cache v" + cache);
  for (const asset of ["/styles/rewards-backpack.css", "/scripts/rewards-backpack.js", "/assets/art/items/icons.svg"]) {
    assert.ok(sw.includes('"' + asset + '"'), asset);
  }
  assert.match(css, /rarity-lendario/);
  assert.match(css, /#dailyClaim/);
});
