"""Main roads and water behind the pins of the deck's saved map: raw Overpass answers in, static/ns/home/streets/<city>.json out.
   python tools/deck_streets.py RAW_DIR     RAW_DIR holds <city>.json, `out geom` for ways and relations of:
   highway ~ motorway|trunk|primary|secondary|tertiary, natural=water, natural=coastline, waterway=river
Paths are SVG path data in 1e-5 degrees east and south of (lon, lat). Data (c) OpenStreetMap contributors, ODbL."""
import itertools, json, math, pathlib, sys
from shapely import make_valid, set_precision
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

HOME = pathlib.Path(__file__).resolve().parent.parent / 'static/ns/home'
MAJOR = {'motorway', 'trunk', 'primary'}


def frame_of(places):
    """South, west, north, east of all the maps SavedMap can draw: one per set of saves (lib/deckMap.ts mapView, 360 x 200, 16 of padding)."""
    boxes = []
    for few in (c for n in range(2, len(places) + 1) for c in itertools.combinations(places, n)):
        lats, lons = [p['lat'] for p in few], [p['lon'] for p in few]
        lat, lon = (min(lats) + max(lats)) / 2, (min(lons) + max(lons)) / 2
        k = math.cos(math.radians(lat))
        scale = min(328 / ((max(lons) - min(lons)) * k or 1e-6), 168 / (max(lats) - min(lats) or 1e-6))
        boxes.append((lat - 100 / scale, lon - 180 / scale / k, lat + 100 / scale, lon + 180 / scale / k))
    south, west, north, east = zip(*boxes)
    return min(south), min(west), max(north), max(east)


def build(raw, places):
    s, w, n, e = frame_of(places)
    lat0, lon0 = round((s + n) / 2, 4), round((w + e) / 2, 4)
    xy = lambda g: [((p['lon'] - lon0) * 1e5, (lat0 - p['lat']) * 1e5) for p in g if p]
    west, north = xy([{'lon': w, 'lat': n}])[0]
    east, south = xy([{'lon': e, 'lat': s}])[0]
    frame = box(west, north, east, south)
    major, minor, rivers, coast, water = [], [], [], [], []
    for e in raw['elements']:
        tags = e.get('tags', {})
        if e['type'] == 'relation':
            rings = {r: polygonize(unary_union([LineString(xy(m['geometry'])) for m in e['members']
                     if (m.get('role') or 'outer') == r and len(m.get('geometry') or []) > 1])) for r in ('outer', 'inner')}
            water.append(make_valid(unary_union(list(rings['outer']))).difference(unary_union(list(rings['inner']))))
            continue
        pts = xy(e.get('geometry') or [])
        if len(pts) < 2:
            continue
        if tags.get('natural') == 'coastline':
            coast.append(LineString(pts))
        elif tags.get('natural') == 'water':
            if len(pts) > 3:
                water.append(make_valid(Polygon(pts)))
        elif 'highway' in tags:
            (major if tags['highway'].removesuffix('_link') in MAJOR else minor).append(LineString(pts))
        elif 'waterway' in tags and tags.get('tunnel') not in ('yes', 'culvert'):
            rivers.append(LineString(pts))
    if coast:  # the sea lies right of the way a coastline is drawn; y grows south here, so right is (-dy, dx)
        shore = unary_union(coast).intersection(frame)
        for cell in polygonize(unary_union([shore, frame.boundary])):
            votes = 0
            for line in coast:
                for (ax, ay), (bx, by) in zip(line.coords, line.coords[1:]):
                    n = math.hypot(bx - ax, by - ay)
                    if n and cell.contains(Point((ax + bx) / 2 - (by - ay) / n, (ay + by) / 2 + (bx - ax) / n)):
                        votes += 1
                    elif n and cell.contains(Point((ax + bx) / 2 + (by - ay) / n, (ay + by) / 2 - (bx - ax) / n)):
                        votes -= 1
            if votes > 0:
                water.append(cell)

    def lines(parts, shortest, without=Polygon()):
        cut = unary_union(parts).intersection(frame).difference(without)
        merged = linemerge([g for g in getattr(cut, 'geoms', [cut]) if g.geom_type == 'LineString' and not g.is_empty])
        return [g for g in getattr(merged, 'geoms', [merged]) if g.length > shortest]

    def path(rows, tolerance, close=False):
        out = []
        for g in rows:
            pts = [(round(x), round(y)) for x, y in g.simplify(tolerance).coords]
            pts = [p for i, p in enumerate(pts) if not i or p != pts[i - 1]]
            if len(pts) < (4 if close else 2):
                continue
            steps = ' '.join(f'{bx - ax} {by - ay}' for (ax, ay), (bx, by) in zip(pts, pts[1:-1] if close else pts[1:]))
            out.append(f'M{pts[0][0]} {pts[0][1]}l{steps}' + ('z' if close else ''))
        return ''.join(out).replace(' -', '-')

    wet = set_precision(unary_union(water).intersection(frame), 1) if water else Polygon()
    rings = [r for g in getattr(wet, 'geoms', [wet]) if g.geom_type == 'Polygon' and g.area > 40000 for r in (g.exterior, *(i for i in g.interiors if Polygon(i).area > 20000))]
    return {'lat': lat0, 'lon': lon0, 'water': path(rings, 8, True), 'river': path(lines(rivers, 300, wet), 8),
            'major': path(lines(major, 60), 8), 'minor': path(lines(minor, 150), 10)}


if __name__ == '__main__':
    (HOME / 'streets').mkdir(exist_ok=True)
    for deck in sorted((HOME / 'city').glob('*.json')):
        raw = pathlib.Path(sys.argv[1]) / deck.name
        data = json.loads(deck.read_text(encoding='utf-8'))
        places = [p for p in (data if isinstance(data, list) else data['places']) if 'lat' in p]
        out = build(json.loads(raw.read_text(encoding='utf-8')), places)
        (HOME / 'streets' / deck.name).write_text(json.dumps(out, separators=(',', ':')), encoding='utf-8', newline='\n')
        print(deck.stem, {k: len(v) for k, v in out.items() if isinstance(v, str)})
