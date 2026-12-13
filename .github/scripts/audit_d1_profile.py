#!/usr/bin/env python3
"""Offline, fail-closed comparison of explicit D1 history/schema manifests.
No network, SQLite connection, SQL execution, or migration history writes.
Exit 0 means only that the observed manifest matches the supplied target.
"""
import argparse
import json
import re
import sys
from pathlib import Path

CONTROL = {'_cf_KV', 'd1_migrations'}
TYPES = {'table', 'index', 'trigger', 'view'}
NAME = re.compile(r'^\d{4}[^/\\]*\.sql$')
# Keep SQLite's contiguous operators, numeric literals and blob literals intact.
# Otherwise removing whitespace can make distinct inputs appear identical.
TOKEN = re.compile(
    r"""\s+|--[^
]*|/\*[\s\S]*?\*/|[xX]'[0-9a-fA-F]*'|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|"""
    r"""[A-Za-z_][A-Za-z_0-9$]*|0[xX][0-9a-fA-F]+|(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?|"""
    r"""->>|->|!=|<>|<=|>=|==|\|\||<<|>>|[^\s]"""
)

SCHEMA_SQL = ("SELECT type,name,tbl_name,sql FROM sqlite_master "
              "WHERE type IN ('table','index','trigger','view') ORDER BY type,name")
HISTORY_SQL = 'SELECT name FROM d1_migrations ORDER BY id'
COUNT_SQL = {
    'players': "SELECT COUNT(*) AS total, COUNT(CASE WHEN gems IS NULL OR typeof(gems)!='integer' OR gems<0 THEN 1 END) AS invalidos FROM players",
    'skins': "SELECT COUNT(*) AS total, COUNT(CASE WHEN price_brl IS NULL OR typeof(price_brl) NOT IN ('integer','real') OR price_brl NOT BETWEEN 50 AND 1000 THEN 1 END) AS invalidos FROM skins",
    'vip_packages': "SELECT COUNT(*) AS total, COUNT(CASE WHEN price_brl IS NULL OR typeof(price_brl) NOT IN ('integer','real') OR price_brl<=0 THEN 1 END) AS invalidos FROM vip_packages",
    'army_units': "SELECT COUNT(*) AS total, COUNT(CASE WHEN tier IS NULL OR typeof(tier)!='integer' OR tier NOT BETWEEN 1 AND 19 OR quantity IS NULL OR typeof(quantity)!='integer' OR quantity<0 OR wounded IS NULL OR typeof(wounded)!='integer' OR wounded<0 OR unit_type IS NULL OR unit_type NOT IN ('militia','swordsman','spearman','archer','cavalry','knight','crossbowman','mage','catapult','ram','trebuchet') THEN 1 END) AS invalidos, COUNT(CASE WHEN tier BETWEEN 11 AND 19 THEN 1 END) AS t11_t19 FROM army_units",
    'army_orphans': 'SELECT COUNT(*) AS total FROM army_units a LEFT JOIN kingdoms k ON k.id=a.kingdom_id WHERE k.id IS NULL',
    'army_duplicates': 'SELECT COUNT(*) AS total FROM (SELECT kingdom_id,unit_type,tier FROM army_units GROUP BY kingdom_id,unit_type,tier HAVING COUNT(*)>1)',
}

def normalize(sql):
    if not isinstance(sql,str) or not sql.strip():
        raise ValueError('SQL ausente em objeto explicito')
    tokens=[]
    for t in TOKEN.findall(sql):
        if t.isspace() or t.startswith(('--','/*')):
            continue
        # Preserve literal and quoted identifier bytes, including whitespace.
        tokens.append(t.lower() if re.fullmatch(r'[A-Za-z_][A-Za-z_0-9$]*',t) else t)
    # sqlite_master may retain this optional clause; no other SQL rewrites.
    for prefix in (['create','table'],['create','index'],['create','unique','index'],['create','trigger'],['create','view']):
        n=len(prefix)
        if tokens[:n]==prefix and tokens[n:n+3]==['if','not','exists']:
            del tokens[n:n+3]
            break
    if tokens and tokens[-1]==';': tokens.pop()
    if not tokens or tokens[0]!='create': raise ValueError('DDL invalido')
    return tokens

def parse(m):
    if not isinstance(m,dict) or set(m)!={'history','schema'}: raise ValueError('manifesto deve conter history e schema')
    history=m['history']
    if not isinstance(history,list) or not history or any(not isinstance(x,str) or not NAME.fullmatch(x) for x in history) or len(set(history))!=len(history):
        raise ValueError('historico vazio, invalido ou duplicado')
    if not isinstance(m['schema'],list) or not m['schema']: raise ValueError('schema vazio ou invalido')
    objects={}
    for row in m['schema']:
        if not isinstance(row,dict) or set(row)!={'type','name','tbl_name','sql'}: raise ValueError('linha de schema invalida')
        t,n,table,sql=(row[k] for k in ('type','name','tbl_name','sql'))
        if t not in TYPES or not isinstance(n,str) or not n or not isinstance(table,str) or not table: raise ValueError('identidade de objeto invalida')
        if n in CONTROL and t=='table' and n==table: continue
        if table in CONTROL: continue
        # SQLite implicit objects: constraints appear in their table DDL.
        if n.startswith('sqlite_') and sql is None: continue
        if n=='sqlite_sequence' and t=='table': continue
        k=(t,n)
        if k in objects: raise ValueError('objeto duplicado: '+n)
        objects[k]=(table,normalize(sql))
    if not any(t=='table' for t,n in objects): raise ValueError('nenhuma tabela de aplicativo')
    return history,objects

def differences(a,b):
    return [{'type':k[0],'name':k[1],'status':('missing' if k not in b else 'unexpected' if k not in a else 'changed')} for k in sorted(set(a)|set(b)) if a.get(k)!=b.get(k)]

def audit(baseline,target,observed):
    bh,bs=parse(baseline); th,ts=parse(target); oh,os=parse(observed)
    if len(th)<=len(bh) or th[:len(bh)]!=bh: raise ValueError('alvo deve explicitar extensao ordenada do historico base')
    hist='baseline' if oh==bh else 'target' if oh==th else 'unexpected'
    db=differences(bs,os); dt=differences(ts,os)
    status='TARGET_EXACT' if hist=='target' and not dt else 'BASELINE_EXACT' if hist=='baseline' and not db else 'DRIFT'
    # Only a structural observation; never a license to skip/relabel 0062.
    troop='0062_troop_tiers_t11_t19.sql'
    army_keys={k for k,v in ts.items() if v[0]=='army_units'}
    actual_army={k for k,v in os.items() if v[0]=='army_units'}
    army_matches=bool(army_keys) and army_keys==actual_army and all(ts[k]==os[k] for k in army_keys)
    return {'status':status,'history_profile':hist,'baseline_differences':db,'target_differences':dt,
            'missing_target_history':[n for n in th if n not in oh],
            'unexpected_history':[n for n in oh if n not in th],
            'army_0062_review_required':troop in th and troop not in oh and army_matches,
            'migration_authorized':False}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('baseline',type=Path);p.add_argument('target',type=Path);p.add_argument('observed',type=Path)
    a=p.parse_args()
    try:
        result=audit(*(json.loads(x.read_text(encoding='utf-8')) for x in (a.baseline,a.target,a.observed)))
    except (OSError,ValueError,TypeError) as e:
        print(json.dumps({'status':'INVALID_EVIDENCE','error':str(e),'migration_authorized':False},ensure_ascii=False));return 2
    print(json.dumps(result,ensure_ascii=False,indent=2))
    return 0 if result['status']=='TARGET_EXACT' else 1

if __name__=='__main__': sys.exit(main())
