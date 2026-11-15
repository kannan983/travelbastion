#!/usr/bin/env python3
"""Build web/src/stations.json (MRT/LRT stations + line graph) from OpenStreetMap via Overpass.
Run occasionally: python3 gen-stations.py"""
import json
import math
import time
import urllib.parse
import urllib.request

LINES = {  # OSM route ref -> display name
    'NSL': 'North-South', 'EWL': 'East-West', 'NEL': 'North East', 'CCL': 'Circle',
    'DTL': 'Downtown', 'TEL': 'Thomson-East Coast', 'BPLRT': 'Bukit Panjang LRT',
    'SKLRT': 'Sengkang LRT', 'PGLRT': 'Punggol LRT', 'CGL': 'Changi Airport branch',
}
QUERY = """[out:json][timeout:120];area["ISO3166-1"="SG"]->.sg;
rel["route"~"^(subway|light_rail|monorail)$"](area.sg)->.r;.r out body;node(r.r);out body;
nwr["railway"="station"](area.sg);out tags center;"""


def overpass(q):
    req = urllib.request.Request('https://overpass-api.de/api/interpreter',
                                 data=urllib.parse.urlencode({'data': q}).encode(),
                                 headers={'User-Agent': 'travel-list-app/1.0'})
    for attempt in range(4):  # the public Overpass server often answers 502/504 under load
        try:
            return json.load(urllib.request.urlopen(req, timeout=180))['elements']
        except urllib.error.HTTPError as e:
            if attempt == 3 or e.code < 500:
                raise
            print(f'overpass {e.code}, retrying…')
            time.sleep(20)


def km(a, b):
    r = math.pi / 180
    h = (math.sin((b[0] - a[0]) * r / 2) ** 2 +
         math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin((b[1] - a[1]) * r / 2) ** 2)
    return 12742 * math.asin(math.sqrt(h))


els = overpass(QUERY)
routes = [e for e in els if e['type'] == 'relation' and e['tags'].get('ref') in LINES]
stations_raw = [e for e in els if e.get('tags', {}).get('railway') == 'station' and
                e['tags'].get('name') and ('center' in e or 'lat' in e)]


def pos(e):
    c = e.get('center', e)
    return (c['lat'], c['lon'])


# One station per name; interchanges with separate OSM objects per line get merged.
stations = {}
for e in stations_raw:
    name = e['tags']['name']
    s = stations.setdefault(name, {'name': name, 'codes': set(), 'pts': []})
    s['codes'].update(c.strip() for c in e['tags'].get('ref', '').split(';') if c.strip())
    s['pts'].append(pos(e))

stop_pos = {e['id']: (e['lat'], e['lon']) for e in els if e['type'] == 'node' and 'lat' in e}


def station_for(stop_id):
    """Map a route stop node to the nearest station (stop nodes sit on the platform)."""
    p = stop_pos.get(stop_id)
    if not p:
        return None
    best = min(stations.values(), key=lambda s: min(km(p, q) for q in s['pts']))
    return best['name'] if min(km(p, q) for q in best['pts']) < 0.5 else None


edges, used, colours = set(), set(), {}
for r in routes:
    ref = r['tags']['ref']
    colours[ref] = r['tags'].get('colour', '#748477')
    if ref == 'EWL':
        colours['CGL'] = colours[ref]
    seq = [station_for(m['ref']) for m in r['members'] if m['type'] == 'node' and m['role'].startswith('stop')]
    seq = [s for i, s in enumerate(seq) if s and (i == 0 or s != seq[i - 1])]
    for a, b in zip(seq, seq[1:]):
        # OSM files the airport branch under EWL, but it's a separate shuttle: change at Tanah Merah.
        line = 'CGL' if ref == 'EWL' and all(any(c.startswith('CG') for c in stations[n]['codes']) for n in (a, b)) else ref
        edges.add((min(a, b), max(a, b), line))
        used.update((a, b))



def num(name, line):
    """Station number on a line from its codes, e.g. NS4 -> 4 (None for LRT loops / no code)."""
    pre = {'NSL': 'NS', 'EWL': 'EW', 'NEL': 'NE', 'CCL': 'CC', 'DTL': 'DT', 'TEL': 'TE'}.get(line)
    for c in stations[name]['codes']:
        if pre and c.startswith(pre) and c[len(pre):].isdigit():
            return int(c[len(pre):])
    return None


# OSM sometimes has a route skipping a stop (A-C next to A-B-C). Drop the side of any
# same-line triangle whose station numbers are furthest apart.
for a, b, line in sorted(edges):
    nb = lambda x: {e[0] if e[1] == x else e[1] for e in edges if e[2] == line and x in e[:2]}
    if (a, b, line) in edges and nb(a) & nb(b) and None not in (num(a, line), num(b, line)):
        c = next(iter(nb(a) & nb(b)))
        gaps = {(a, b): abs(num(a, line) - num(b, line))}
        if num(c, line) is not None and gaps[(a, b)] > max(abs(num(a, line) - num(c, line)), abs(num(b, line) - num(c, line))):
            print(f'dropping shortcut {a} - {b} on {line}')
            edges.discard((a, b, line))

names = sorted(used)
idx = {n: i for i, n in enumerate(names)}
out = {
    'source': 'OpenStreetMap contributors (ODbL), via Overpass',
    'lines': {ref: {'name': LINES[ref], 'colour': colours[ref]} for ref in LINES if ref in colours},
    'stations': [{'name': n, 'codes': sorted(stations[n]['codes']),
                  'lat': round(sum(p[0] for p in stations[n]['pts']) / len(stations[n]['pts']), 6),
                  'lng': round(sum(p[1] for p in stations[n]['pts']) / len(stations[n]['pts']), 6)}
                 for n in names],
    'edges': sorted([idx[a], idx[b], ref] for a, b, ref in edges),
}
with open('web/src/stations.json', 'w') as f:
    json.dump(out, f, separators=(',', ':'))
print(f"{len(out['stations'])} stations, {len(out['edges'])} edges, lines: {', '.join(out['lines'])}")
