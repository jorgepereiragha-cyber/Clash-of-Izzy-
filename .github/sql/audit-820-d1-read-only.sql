-- Metadata-only Cloudflare D1 preflight for the seven migrations in PR #820.
-- Run against the intended D1 binding only. It does not read player data or change anything.
-- A migration with schema_without_history must not be blindly retried.
WITH checks(filename, schema_matches) AS (
  SELECT '0054_hero_summon_pity.sql',
    (SELECT count(*) FROM pragma_table_info('hero_summon_pity')
      WHERE (name='kingdom_id' AND pk=1) OR (name='since_gold' AND type='INTEGER') OR (name='updated_at' AND type='INTEGER'))=3
  UNION ALL SELECT '0058_christmas_event.sql',
    EXISTS(SELECT 1 FROM pragma_table_info('kingdoms') WHERE name='winter_stars' AND type='INTEGER')
    AND EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='christmas_milestone_claims')
  UNION ALL SELECT '0059_monster_levels_30.sql',
    (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('monster_hunt_daily','kingdom_monster_materials'))=2
  UNION ALL SELECT '0060_new_player_founder.sql',
    (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN
      ('welcome_package_claims','founder_skin_grants','founder_counter'))=3
  UNION ALL SELECT '0061_vip_promotion_50.sql',
    EXISTS(SELECT 1 FROM pragma_table_info('purchase_requests') WHERE name='price_snapshot' AND type='TEXT')
    AND (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN
      ('vip_promotions','vip_promo_items','vip_promo_purchases'))=3
  UNION ALL SELECT '0062_troop_tiers_t11_t19.sql',
    EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='army_units'
      AND replace(replace(lower(sql),' ',''),char(10),'') LIKE '%check(tierbetween1and19)%')
    AND EXISTS(SELECT 1 FROM sqlite_schema WHERE type='index' AND name='idx_units_kingdom' AND tbl_name='army_units')
  UNION ALL SELECT '0064_founder_eligibility_start.sql',
    EXISTS(SELECT 1 FROM pragma_table_info('founder_eligibility') WHERE name='eligible_from' AND type='TEXT')
),
observed AS (
  SELECT file.filename, file.schema_matches, count(history.name) AS history_count
  FROM checks file LEFT JOIN d1_migrations history ON history.name=file.filename
  GROUP BY file.filename,file.schema_matches
)
SELECT filename,history_count,schema_matches,
  CASE WHEN history_count>1 THEN 'duplicate_history'
       WHEN history_count=1 AND schema_matches=1 THEN 'recorded_and_schema_present'
       WHEN history_count=1 THEN 'history_without_expected_schema'
       WHEN schema_matches=1 THEN 'schema_without_history'
       ELSE 'not_proven' END AS status
FROM observed ORDER BY filename;
