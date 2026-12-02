"""Follow pavement visible on the campus illustration through gaps in the road vectors."""

from heapq import heappop, heappush
from math import hypot
from pathlib import Path

import cv2
import numpy as np
from shapely.geometry import LineString

from build_ground import C, K, parts
from build_planting import illustration


class MapPavement:
    def __init__(self, area, cache, obstacles, boundary):
        image, left, top, step = illustration(area, Path(cache))
        x0, y0, x1, y1 = boundary.bounds
        self.origin = np.array([x0, y0])
        self.spacing = 1.5
        yy, xx = np.mgrid[y0 : y1 : self.spacing, x0 : x1 : self.spacing]
        u = ((C * xx + 0.5 * yy - left) / step).astype("float32")
        v = ((top - K * (-0.5 * xx + C * yy)) / step).astype("float32")
        bgr = cv2.remap(image, u, v, cv2.INTER_LINEAR).astype("int16")
        low, high = bgr.min(axis=2), bgr.max(axis=2)
        # Neutral asphalt or light warm paving. Close only label / tree-symbol seams.
        pavement = ((high - low < 32) & (low > 46)).astype("uint8")
        self.paved = cv2.morphologyEx(
            pavement, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)
        )

        def pixels(ring):
            return np.rint(
                (np.asarray(ring.coords) - self.origin) / self.spacing
            ).astype("int32")

        land = np.zeros_like(pavement)
        for p in parts(boundary.difference(obstacles), "Polygon"):
            cv2.fillPoly(land, [pixels(p.exterior)], 1)
            for hole in p.interiors:
                cv2.fillPoly(land, [pixels(hole)], 0)
        self.mask = self.paved & land
        self.labels = cv2.connectedComponents(self.mask, connectivity=4)[1]
        self.obstacles = obstacles
        self.boundary = boundary

    def link(self, a, b):
        def cell(p):
            return tuple(
                np.rint((np.array(p) - self.origin) / self.spacing).astype(int)
            )

        def world(p):
            return tuple(self.origin + np.array(p) * self.spacing)

        if self.obstacles.intersects(a) or self.obstacles.intersects(b):
            return None
        start, end = cell(a.coords[0]), cell(b.coords[0])
        h, w = self.mask.shape

        def endpoint(p):
            x, y = p
            near = [
                (hypot(i - x, j - y), (i, j))
                for i in range(max(x - 3, 0), min(x + 4, w))
                for j in range(max(y - 3, 0), min(y + 4, h))
                if self.mask[j, i]
            ]
            return min(near)[1] if near else None

        start, end = endpoint(start), endpoint(end)
        if start is None or end is None:
            return None
        if self.labels[start[1], start[0]] != self.labels[end[1], end[0]]:
            return None
        steps = [(i, j, hypot(i, j)) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j]
        costs = {start: 0}
        parent = {}
        frontier = [(0, 0, start)]
        limit = min(135, 1.65 * a.distance(b) + 15) / self.spacing
        while frontier:
            estimate, dist, point = heappop(frontier)
            if dist != costs[point]:
                continue
            if estimate > limit:
                return None
            if point == end:
                cells = [point]
                while point in parent:
                    point = parent[point]
                    cells.append(point)
                line = LineString(
                    [a.coords[0], *(world(p) for p in reversed(cells)), b.coords[0]]
                ).simplify(0.65)
                if self.boundary.covers(line) and self.obstacles.disjoint(line):
                    return line
                return None
            x, y = point
            for dx, dy, cost in steps:
                i, j = x + dx, y + dy
                if not (0 <= i < w and 0 <= j < h and self.mask[j, i]):
                    continue
                if dx and dy and not (self.mask[y, i] and self.mask[j, x]):
                    continue
                length = dist + cost
                if length >= costs.get((i, j), float("inf")):
                    continue
                costs[i, j] = length
                parent[i, j] = point
                heappush(
                    frontier, (length + hypot(i - end[0], j - end[1]), length, (i, j))
                )
        return None
