"""Cross-check the public demo pin against the VWorld building outline.
Source: https://github.com/hanbyul-here/seoul-building-explorer-2024
The building register records lots, not storefronts or entrance positions.
Only used in manual data verification, never in client or server bundles.
"""
from functools import lru_cache
import gzip
import math
import urllib.request
from pmtiles.reader import Reader
from mapbox_vector_tile import decode
from shapely.geometry import shape

SOURCE = 'https://seoul-building-2023.s3.ap-northeast-2.amazonaws.com/bd_2023.pmtiles'


@lru_cache(maxsize=24)
def read_part(offset, length):
    request = urllib.request.Request(SOURCE, headers={'Range': f'bytes={offset}-{offset+length-1}'})
    with urllib.request.urlopen(request, timeout=20) as response:
        if response.status != 206:
            raise ValueError('Expected a byte range from the building register')
        return response.read(length)


def building(x, y, dong, lot):
    archive = Reader(read_part)
    tile = archive.get(16, x, y)
    if tile[:2] == b'\x1f\x8b':
        tile = gzip.decompress(tile)
    layers = decode(tile, default_options={'y_coord_down': True})
    layer = layers['bd_2023']
    lots = [str(f['properties'].get('BEONJI')) for f in layer['features'] if '신사' in str(f['properties'].get('DONG'))]
    print(f'::notice::신사동 건물 대조 {x}/{y} {len(lots)}동, 25번지 {sorted(l for l in lots if l.zfill(8).startswith("0025"))[:24]}')
    matches = [shape(f['geometry']) for f in layer['features']
               if f['properties'].get('DONG') == dong and str(f['properties'].get('BEONJI')).zfill(8) == lot]
    if not matches: return None
    if len(matches) != 1:
        raise ValueError(f'Expected one {dong} building on lot {lot}, found {len(matches)}')
    footprint = matches[0]
    point = footprint.centroid
    assert footprint.contains(point)
    lon = (x + point.x/layer['extent']) / 65536 * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+point.y/layer['extent'])/65536))))
    return lat, lon


# 서울 은평구 증산로21길 8-5 = 신사동 25-38 (도로명주소 DB, 2022-11).
for dx, dy in [(0,0), (0,-1), (-1,0), (1,0), (0,1)]:
    point = building(55871+dx, 25372+dy, '신사동', '00250038')
    if point:
        latitude, longitude = point
        print(f'::notice::서울 은평구 증산로21길 8-5 건물 중심 {latitude:.7f}, {longitude:.7f}')
        break
else:
    raise ValueError('신사동 25-38 건물 미확인')
