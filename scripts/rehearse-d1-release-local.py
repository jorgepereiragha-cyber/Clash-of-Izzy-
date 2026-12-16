"""Ensaio SQLite local, sem rede: não serve de prova remota ou ordem de deploy."""
import sqlite3
import sys
import tempfile
from pathlib import Path

root = Path(sys.argv[1]).resolve()
baseline = [
    "0001_init.sql",
    "0002_seed_catalog.sql",
    "0002_world.sql",
    "0003_game_core.sql",
    "0004_alliance_social.sql",
    "0004_castle_prestige.sql",
    "0004_mage_unit.sql",
    "0005_production_remainders_indexes.sql",
    "0006_march_resolution_token.sql",
    "0007_battle_token.sql",
    "0008_kingdom_equipment.sql",
    "0009_runtime_tables.sql",
    "0010_api_rate_limits.sql",
    "0011_purchase_requests.sql",
    "0012_game_search.sql",
    "0013_player_nicknames.sql",
    "0014_search_quality_angel_death.sql",
    "0015_search_rank_weights.sql",
    "0016_strategy_queues_and_mage.sql",
    "0012_mercadopago_payment_link.sql",
    "0017_verified_transactional_email.sql",
    "0018_feedback_analytics_beta.sql",
    "0019_valhalla_mode.sql",
    "0020_referral_tracking.sql",
    "0021_advanced_warfare.sql",
    "0022_pets_and_battle_replays.sql",
    "0024_player_accounts_mercadopago_orders.sql",
    "0025_kingdom_world_queues_defense_audit.sql",
    "0026_single_shared_realm.sql",
    "0027_castle_skin_equipment.sql",
    "0028_skin_combat_attributes.sql",
    "0029_skin_set_gallery.sql",
    "0030_dragons_master_mailbox.sql",
    "0031_entry_package_399.sql",
    "0032_daily_packages.sql",
    "0033_google_account_links.sql",
    "0034_progressive_realms.sql",
    "0035_throne_war.sql",
    "0036_4x_read_indexes.sql",
    "0037_daily_login_rewards.sql",
    "0038_onboarding_bonus.sql",
    "0039_support_orders.sql",
    "0040_support_packages.sql",
    "0041_4x_industries_defenses_progression.sql",
    "0045_equipment_enhancement.sql",
    "0046_individual_dragon_progression.sql",
    "0047_special_city_buildings.sql",
    "0048_world_monsters.sql",
    "0049_monster_hunt_progress.sql",
    "0050_monster_hunt_marches.sql",
    "0051_resource_expeditions.sql",
    "0052_resource_expedition_return_due_index.sql",
    "0053_resource_expedition_overflow.sql",
    "0054_civilizations.sql",
    "0055_mailbox_hunt_loot.sql"
]
assert len(baseline) == 55 and baseline[-1] == '0055_mailbox_hunt_loot.sql'
sql = root / 'migrations'
names = sorted(p.name for p in sql.glob('*.sql'))
def get(prefix):
    return next(name for name in names if name.startswith(prefix + '_'))
def run(db, name):
    db.executescript((sql / name).read_text())
def rows(db, query):
    return db.execute(query).fetchall()
def integrity(db):
    assert rows(db, 'PRAGMA foreign_key_check') == []
    assert rows(db, 'PRAGMA integrity_check') == [('ok',)]
def schema(db):
    return rows(db, 'SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name')
def core(db):
    return [
        rows(db, 'SELECT id,player_id FROM players WHERE id IN (98765,98766) ORDER BY id'),
        rows(db, 'SELECT id,player_id FROM kingdoms WHERE id IN (98765,98766) ORDER BY id'),
        rows(db, 'SELECT id,kingdom_id,unit_type,tier,quantity,wounded FROM army_units ORDER BY id'),
        rows(db, 'SELECT id,kingdom_id,resource,amount,reason FROM resource_ledger ORDER BY id'),
        rows(db, 'SELECT id,player_id,kingdom_id,request_key FROM purchase_requests ORDER BY id')]
def seed(db):
    for i in (98765,98766):
        db.execute('INSERT INTO players(id,player_id) VALUES(?,?)',(i,f'qa-recovery-{i}'))
        db.execute('INSERT INTO kingdoms(id,player_id,map_x,map_z) VALUES(?,?,?,?)',(i,i,i-98764,5))
        db.execute("INSERT INTO army_units(id,kingdom_id,unit_type,tier,quantity,wounded) VALUES(?,?,'militia',19,100,1)",(i,i))
        db.execute("INSERT INTO resource_ledger(id,kingdom_id,resource,amount,reason) VALUES(?,?,'food',500,'qa-recovery-synthetic')",(i,i))
        db.execute("INSERT INTO purchase_requests(id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,request_key) VALUES(?,?,?,'skin',1,'QA',50,?)",(i,i,i,f'qa-recovery-{i}'))
    db.commit()
nums={42,43,44,54,*range(57,63),*range(64,74)}
expanded=[n for n in names if int(n[:4]) in nums and n not in baseline and n[:4]!='0062']
assert len(expanded)==19
seven=[get(f'{n:04d}') for n in (59,65,66,67,68,69,70)]
for label,sequence in [('sete da proposta gratuita',seven),('19 candidatos sem 0062',expanded)]:
    with tempfile.TemporaryDirectory() as d:
        db=sqlite3.connect(':memory:')
        db.execute('PRAGMA foreign_keys=ON')
        for n in baseline:run(db,n)
        # Seeding the already-observed T19 schema in memory only; never replay
        # this migration as part of the candidate sequence or on a remote D1.
        run(db,get('0062'))
        seed(db)
        integrity(db)
        base_schema=schema(db)
        original=core(db)
        seq=rows(db,'SELECT name,seq FROM sqlite_sequence ORDER BY name')
        backup=sqlite3.connect(Path(d)/'backup.sqlite')
        db.backup(backup);backup.close()
        for n in sequence:
            if n.startswith('0071_'):
                assert any(x[1]=='price_snapshot' for x in rows(db,'PRAGMA table_info(purchase_requests)'))
                db.execute("INSERT INTO mercadopago_orders(order_id,request_id,external_reference,amount_cents,currency,status) VALUES('qa-order',98765,'qa-external',5000,'BRL','approved')")
                db.execute('INSERT INTO master_bonus_claims(request_id,kingdom_id) VALUES(98765,98765)')
                db.execute('INSERT INTO level_pack_claims(request_id,kingdom_id,pack_level) VALUES(98765,98765,10)')
                db.commit()
            run(db,n)
        integrity(db)
        assert core(db)==original
        assert any(x[1]=='hero_snapshot_json' for x in rows(db,'PRAGMA table_info(marches)'))
        if len(sequence)==19:
            for t in ('mercadopago_orders','master_bonus_claims','level_pack_claims'):
                assert rows(db,f'SELECT request_id FROM {t} WHERE request_id=98765')==[(98765,)]
        # Restore into a separate in-memory database and compare schema, rows and IDs.
        backup=sqlite3.connect(Path(d)/'backup.sqlite')
        restored=sqlite3.connect(':memory:')
        backup.backup(restored);backup.close()
        integrity(restored)
        assert schema(restored)==base_schema
        assert core(restored)==original
        assert rows(restored,'SELECT name,seq FROM sqlite_sequence ORDER BY name')==seq
        print(f'PASS {label}: 2 contas fictícias, T19, lançamentos e pedidos preservados; backup SQLite restaurado sem divergências.')
        restored.close();db.close()
