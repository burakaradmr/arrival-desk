# python3 airport.py < ayt.json
import json,sys
a=json.load(sys.stdin)['elements']
points={x['id']:[x['lat'],x['lon']] for x in a if x['type']=='node'}
out={}
for x in a:
 if x['type']!='way':continue
 t=x.get('tags',{})
 kind=('terminal' if t.get('aeroway')=='terminal' else 'building' if 'building' in t else 'parking' if t.get('amenity')=='parking' else 'grass' if t.get('landuse') in ('grass','forest') else 'tarmac' if t.get('aeroway')=='apron' else 'rail' if t.get('railway') in ('tram','light_rail') else 'path' if t.get('highway') in ('footway','path','steps','pedestrian') else 'road' if t.get('highway') in ('service','residential','unclassified') else 'main' if 'highway' in t else None)
 if kind and all(i in points for i in x['nodes']):out.setdefault(kind,[]).append([points[i] for i in x['nodes']])
json.dump(out,open('public/airport.json','w'),separators=(',',':'))
