# Builds the Antalya road network and the city map from an Overpass style file
# of roads (nodes and ways) and a district boundary in GeoJSON:
#   python3 roads.py osm-antalya.json boundary.json
# data/roads.bin.gz: header [nodes, edges], node lat/lng * 1e6, edge ends, class
# public/antalya.json: simplified lines by class and the districts' outline
import json, sys, gzip, math
from array import array
roads = json.load(open(sys.argv[1]))["elements"]
boundary = json.load(open(sys.argv[2]))
CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"]
pos = {e["id"]: (e["lat"], e["lon"]) for e in roads if e["type"] == "node"}
index, nodes, a, b, kind = {}, array("i"), array("I"), array("I"), array("B")
def node(ref):
    if ref not in index:
        index[ref] = len(index)
        nodes.extend((round(pos[ref][0] * 1e6), round(pos[ref][1] * 1e6)))
    return index[ref]
def simplify(line, tolerance):
    if len(line) < 3: return line
    (y0, x0), (y1, x1) = line[0], line[-1]
    k = math.cos(math.radians(36.9)); dx, dy = (x1 - x0) * k, y1 - y0; n = math.hypot(dx, dy)
    far, at = 0, 0
    for i in range(1, len(line) - 1):
        px, py = (line[i][1] - x0) * k, line[i][0] - y0
        d = abs(px * dy - py * dx) / n if n else math.hypot(px, py)
        if d > far: far, at = d, i
    if far * 111195 <= tolerance: return [line[0], line[-1]]
    return simplify(line[: at + 1], tolerance)[:-1] + simplify(line[at:], tolerance)
lines = {"main": [], "road": [], "minor": []}
sys.setrecursionlimit(10000)
for w in roads:
    if w["type"] != "way": continue
    name = w["tags"]["highway"]; link = name.endswith("_link"); c = CLASSES.index(name.replace("_link", ""))
    oneway = str(w["tags"].get("oneway", "")).lower(); refs = w["nodes"]
    if oneway == "-1": refs = refs[::-1]
    run = []
    for r in refs + [None]:
        if r in pos:
            if run: 
                a.append(node(run[-1])); b.append(node(r))
                kind.append(c | (8 if link else 0) | (16 if oneway in ("yes", "1", "true", "-1") else 0))
            run.append(r)
        else:
            if len(run) > 1:
                layer = "main" if c <= 2 else "road" if c <= 4 else "minor"
                lines[layer].append([[round(p[0], 5), round(p[1], 5)] for p in simplify([pos[i] for i in run], 5)])
            run = []
raw = array("I", [len(index), len(a)]).tobytes() + nodes.tobytes() + a.tobytes() + b.tobytes() + kind.tobytes()
open("data/roads.bin.gz", "wb").write(gzip.compress(raw, 9, mtime=0))
polygons = boundary["coordinates"] if boundary["type"] == "MultiPolygon" else [boundary["coordinates"]]
land = [[[round(y, 5), round(x, 5)] for y, x in simplify([(q[1], q[0]) for q in ring[: len(ring) // 2 + 1]], 12)[:-1] + simplify([(q[1], q[0]) for q in ring[len(ring) // 2 :]], 12)] for poly in polygons for ring in poly[:1] if len(ring) > 60]
# The districts' southern edge is the coast. Close it far out to get the sea.
ring = max(land, key=len)
west = min(range(len(ring)), key=lambda i: ring[i][0])
east = min((i for i in range(len(ring)) if ring[i][1] > 30.9), key=lambda i: ring[i][0])
lo, hi = sorted((west, east))
chains = [ring[lo : hi + 1], ring[hi:] + ring[: lo + 1]]
coast = min(chains, key=lambda c: sum(p[0] for p in c) / len(c))
sea = coast + [[36.3, coast[-1][1]], [36.3, coast[0][1]]]
json.dump({"sea": sea, "main": lines["main"], "road": lines["road"]}, open("public/antalya.json", "w"), separators=(",", ":"))
json.dump(lines["minor"], open("public/antalya-minor.json", "w"), separators=(",", ":"))
print("düğüm", len(index), "kenar", len(a), {k: len(v) for k, v in lines.items()}, "sahil", len(coast), coast[0], coast[-1])
