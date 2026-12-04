"""Weather corridor grid for the heatmap.

The corridor is every grid cell a route passes through plus its 8 neighbours.
The cell size starts at 0.25° and grows until the corridor fits the location
budget, so long trips get a coarser grid instead of blowing the weather quota.
"""

from __future__ import annotations

import math

from ..domain import geo

CELL_SIZES_DEG = (0.25, 0.3, 0.4, 0.5, 0.75, 1.0, 1.5, 2.0)
HOURS = 48  # slider covers 0..48 h inclusive


def corridor_cells(routes: list[list[geo.LatLon]], max_cells: int) -> tuple[list[geo.LatLon], float]:
    cells: set[tuple[int, int]] = set()
    size = CELL_SIZES_DEG[-1]
    for size in CELL_SIZES_DEG:
        cells = set()
        step_mi = size * 69 / 3  # sample a few times per cell
        for coords in routes:
            for lat, lon in geo.resample(coords, geo.cumulative_miles(coords), step_mi):
                i, j = math.floor(lat / size), math.floor(lon / size)
                for di in (-1, 0, 1):
                    for dj in (-1, 0, 1):
                        cells.add((i + di, j + dj))
        if len(cells) <= max_cells:
            break
    centers = sorted(((i + 0.5) * size, (j + 0.5) * size) for i, j in cells)
    return [(round(a, 4), round(b, 4)) for a, b in centers], size
