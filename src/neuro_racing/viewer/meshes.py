"""Procedural low-poly geometry. Everything on screen is generated here, no asset files.

Author: Kamal Sroor (https://github.com/kamalsroor1)

Meshes are triangle soups held in NumPy arrays. Axes: x forward, y left, z up.
"""

from __future__ import annotations

import numpy as np
from panda3d.core import (
    Geom,
    GeomEnums,
    GeomNode,
    GeomTriangles,
    GeomVertexArrayFormat,
    GeomVertexData,
    GeomVertexFormat,
)


def rgb(color: str) -> np.ndarray:
    """``#rrggbb`` as floats in [0, 1]."""
    return np.array([int(color[i : i + 2], 16) for i in (1, 3, 5)]) / 255


def loft(rings: np.ndarray) -> np.ndarray:
    """Skin a sequence of rings, shaped (rings, points, 3), and cap both ends.

    Rings run counter-clockwise when seen from the last ring towards the first.
    """
    rings = np.asarray(rings, dtype=float)
    a, b = rings[:-1], rings[1:]
    a2, b2 = np.roll(a, -1, axis=1), np.roll(b, -1, axis=1)
    sides = np.concatenate([np.stack([a, b2, b], 2), np.stack([a, a2, b2], 2)]).reshape(-1, 3, 3)
    caps = []
    for ring, flip in ((rings[0], False), (rings[-1], True)):
        fan = [[ring[0], ring[i], ring[i + 1]] for i in range(1, len(ring) - 1)]
        caps.append(np.array(fan) if flip else np.array(fan)[:, ::-1])
    return np.concatenate([sides, *caps])


def box(length: float, width: float, height: float, x=0.0, y=0.0, z=0.0) -> np.ndarray:
    """A box centred on (x, y) with its base at ``z``."""
    ys, zs = np.array([-1, 1, 1, -1]) * width / 2 + y, np.array([0, 0, 1, 1]) * height + z
    ring = np.column_stack([np.zeros(4), ys, zs])
    return loft([ring + [x - length / 2, 0, 0], ring + [x + length / 2, 0, 0]])


def cone(bottom: float, top: float, height: float, sides: int = 10, z=0.0) -> np.ndarray:
    """A vertical cone, or a cylinder when both radii match."""
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    circle = np.column_stack([np.cos(a), np.sin(a)])
    levels = ((bottom, z), (top, z + height))
    return loft([np.column_stack([circle * max(r, 1e-3), np.full(sides, h)]) for r, h in levels])


def blob(radius: float, rng: np.random.Generator, rough: float = 0.18, z=0.0) -> np.ndarray:
    """A lumpy sphere for tree crowns and rocks."""
    rows, cols = 6, 9
    polar = np.linspace(np.pi - 0.02, 0.02, rows)[:, None]
    around = np.linspace(0, 2 * np.pi, cols, endpoint=False)[None]
    r = radius * (1 + rng.uniform(-rough, rough, (rows, cols)))
    rings = np.stack(
        [np.sin(polar) * np.cos(around) * r, np.sin(polar) * np.sin(around) * r, np.cos(polar) * r + z], -1
    )
    return loft(rings)


def turn(triangles: np.ndarray, degrees: float) -> np.ndarray:
    """Rotate around the vertical axis."""
    c, s = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
    return triangles @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


class Mesh:
    """Collects coloured shapes and bakes them into a single draw call."""

    _format = None

    def __init__(self) -> None:
        self._triangles: list[np.ndarray] = []
        self._colors: list[np.ndarray] = []

    def add(self, triangles: np.ndarray, color: str, x=0.0, y=0.0, z=0.0, heading=0.0) -> Mesh:
        """Add a shape at a position, turned by ``heading`` degrees."""
        placed = turn(triangles, heading) if heading else triangles
        self._triangles.append(placed + [x, y, z])
        self._colors.append(np.tile(rgb(color), (len(triangles), 1)))
        return self

    def node(self, name: str) -> GeomNode:
        """Bake everything into a Panda3D node with flat-shaded normals."""
        node = GeomNode(name)
        if not self._triangles:
            return node
        triangles = np.concatenate(self._triangles)
        normals = np.cross(triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0])
        normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-9)
        count = len(triangles) * 3
        table = np.ones((count, 10), dtype=np.float32)
        table[:, :3] = triangles.reshape(-1, 3)
        table[:, 3:6] = np.repeat(normals, 3, axis=0)
        table[:, 6:9] = np.repeat(np.concatenate(self._colors), 3, axis=0)
        if Mesh._format is None:
            layout = GeomVertexArrayFormat()
            layout.addColumn("vertex", 3, GeomEnums.NTFloat32, GeomEnums.CPoint)
            layout.addColumn("normal", 3, GeomEnums.NTFloat32, GeomEnums.CNormal)
            layout.addColumn("color", 4, GeomEnums.NTFloat32, GeomEnums.CColor)
            Mesh._format = GeomVertexFormat.registerFormat(GeomVertexFormat(layout))
        data = GeomVertexData(name, Mesh._format, GeomEnums.UHStatic)
        data.uncleanSetNumRows(count)
        memoryview(data.modifyArray(0)).cast("B")[:] = table.tobytes()
        primitive = GeomTriangles(GeomEnums.UHStatic)
        primitive.addConsecutiveVertices(0, count)
        geom = Geom(data)
        geom.addPrimitive(primitive)
        node.addGeom(geom)
        return node


# ---------- The car ----------

_WHEEL_X, _WHEEL_Y, _WHEEL_R = 1.3, 0.78, 0.33


def _shell(xs, bottom, top, low_half, high_half, shoulder) -> np.ndarray:
    """A body panel: a rounded cross-section swept along the car."""
    rings = []
    for x, b, t, lo, hi in zip(xs, bottom, top, low_half, high_half, strict=True):
        s = min(shoulder, (t - b) * 0.45)
        rings.append([
            (x, -lo + 0.06, b), (x, lo - 0.06, b), (x, lo, b + s * 0.6), (x, (lo + hi) / 2, t - s),
            (x, hi - s, t), (x, -hi + s, t), (x, -(lo + hi) / 2, t - s), (x, -lo, b + s * 0.6),
        ])  # fmt: skip
    return loft(np.array(rings))


def car_mesh(paint: str, detailed: bool = True) -> Mesh:
    """A coupe, 4.2 m long and 1.8 m wide, facing +x with its centre at the origin."""
    xs = np.unique(np.concatenate([np.linspace(-2.1, 2.1, 29), [-1.72, -0.88, 0.88, 1.72]]))
    arch = np.zeros_like(xs)
    for wheel in (-_WHEEL_X, _WHEEL_X):
        inside = np.maximum(0.43**2 - (xs - wheel) ** 2, 0)
        arch = np.maximum(arch, np.where(inside > 0, _WHEEL_R + np.sqrt(inside), 0))
    top = np.interp(xs, [-2.1, -1.95, -1.75, 0.8, 1.5, 1.9, 2.1], [0.72, 0.9, 0.95, 0.93, 0.85, 0.72, 0.52])
    half = np.interp(xs, [-2.1, -1.8, 1.4, 1.9, 2.1], [0.8, 0.88, 0.88, 0.8, 0.66])
    mesh = Mesh()
    mesh.add(_shell(xs, np.minimum(np.maximum(arch, 0.27), top - 0.12), top, half, half - 0.05, 0.1), paint)

    glass_x = np.linspace(-1.75, 0.95, 15)
    glass_top = np.interp(glass_x, [-1.75, -1.35, -0.95, -0.1, 0.3, 0.95], [0.93, 1.24, 1.39, 1.41, 1.28, 0.93])
    lower, upper = np.full(15, 0.76), 0.76 - (glass_top - 0.93) * 0.36
    mesh.add(_shell(glass_x, np.full(15, 0.88), glass_top + 0.03, lower, upper, 0.05), "#1a232e")
    roof_x = np.linspace(-1.15, 0.1, 7)
    roof_top = np.interp(roof_x, [-1.15, -0.9, -0.1, 0.1], [1.4, 1.47, 1.47, 1.42])
    mesh.add(_shell(roof_x, roof_top - 0.07, roof_top, np.full(7, 0.61), np.full(7, 0.58), 0.03), paint)
    if not detailed:
        return mesh

    side = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], dtype=float)  # lay a cylinder on its side
    tyre = cone(_WHEEL_R, _WHEEL_R, 0.24, 18, -0.12) @ side
    rim = cone(0.2, 0.2, 0.26, 10, -0.13) @ side
    for x in (-_WHEEL_X, _WHEEL_X):
        for y in (-_WHEEL_Y, _WHEEL_Y):
            mesh.add(tyre, "#15161a", x, y, _WHEEL_R).add(rim, "#a3abb5", x, y, _WHEEL_R)
    for k in (-1, 1):
        mesh.add(box(0.16, 0.36, 0.1), "#fff8dc", 2.0, 0.44 * k, 0.56)
        mesh.add(box(0.08, 0.4, 0.11), "#d41b1b", -2.08, 0.52 * k, 0.68)
        mesh.add(box(0.2, 0.16, 0.12), paint, 0.66, 0.92 * k, 0.94)
        mesh.add(box(0.07, 0.03, 0.42), paint, -0.42, 0.7 * k, 0.94)
    mesh.add(box(0.05, 1.0, 0.13), "#15161a", 2.1, 0, 0.34)
    mesh.add(box(0.05, 1.2, 0.12), "#15161a", -2.1, 0, 0.38)
    mesh.add(box(1.7, 1.66, 0.08), "#15161a", 0, 0, 0.23)
    return mesh


# ---------- Scenery ----------


def pick(rng: np.random.Generator, options: list[str]) -> str:
    return options[int(rng.integers(len(options)))]


def add_tree(mesh: Mesh, x: float, y: float, size: float, rng: np.random.Generator) -> None:
    mesh.add(cone(size * 0.14, size * 0.09, size * 1.2, 7), "#7a5637", x, y)
    greens = ["#4f9a3f", "#5fae4a", "#458a3a", "#6cba53"]
    for _ in range(3):
        dx, dy = rng.uniform(-0.38, 0.38, 2) * size
        crown = blob(size * rng.uniform(0.62, 0.85), rng, 0.12)
        mesh.add(crown, pick(rng, greens), x + dx, y + dy, size * rng.uniform(1.5, 2.0))


def add_pine(mesh: Mesh, x: float, y: float, size: float, snow: bool = False) -> None:
    mesh.add(cone(size * 0.12, size * 0.1, size * 0.6, 6), "#6b4a30", x, y)
    for i in range(3):
        r, z = size * (0.8 - i * 0.2), size * (0.5 + i * 0.65)
        mesh.add(cone(r, r * 0.12, size, 8), "#2f6b46" if i % 2 else "#377a50", x, y, z)
        if snow:
            mesh.add(cone(r * 0.62, r * 0.1, size * 0.5, 8), "#f4f8fc", x, y, z + size * 0.52)


def add_palm(mesh: Mesh, x: float, y: float, height: float, rng: np.random.Generator) -> None:
    lean = rng.uniform(-0.06, 0.06, 2)
    for i in range(6):
        z = height * i / 6
        mesh.add(cone(0.2, 0.15, height / 6 + 0.05, 7, z), "#a57c4a", x + lean[0] * z, y + lean[1] * z)
    top = np.array([x + lean[0] * height, y + lean[1] * height, height])
    for i in range(9):
        t = np.linspace(0, 1, 5)
        reach, drop = height * 0.5 * t, height * (0.16 * t - 0.42 * t**2)
        width = 0.34 * np.sin(np.pi * np.clip(t * 0.9 + 0.1, 0, 1))
        left, right = np.column_stack([reach, width, drop]), np.column_stack([reach, -width, drop])
        leaf = np.concatenate([
            np.stack([left[:-1], right[:-1], right[1:]], 1), np.stack([left[:-1], right[1:], left[1:]], 1)
        ])  # fmt: skip
        both = np.concatenate([leaf, leaf[:, ::-1]])
        mesh.add(both, "#3f9446" if i % 2 else "#4fab50", *top, i * 40 + rng.uniform(-10, 10))


def add_building(mesh: Mesh, glow: Mesh, x, y, width, depth, height, wall, rng, lit=0.5) -> None:
    """A block with a grid of windows; lit windows go to the unshaded ``glow`` mesh."""
    mesh.add(box(width, depth, height), wall, x, y)
    mesh.add(box(width + 0.3, depth + 0.3, 0.3), "#c9ced8", x, y, height)
    mesh.add(box(width * 0.25, depth * 0.25, 0.8), "#8d95a3", x + width * 0.2, y, height + 0.3)
    for heading, span, off in ((0, width, depth), (90, depth, width), (180, width, depth), (270, depth, width)):
        for z in np.arange(0.9, height - 0.9, 1.5):
            for k in np.arange(-span / 2 + 0.8, span / 2 - 0.5, 1.25):
                on = rng.random() < lit
                pane = box(0.7, 0.05, 0.85, k, -off / 2 - 0.01)
                (glow if on else mesh).add(pane, "#ffd98a" if on else "#506275", x, y, z, heading)
