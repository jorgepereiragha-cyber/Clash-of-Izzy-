import { sql } from "drizzle-orm";
import { sqliteTable, primaryKey, text, integer, check } from "drizzle-orm/sqlite-core";

// Valen is maintained by the pre-existing manual 0000_valen_pilot.sql migration.
export const riftHits = sqliteTable("rift_hits", {
  cycle: integer("cycle").notNull(),
  turn: integer("turn").notNull(),
  player: text("player").notNull(),
  hero: integer("hero").notNull(),
  action: text("action").notNull(),
  damage: integer("damage").notNull(),
}, t => [
  primaryKey({columns:[t.cycle,t.player,t.turn]}),
  check("hero_index", sql`${t.hero} between 0 and 81`),
  check("raid_action", sql`${t.action} in ('strike','special','parry')`),
  check("damage_range", sql`${t.damage} between 1 and 132`),
]);
