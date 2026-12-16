-- Extend existing hero loadout without changing owned items, levels or hero IDs.
-- D1 executes migrations transactionally. Do not apply remotely without schema validation.
CREATE TABLE hero_equipment_extended (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hero_id INTEGER NOT NULL REFERENCES heroes(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN ('weapon','helmet','armor','boots','accessory','leggings','amulet','insignia')),
  item_key TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  UNIQUE (hero_id, slot)
);
INSERT INTO hero_equipment_extended(id,hero_id,slot,item_key,level)
SELECT id,hero_id,slot,item_key,level FROM hero_equipment;
-- Preserve the previous AUTOINCREMENT high-water mark, even after deletion.
INSERT INTO sqlite_sequence(name,seq)
SELECT 'hero_equipment_extended',seq FROM sqlite_sequence
WHERE name='hero_equipment' AND NOT EXISTS
  (SELECT 1 FROM sqlite_sequence WHERE name='hero_equipment_extended');
UPDATE sqlite_sequence
SET seq=MAX(seq,COALESCE((SELECT seq FROM sqlite_sequence WHERE name='hero_equipment'),0))
WHERE name='hero_equipment_extended';
DROP TABLE hero_equipment;
ALTER TABLE hero_equipment_extended RENAME TO hero_equipment;
