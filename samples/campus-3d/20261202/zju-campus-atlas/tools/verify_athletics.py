"""Check grandstand clearance against the running surfaces in an exported campus GLB."""
import argparse
import json
import struct
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, MultiPoint


def check(path):
    raw = path.read_bytes()
    size, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+size])
    binary = memoryview(raw)[28+size:]

    def footprint(ident, name):
        points = []
        for node in doc['nodes']:
            if node.get('extras', {}).get('id') != ident or name not in node.get('name', ''):
                continue
            for primitive in doc['meshes'][node['mesh']]['primitives']:
                accessor = doc['accessors'][primitive['attributes']['POSITION']]
                view = doc['bufferViews'][accessor['bufferView']]
                offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
                xyz = np.frombuffer(binary, '<f4', 3*accessor['count'], offset).reshape(-1, 3)
                points.extend(xyz[:, [0, 2]])
        assert points, f'Missing {ident} {name}'
        return MultiPoint(points).convex_hull

    tracks = [footprint(i, '跑道缓冲区') for i in ('956', '955')]
    seats = footprint('742', '双向阶梯坐席')
    roof = footprint('742', '轻型看台遮棚')
    mid = np.array(seats.centroid.coords[0])
    assert all(track.disjoint(part) for track in tracks for part in (seats, roof)), 'Track overlap'
    axes = []
    for track in tracks:
        edges = np.diff(np.asarray(track.exterior.coords), axis=0)
        straight = max(edges, key=np.linalg.norm)
        axes.append(straight / np.linalg.norm(straight) * np.sign(straight[1]))
    along = np.sum(axes, axis=0)
    along /= np.linalg.norm(along)
    across = np.array([along[1], -along[0]])
    assert abs((mid-np.mean([p.centroid.coords[0] for p in tracks],axis=0)) @ along) < .1, 'Off midfield'
    for dz, part in [(-35,seats),(0,seats),(35,seats),(0,roof)]:
        pos = mid + dz*along
        section = LineString([pos-200*across, pos+200*across])
        span = section.intersection(part)
        gaps = [span.distance(section.intersection(track)) for track in tracks]
        assert min(gaps)>0 and abs(gaps[0]-gaps[1])<.08, (dz,gaps)
        print(f'{dz:+d} m · west {gaps[0]:.2f} m · east {gaps[1]:.2f} m')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    check(parser.parse_args().model)
