-- Isolated additive overflow accounting. Requires 0025 and 0051.
-- Do not enable routes or run against production before schema and remote QA.
CREATE TABLE kingdom_resource_reserves (
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 resource TEXT NOT NULL CHECK(resource IN ('food','wood','stone','iron','gold')),
 amount INTEGER NOT NULL DEFAULT 0 CHECK(typeof(amount)='integer' AND amount BETWEEN 0 AND 9007199254740991),
 PRIMARY KEY(kingdom_id,resource)
);
CREATE TABLE resource_reserve_operations (
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('settlement','transfer')),
 request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 128),
 resource TEXT NOT NULL CHECK(resource IN ('food','wood','stone','iron','gold')),
 expedition_id TEXT UNIQUE REFERENCES resource_expeditions(id),
 revision INTEGER,
 at_seconds INTEGER NOT NULL CHECK(typeof(at_seconds)='integer' AND at_seconds>=0),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 0 AND 9007199254740991),
 warehouse_credit INTEGER NOT NULL CHECK(typeof(warehouse_credit)='integer' AND warehouse_credit>=0),
 reserve_delta INTEGER NOT NULL CHECK(typeof(reserve_delta)='integer'),
 warehouse_before INTEGER NOT NULL CHECK(typeof(warehouse_before)='integer' AND warehouse_before>=0),
 reserve_before INTEGER NOT NULL CHECK(typeof(reserve_before)='integer' AND reserve_before>=0),
 capacity INTEGER NOT NULL CHECK(typeof(capacity)='integer' AND capacity>=0),
 PRIMARY KEY(kingdom_id,kind,request_id),
 CHECK(warehouse_credit<=MAX(0,capacity-warehouse_before)),
 CHECK((kind='settlement' AND expedition_id IS NOT NULL AND request_id=expedition_id AND revision IS NOT NULL AND resource<>'gold' AND amount>0 AND reserve_delta>=0 AND amount=warehouse_credit+reserve_delta) OR
       (kind='transfer' AND expedition_id IS NULL AND revision IS NULL AND amount=warehouse_credit AND reserve_delta=-amount)),
 CHECK(reserve_before+reserve_delta BETWEEN 0 AND 9007199254740991),
 CHECK(warehouse_before+warehouse_credit+reserve_before+reserve_delta BETWEEN 0 AND 9007199254740991)
);
CREATE VIEW kingdom_resource_capacity AS
SELECT id AS kingdom_id,'food' AS resource,food AS balance,food_capacity AS capacity FROM kingdoms
UNION ALL
SELECT id AS kingdom_id,'wood' AS resource,wood AS balance,wood_capacity AS capacity FROM kingdoms
UNION ALL
SELECT id AS kingdom_id,'stone' AS resource,stone AS balance,stone_capacity AS capacity FROM kingdoms
UNION ALL
SELECT id AS kingdom_id,'iron' AS resource,iron AS balance,iron_capacity AS capacity FROM kingdoms
UNION ALL
SELECT id AS kingdom_id,'gold' AS resource,gold AS balance,gold_capacity AS capacity FROM kingdoms;
CREATE TRIGGER trg_reserve_operation_apply AFTER INSERT ON resource_reserve_operations
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM kingdom_resource_capacity k WHERE k.kingdom_id=NEW.kingdom_id AND k.resource=NEW.resource AND k.balance=NEW.warehouse_before AND k.capacity=NEW.capacity)
 OR COALESCE((SELECT amount FROM kingdom_resource_reserves WHERE kingdom_id=NEW.kingdom_id AND resource=NEW.resource),0)<>NEW.reserve_before THEN RAISE(ABORT,'RESERVE_STALE_STATE') END;
 SELECT CASE WHEN NEW.kind='settlement' AND NOT EXISTS(
 SELECT 1 FROM resource_expeditions e WHERE e.id=NEW.expedition_id AND e.kingdom_id=NEW.kingdom_id AND e.revision=NEW.revision AND e.phase='returning' AND e.phase_due_at<=NEW.at_seconds AND e.cargo_resource=NEW.resource AND e.cargo_amount=NEW.amount
 AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=e.node_id AND n.reserved_by_rally='expedition:'||e.id)
 AND json_type(e.units_json)='object' AND (SELECT COUNT(*) FROM json_each(e.units_json)) BETWEEN 1 AND 11
 AND NOT EXISTS(SELECT 1 FROM json_each(e.units_json) j WHERE j.key NOT IN ('militia','swordsman','spearman','archer','crossbowman','cavalry','knight','mage','catapult','ram','trebuchet') OR j.type<>'integer' OR j.value<1 OR j.value>200000)
 AND (SELECT SUM(value) FROM json_each(e.units_json))<=200000
 AND (SELECT COUNT(*) FROM json_each(e.units_json))=(SELECT COUNT(DISTINCT key) FROM json_each(e.units_json))
 ) THEN RAISE(ABORT,'RESERVE_EXPEDITION_INVALID') END;
 SELECT CASE WHEN NEW.kind='settlement' AND NEW.warehouse_credit<>MIN(NEW.amount,MAX(0,NEW.capacity-NEW.warehouse_before)) THEN RAISE(ABORT,'RESERVE_SPLIT_INVALID') END;
 SELECT CASE WHEN NEW.kind='transfer' AND NEW.amount<>MIN(NEW.reserve_before,MAX(0,NEW.capacity-NEW.warehouse_before)) THEN RAISE(ABORT,'RESERVE_TRANSFER_INVALID') END;
 UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
 WHERE NEW.kind='settlement' AND id=NEW.expedition_id AND kingdom_id=NEW.kingdom_id AND phase='returning' AND revision=NEW.revision;
 SELECT CASE WHEN NEW.kind='settlement' AND changes()<>1 THEN RAISE(ABORT,'RESERVE_PHASE_INVALID') END;
 UPDATE kingdoms SET food=food+NEW.warehouse_credit,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.kingdom_id AND NEW.resource='food' AND NEW.warehouse_credit>0;
 UPDATE kingdoms SET wood=wood+NEW.warehouse_credit,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.kingdom_id AND NEW.resource='wood' AND NEW.warehouse_credit>0;
 UPDATE kingdoms SET stone=stone+NEW.warehouse_credit,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.kingdom_id AND NEW.resource='stone' AND NEW.warehouse_credit>0;
 UPDATE kingdoms SET iron=iron+NEW.warehouse_credit,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.kingdom_id AND NEW.resource='iron' AND NEW.warehouse_credit>0;
 UPDATE kingdoms SET gold=gold+NEW.warehouse_credit,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.kingdom_id AND NEW.resource='gold' AND NEW.warehouse_credit>0;
 INSERT INTO kingdom_resource_reserves(kingdom_id,resource,amount)
 SELECT NEW.kingdom_id,NEW.resource,NEW.reserve_before+NEW.reserve_delta WHERE NEW.reserve_delta<>0
 ON CONFLICT(kingdom_id,resource) DO UPDATE SET amount=excluded.amount;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM kingdom_resource_capacity WHERE kingdom_id=NEW.kingdom_id AND resource=NEW.resource AND balance=NEW.warehouse_before+NEW.warehouse_credit AND capacity=NEW.capacity)
 OR COALESCE((SELECT amount FROM kingdom_resource_reserves WHERE kingdom_id=NEW.kingdom_id AND resource=NEW.resource),0)<>NEW.reserve_before+NEW.reserve_delta THEN RAISE(ABORT,'RESERVE_CONSERVATION_FAILED') END;
 INSERT INTO resource_ledger(kingdom_id,resource,amount,reason)
 SELECT NEW.kingdom_id,NEW.resource,NEW.amount,'expedition:'||NEW.expedition_id WHERE NEW.kind='settlement';
 INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
 SELECT NEW.kingdom_id,j.key,1,j.value FROM resource_expeditions e,json_each(e.units_json) j
 WHERE NEW.kind='settlement' AND e.id=NEW.expedition_id
 ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity;
END;
