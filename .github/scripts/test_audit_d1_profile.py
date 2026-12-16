import copy
import sqlite3
import unittest
from audit_d1_profile import audit,normalize,parse

M='0062_troop_tiers_t11_t19.sql'
def fixture(tier=10,checks=True):
    with sqlite3.connect(':memory:') as db:
        db.executescript(f'''CREATE TABLE kingdoms(id INTEGER PRIMARY KEY);
        CREATE TABLE army_units(id INTEGER PRIMARY KEY, kingdom_id INTEGER REFERENCES kingdoms(id), tier INTEGER CHECK(tier BETWEEN 1 AND {tier}));
        CREATE INDEX idx_units_kingdom ON army_units(kingdom_id);
        CREATE TABLE players(id INTEGER PRIMARY KEY,gems INTEGER {'CHECK(gems>=0)' if checks else ''});
        CREATE TABLE skins(id INTEGER PRIMARY KEY,price_brl REAL {'CHECK(price_brl BETWEEN 50 AND 1000)' if checks else ''});
        CREATE TABLE vip_packages(id INTEGER PRIMARY KEY,price_brl REAL {'CHECK(price_brl>0)' if checks else ''});''')
        db.row_factory=sqlite3.Row
        return {'history':['0001_init.sql','0055_mailbox_hunt_loot.sql']+([M] if tier==19 else []),'schema':[dict(r) for r in db.execute('SELECT type,name,tbl_name,sql FROM sqlite_master')]}

class Tests(unittest.TestCase):
    def setUp(self): self.b=fixture(); self.t=fixture(19)
    def test_target(self): self.assertEqual(audit(self.b,self.t,self.t)['status'],'TARGET_EXACT')
    def test_baseline(self): self.assertEqual(audit(self.b,self.t,self.b)['status'],'BASELINE_EXACT')
    def test_history_missing_0062(self):
        o=copy.deepcopy(self.t);o['history']=self.b['history'];r=audit(self.b,self.t,o);self.assertEqual(r['status'],'DRIFT');self.assertTrue(r['army_0062_review_required']);self.assertFalse(r['migration_authorized'])
    def test_reordered(self):
        o=copy.deepcopy(self.t);o['history'].reverse();self.assertEqual(audit(self.b,self.t,o)['history_profile'],'unexpected')
    def test_duplicate_history(self):
        o=copy.deepcopy(self.t);o['history'].append(M);self.assertRaises(ValueError,parse,o)
    def test_unknown_history(self):
        o=copy.deepcopy(self.t);o['history'].append('0099_unknown.sql');self.assertEqual(audit(self.b,self.t,o)['status'],'DRIFT')
    def test_missing_constraints(self):
        o=fixture(19,False);r=audit(self.b,self.t,o);self.assertEqual({x['name'] for x in r['target_differences']},{'players','skins','vip_packages'})
    def test_missing_index(self):
        o=copy.deepcopy(self.t);o['schema']=[r for r in o['schema'] if r['type']!='index'];self.assertEqual(audit(self.b,self.t,o)['target_differences'][0]['status'],'missing')
    def test_unexpected_object(self):
        o=copy.deepcopy(self.t);o['schema'].append({'type':'table','name':'extra','tbl_name':'extra','sql':'CREATE TABLE extra(x)'});self.assertEqual(audit(self.b,self.t,o)['target_differences'][0]['status'],'unexpected')
    def test_control_tables(self):
        o=copy.deepcopy(self.t);o['schema'] += [{'type':'table','name':n,'tbl_name':n,'sql':f'CREATE TABLE {n}(x)'} for n in ('_cf_KV','d1_migrations')];self.assertEqual(audit(self.b,self.t,o)['status'],'TARGET_EXACT')
    def test_format(self): self.assertEqual(normalize('CREATE TABLE IF NOT EXISTS x ( a INTEGER );'),normalize('create table x(a integer)'))
    def test_literal(self): self.assertNotEqual(normalize("CREATE TABLE x(a TEXT CHECK(a='A  B'))"),normalize("CREATE TABLE x(a TEXT CHECK(a='a b'))"))
    def test_operator_token_boundary(self):
        self.assertNotEqual(normalize('CREATE TABLE t(x CHECK (1 ! = 2))'),normalize('CREATE TABLE t(x CHECK (1 != 2))'))
    def test_exponent_token_boundary(self):
        self.assertNotEqual(normalize('CREATE TABLE t(x CHECK (1e + 2 > 0))'),normalize('CREATE TABLE t(x CHECK (1e+2 > 0))'))
    def test_blob_token_boundary(self):
        self.assertNotEqual(normalize("CREATE TABLE t(x DEFAULT X '01')"),normalize("CREATE TABLE t(x DEFAULT X'01')"))
    def test_empty(self): self.assertRaises(ValueError,parse,{'history':self.b['history'],'schema':[]})
    def test_invalid_target(self): self.assertRaises(ValueError,audit,self.t,self.b,self.t)
    def test_no_authorization(self): self.assertFalse(audit(self.b,self.t,self.t)['migration_authorized'])

if __name__=='__main__': unittest.main(verbosity=2)
