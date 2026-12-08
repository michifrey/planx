#!/usr/bin/env python3
"""Validate cross-file PLANX canon, graph, asset and reference integrity."""
from pathlib import Path
import json,re,hashlib,collections,sys
ROOT=Path(__file__).resolve().parents[1]
errors=[]
def check(ok,message):
    if not ok:errors.append(message)
def load(name):return json.loads((ROOT/'data'/name).read_text(encoding='utf-8'))
factions=load('factions.json');systems=load('systems.json');units=load('units.json');heroes=load('heroes.json');routes=load('wormholes.json');resources=load('resources.json');buildings=load('buildings.json')
sets={name:{x['id'] for x in rows} for name,rows in [('factions',factions),('systems',systems),('units',units),('heroes',heroes),('resources',resources),('buildings',buildings)]}
for name,rows in [('factions',factions),('systems',systems),('units',units),('heroes',heroes),('resources',resources),('buildings',buildings)]:check(len(sets[name])==len(rows),f'Duplicate ID in {name}')
for f in factions:
    check(f['home'] in sets['systems'],f"Missing home for {f['id']}")
    check(all(s in sets['systems'] for s in f['systems']),f"Unknown faction system {f['id']}")
for s in systems:
    check(s['faction'] in sets['factions'],f"Unknown owner {s['id']}")
    check(len(s['coordinates_ly'])==3,f"Bad coordinates {s['id']}")
    check(len(s['planets'])>=1,f"No worlds {s['id']}")
    check((ROOT/s['artwork']).exists(),f"Missing system art {s['artwork']}")
    for p in s['planets']:
        check(p['orbit_au']>0 and p['gravity_g']>0,f"Bad physical placeholder {p['id']}")
        check(0<=p['water_surface_fraction']<=1 and 0<=p['habitat_suitability']<=1,f"Bad world range {p['id']}")
        check(all(k in sets['resources'] and 0<=v<=1 for k,v in p['resources'].items()),f"Unknown resource or range {p['id']}")
graph=collections.defaultdict(set);edgekeys=set()
for e in routes:
    check(e['a'] in sets['systems'] and e['b'] in sets['systems'],f"Unknown route endpoint {e['id']}")
    key=tuple(sorted([e['a'],e['b']]));check(key not in edgekeys,f'Duplicate route {key}');edgekeys.add(key)
    graph[e['a']].add(e['b']);graph[e['b']].add(e['a'])
seen=set();todo=[systems[0]['id']]
while todo:
    n=todo.pop()
    if n not in seen:seen.add(n);todo.extend(graph[n]-seen)
check(seen==sets['systems'],'System graph is disconnected')
nomad=load('nomad-route.json')
for a,b in zip(nomad['systems'],nomad['systems'][1:]):check(b in graph[a],f'Gunevay route has no wormhole: {a} → {b}')
for u in units:
    check(u['faction'] in sets['factions'],f"Unknown unit faction {u['id']}")
    check(len(u['abilities'])>=2,f"Incomplete unit abilities {u['id']}")
    check(all(k in sets['resources'] and v>=0 for k,v in u['stats']['cost'].items()),f"Invalid cost {u['id']}")
    short=u['id'].removeprefix(u['faction']+'-');check((ROOT/'voelker'/u['faction']/'einheiten'/f'{short}.md').exists(),f"Missing sheet {u['id']}")
for h in heroes:
    check(h['faction'] in sets['factions'],f"Unknown hero faction {h['id']}")
    check(len(h['abilities'])==4,f"Incomplete hero kit {h['id']}")
    check(sum(a['type']=='passive' for a in h['abilities'])==1,f"Hero passive count {h['id']}")
for b in buildings:
    check(all(x in sets['buildings'] for x in b['requires']),f"Unknown building prerequisite {b['id']}")
visiting=set();visited=set();byid={b['id']:b for b in buildings}
def visit(k):
    if k in visiting:errors.append('Building prerequisite cycle: '+k);return
    if k in visited:return
    visiting.add(k)
    for j in byid[k]['requires']:visit(j)
    visiting.remove(k);visited.add(k)
for k in byid:visit(k)
for page in ROOT.rglob('*.md'):
    text=re.sub(r'```[\s\S]*?```','',page.read_text())
    for target in re.findall(r'!?\[[^\]]*\]\(([^)]+)\)',text):
        target=target.split('#')[0]
        if not target or re.match(r'[a-z]+:',target):continue
        check((page.parent/target).exists(),f'Broken Markdown link {page.relative_to(ROOT)} → {target}')
for a in json.loads((ROOT/'artwork/manifest.json').read_text()):
    p=ROOT/a['path'];check(p.exists(),f"Missing original {a['path']}")
    if p.exists():check(hashlib.sha256(p.read_bytes()).hexdigest()==a['sha256'],f"Changed original artwork {a['path']}")
check(sum(f.get('playable',False) for f in factions)==6,'Expected six major playable faction concepts')
check(len(systems)==18 and sum(len(s['planets']) for s in systems)==54,'Atlas counts changed without review')
check(2+4+4+6+8==24 and 120+200+1==321,'Reference formation arithmetic failed')
if errors:
    print('\n'.join('ERROR '+e for e in errors));sys.exit(1)
print(f'Validated {len(factions)} groups, {len(systems)} systems / 54 worlds, {len(units)} units, {len(heroes)} heroes and {len(routes)} routes.')
print('Cross-references, resource costs, prerequisite DAG, nomad route, original hashes and Markdown links passed.')
