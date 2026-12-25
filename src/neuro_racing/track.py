"""Race tracks: closed splines with a precomputed distance field.

Author: Kamal Sroor (https://github.com/kamalsroor1)

Coordinates are in world units (1 unit = 0.15 m) with y pointing down the map.
The distance field turns "how far is the edge of the road?" into a bilinear
lookup, which keeps ray casting and collision checks cheap for a whole population.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import cache

import numpy as np

WIDTH, HEIGHT = 1200, 720
METERS = 0.15  # metres per world unit
_CELL = 4
_STEP = 8


@dataclass(frozen=True)
class TrackSpec:
    """The hand-made description of a track."""

    key: str
    name: str
    scenery: str
    width: float
    points: tuple[tuple[float, float], ...]


def wrap_angle(angle: np.ndarray | float) -> np.ndarray | float:
    """Wrap an angle to [-pi, pi]."""
    return np.arctan2(np.sin(angle), np.cos(angle))


def _resample(points: np.ndarray, step: float) -> tuple[np.ndarray, float]:
    """Closed centripetal Catmull-Rom spline, sampled at equal distances."""
    p0, p1 = np.roll(points, 1, axis=0), points
    p2, p3 = np.roll(points, -1, axis=0), np.roll(points, -2, axis=0)

    def spacing(a: np.ndarray, b: np.ndarray) -> np.ndarray:
        return np.sqrt(np.linalg.norm(b - a, axis=1))[:, None]

    d1, d2, d3 = spacing(p0, p1), spacing(p1, p2), spacing(p2, p3)
    m1 = p2 - p1 + d2 * ((p1 - p0) / d1 - (p2 - p0) / (d1 + d2))
    m2 = p2 - p1 + d2 * ((p3 - p2) / d3 - (p3 - p1) / (d2 + d3))
    t = np.linspace(0, 1, 60, endpoint=False)[None, :, None]
    dense = (
        (2 * t**3 - 3 * t**2 + 1) * p1[:, None]
        + (t**3 - 2 * t**2 + t) * m1[:, None]
        + (-2 * t**3 + 3 * t**2) * p2[:, None]
        + (t**3 - t**2) * m2[:, None]
    ).reshape(-1, 2)
    closed = np.vstack([dense, dense[:1]])
    travelled = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))])
    length = float(travelled[-1])
    count = round(length / step)
    at = np.arange(count) * length / count
    line = np.column_stack([np.interp(at, travelled, closed[:, k]) for k in range(2)])
    return line, length


class Track:
    """A drivable circuit built from a :class:`TrackSpec`."""

    def __init__(self, spec: TrackSpec):
        self.key, self.name, self.scenery = spec.key, spec.name, spec.scenery
        self.width, self.half = spec.width, spec.width / 2
        self.points, self.length = _resample(np.array(spec.points, dtype=float), _STEP)
        self.count = len(self.points)
        self.step = self.length / self.count
        ahead, behind = np.roll(self.points, -1, axis=0), np.roll(self.points, 1, axis=0)
        self.heading = np.arctan2(*(ahead - behind).T[::-1])
        turn = wrap_angle(np.roll(self.heading, -3) - np.roll(self.heading, 3))
        self.curvature = turn / (6 * self.step)
        self._field = self._distance_field()
        self._columns = self._field.shape[1]
        self._flat = self._field.ravel()

    def _distance_field(self) -> np.ndarray:
        """Distance to the centre line at every grid corner."""
        xs, ys = np.arange(0, WIDTH + 1, _CELL), np.arange(0, HEIGHT + 1, _CELL)
        grid = np.stack(np.meshgrid(xs, ys), axis=-1).reshape(-1, 1, 2).astype(float)
        a = self.points[None]
        along = np.roll(self.points, -1, axis=0)[None] - a
        best = np.empty(len(grid))
        for part in np.array_split(np.arange(len(grid)), 24):  # bounded memory
            offset = grid[part] - a
            t = np.clip((offset * along).sum(-1) / (along**2).sum(-1), 0, 1)[..., None]
            best[part] = np.sqrt((((offset - along * t) ** 2).sum(-1)).min(axis=1))
        return best.reshape(len(ys), len(xs))

    def edge(self, x: np.ndarray, y: np.ndarray) -> np.ndarray:
        """Distance to the edge of the road: positive on the road, negative off it."""
        fx = np.clip(np.asarray(x) / _CELL, 0, WIDTH / _CELL - 1e-3)
        fy = np.clip(np.asarray(y) / _CELL, 0, HEIGHT / _CELL - 1e-3)
        ix, iy = fx.astype(np.intp), fy.astype(np.intp)
        tx, ty = fx - ix, fy - iy
        k, flat, row = iy * self._columns + ix, self._flat, self._columns
        top = flat[k] * (1 - tx) + flat[k + 1] * tx
        bottom = flat[k + row] * (1 - tx) + flat[k + row + 1] * tx
        return self.half - (top * (1 - ty) + bottom * ty)

    def cast(self, x: np.ndarray, y: np.ndarray, angle: np.ndarray, reach: float) -> np.ndarray:
        """Distance each ray travels before leaving the road, up to ``reach``."""
        shape = np.broadcast_shapes(np.shape(x), np.shape(y), np.shape(angle))
        x0 = np.broadcast_to(x, shape).ravel()
        y0 = np.broadcast_to(y, shape).ravel()
        cos = np.broadcast_to(np.cos(angle), shape).ravel()
        sin = np.broadcast_to(np.sin(angle), shape).ravel()
        travelled = np.zeros(x0.size)
        active = np.arange(x0.size)
        for _ in range(48):  # sphere tracing: step by the distance to the nearest edge
            t = travelled[active]
            gap = self.edge(x0[active] + cos[active] * t, y0[active] + sin[active] * t)
            moving = gap >= 0.8
            active, t = active[moving], t[moving] + np.maximum(gap[moving], 1.2)
            travelled[active] = np.minimum(t, reach)
            active = active[t < reach]
            if not active.size:
                break
        return travelled.reshape(shape)

    def locate(self, x: np.ndarray, y: np.ndarray, last: np.ndarray) -> np.ndarray:
        """Nearest centre-line index, searching around the last known one."""
        nearby = (last[:, None] + np.arange(-8, 9)) % self.count
        near = self.points[nearby]
        gap = (near[..., 0] - x[:, None]) ** 2 + (near[..., 1] - y[:, None]) ** 2
        return nearby[np.arange(len(nearby)), gap.argmin(axis=1)]

    def clearance(self) -> float:
        """Smallest distance between two parts of the track that are not neighbours."""
        gap = np.linalg.norm(self.points[:, None] - self.points[None], axis=-1)
        apart = np.abs(np.arange(self.count)[:, None] - np.arange(self.count)[None])
        apart = np.minimum(apart, self.count - apart)
        return float(gap[apart >= round(self.width * 2.2 / self.step)].min())

    def min_radius(self) -> float:
        """Radius of the tightest corner."""
        return float(1 / np.abs(self.curvature).max())


TRACKS: dict[str, TrackSpec] = {
    spec.key: spec
    for spec in (
        TrackSpec(
            "desert",
            "Desert Loop",
            "desert",
            90,
            (
                (600, 610),
                (330, 612),
                (150, 545),
                (112, 360),
                (185, 175),
                (380, 112),
                (555, 185),
                (655, 315),
                (790, 335),
                (862, 205),
                (975, 108),
                (1092, 205),
                (1085, 420),
                (965, 575),
            ),
        ),
        TrackSpec(
            "coast",
            "Coastal Bay",
            "beach",
            88,
            (
                (600, 560),
                (380, 625),
                (170, 570),
                (95, 390),
                (150, 190),
                (330, 95),
                (520, 165),
                (690, 270),
                (860, 165),
                (1010, 95),
                (1110, 230),
                (1050, 390),
                (1090, 540),
                (950, 635),
                (780, 600),
            ),
        ),
        TrackSpec(
            "canyon",
            "Canyon Bend",
            "canyon",
            84,
            (
                (600, 635),
                (250, 635),
                (105, 540),
                (165, 405),
                (360, 375),
                (465, 280),
                (440, 150),
                (560, 75),
                (800, 80),
                (900, 175),
                (930, 300),
                (1070, 375),
                (1110, 520),
                (970, 630),
            ),
        ),
        TrackSpec(
            "downtown",
            "Downtown Night",
            "city",
            78,
            (
                (860, 645),
                (690, 640),
                (590, 545),
                (470, 545),
                (370, 640),
                (190, 640),
                (95, 560),
                (100, 410),
                (185, 335),
                (300, 325),
                (370, 250),
                (380, 145),
                (470, 78),
                (690, 78),
                (775, 150),
                (785, 250),
                (870, 320),
                (1020, 325),
                (1105, 410),
                (1100, 560),
                (1010, 640),
            ),
        ),
        TrackSpec(
            "lakeside",
            "Lakeside",
            "forest",
            76,
            (
                (600, 640),
                (430, 545),
                (260, 630),
                (105, 530),
                (195, 370),
                (100, 215),
                (245, 90),
                (430, 180),
                (600, 85),
                (780, 180),
                (955, 90),
                (1100, 215),
                (1000, 370),
                (1100, 530),
                (940, 632),
                (770, 545),
            ),
        ),
        TrackSpec(
            "riverside",
            "Riverside",
            "forest",
            76,
            (
                (600, 640),
                (270, 640),
                (105, 565),
                (150, 445),
                (320, 415),
                (395, 320),
                (310, 235),
                (135, 205),
                (140, 92),
                (330, 76),
                (610, 90),
                (730, 185),
                (640, 300),
                (600, 420),
                (700, 505),
                (850, 450),
                (905, 300),
                (925, 140),
                (1035, 80),
                (1118, 200),
                (1100, 500),
                (960, 635),
            ),
        ),
        TrackSpec(
            "harbor",
            "Harbor",
            "harbor",
            74,
            (
                (600, 645),
                (170, 645),
                (85, 560),
                (170, 475),
                (780, 475),
                (870, 385),
                (780, 295),
                (180, 295),
                (85, 200),
                (180, 100),
                (1010, 100),
                (1110, 200),
                (1110, 545),
                (1010, 645),
            ),
        ),
        TrackSpec(
            "alpine",
            "Alpine Pass",
            "snow",
            72,
            (
                (640, 652),
                (190, 652),
                (85, 560),
                (90, 170),
                (190, 75),
                (290, 170),
                (300, 430),
                (392, 520),
                (485, 430),
                (490, 170),
                (588, 75),
                (685, 170),
                (690, 430),
                (782, 520),
                (875, 430),
                (880, 170),
                (985, 75),
                (1100, 170),
                (1112, 560),
                (1010, 652),
            ),
        ),
        TrackSpec(
            "oldtown",
            "Old Town",
            "city",
            66,
            (
                (640, 645),
                (430, 645),
                (350, 565),
                (340, 490),
                (260, 420),
                (160, 400),
                (90, 320),
                (95, 160),
                (170, 85),
                (330, 85),
                (405, 160),
                (410, 270),
                (480, 335),
                (560, 330),
                (620, 260),
                (625, 150),
                (700, 80),
                (1020, 80),
                (1108, 150),
                (1100, 265),
                (1020, 325),
                (870, 335),
                (800, 415),
                (875, 495),
                (1030, 500),
                (1108, 570),
                (1030, 645),
            ),
        ),
        TrackSpec(
            "grandprix",
            "Grand Prix",
            "circuit",
            62,
            (
                (700, 650),
                (240, 650),
                (95, 590),
                (115, 470),
                (265, 435),
                (335, 345),
                (235, 255),
                (100, 200),
                (140, 80),
                (330, 72),
                (460, 140),
                (485, 290),
                (580, 400),
                (705, 350),
                (695, 225),
                (640, 130),
                (730, 65),
                (970, 65),
                (1112, 125),
                (1070, 240),
                (915, 250),
                (845, 345),
                (930, 440),
                (1090, 450),
                (1112, 590),
                (980, 650),
            ),
        ),
    )
}  # ordered by difficulty: the road narrows and the corners multiply


@cache
def load_track(key: str) -> Track:
    """Build a track once and reuse it."""
    if key not in TRACKS:
        raise KeyError(f"unknown track {key!r}; choose from {', '.join(TRACKS)}")
    return Track(TRACKS[key])
