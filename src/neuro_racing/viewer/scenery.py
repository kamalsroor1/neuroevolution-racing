"""Turns a track into a 3D scene: painted ground, barriers and props.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from ..track import HEIGHT, METERS, WIDTH, Track
from .meshes import (
    Mesh,
    add_building,
    add_palm,
    add_pine,
    add_tree,
    blob,
    box,
    cone,
    pick,
    rgb,
)
from .stage import Stage

# scenery: (mood, ground, verge next to the road, asphalt)
LOOKS = {
    "desert": ("day", "#dcb377", "#cfa265", "#4a4645"),
    "beach": ("day", "#ead3a0", "#dcc48d", "#4b4d52"),
    "canyon": ("evening", "#c98a5c", "#b9784c", "#4a4345"),
    "city": ("night", "#5a6072", "#6d7488", "#33363f"),
    "forest": ("day", "#79a95a", "#6a9a4e", "#4a4c50"),
    "harbor": ("day", "#aeb3b8", "#9ea4aa", "#46494e"),
    "snow": ("snow", "#eef3f8", "#dde6ef", "#50545c"),
    "circuit": ("day", "#7fb35f", "#c9b98d", "#43454a"),
}


def to_world(x, y):
    """Track units to metres, with the map centred on the origin and y pointing up."""
    return (np.asarray(x) - WIDTH / 2) * METERS, (HEIGHT / 2 - np.asarray(y)) * METERS


def _corner_points(track: Track) -> np.ndarray:
    """Centre-line indices that belong to a real corner, slightly extended."""
    sharp = np.abs(track.curvature) > 1 / 210
    wide = sharp.copy()
    for shift in range(-4, 5):
        wide |= np.roll(sharp, shift)
    return np.flatnonzero(wide)


def paint_ground(track: Track) -> Image.Image:
    """Paint the map from the track's distance field, two pixels per unit."""
    _, ground, verge, asphalt = LOOKS[track.scenery]
    rng = np.random.default_rng(7)
    ys, xs = np.mgrid[0 : HEIGHT * 2, 0 : WIDTH * 2] / 2 + 0.25
    edge = track.edge(xs, ys)[..., None]

    def blend(base, color, mask):
        return base + (color - base) * np.clip(mask, 0, 1)

    def noise(cells: int, strength: float) -> np.ndarray:
        small = Image.fromarray(rng.integers(0, 255, (cells * 3 // 5, cells), dtype=np.uint8))
        return (np.asarray(small.resize((WIDTH * 2, HEIGHT * 2), Image.Resampling.BICUBIC)) / 255 - 0.5)[
            ..., None
        ] * strength

    picture = rgb(ground) + noise(40, 0.06) + noise(400, 0.05)
    picture = blend(picture, rgb(verge) + noise(300, 0.05), (edge + 16) / 5)
    road = rgb(asphalt) + noise(1100, 0.05) + noise(60, 0.03)
    road = road - 0.05 * np.exp(-(((edge - track.half * 0.75) / 9) ** 2))  # rubber on the line
    picture = blend(picture, road, edge * 2 + 0.5)
    lines = np.minimum((edge - 2.2) * 2, (4.0 - edge) * 2)
    picture = blend(picture, rgb("#f3f5f7"), lines)
    image = Image.fromarray((np.clip(picture, 0, 1) * 255).astype(np.uint8))

    pen = ImageDraw.Draw(image)
    points, heading = track.points, track.heading
    normal = np.column_stack([-np.sin(heading), np.cos(heading)])
    for i in _corner_points(track):  # red and white kerbs
        j = (i + 1) % track.count
        for side in (-1, 1):
            quad = [points[k] + normal[k] * side * (track.half + d) for k, d in ((i, -1), (j, -1), (j, 5), (i, 5))]
            color = "#d8342c" if (i // 2) % 2 else "#f7f7f7"
            pen.polygon([tuple(p * 2) for p in quad], fill=color)
    along = np.array([np.cos(heading[0]), np.sin(heading[0])])
    cells = round(track.width / 5)
    for i in range(cells):  # chequered start line
        for j in range(3):
            corner = points[0] + normal[0] * (i / cells - 0.5) * track.width + along * j * 5
            quad = [corner, corner + along * 5, corner + along * 5 + normal[0] * 5, corner + normal[0] * 5]
            pen.polygon([tuple(p * 2) for p in quad], fill="#f7f7f7" if (i + j) % 2 else "#17181c")
    return image.filter(ImageFilter.GaussianBlur(0.6))


def _barriers(track: Track, mesh: Mesh) -> None:
    corners = set(_corner_points(track).tolist())
    normal = np.column_stack([-np.sin(track.heading), np.cos(track.heading)])
    for side in (-1, 1):
        rail = track.points + normal * side * (track.half + 14)
        clear = track.edge(rail[:, 0], rail[:, 1]) < -12
        x, y = to_world(rail[:, 0], rail[:, 1])
        for i in range(track.count):
            j = (i + 1) % track.count
            length = float(np.hypot(x[j] - x[i], y[j] - y[i]))
            if not (clear[i] and clear[j]) or length < 0.05:
                continue
            color = ("#d3352f" if (i // 2) % 2 else "#fafafa") if i in corners else "#c3c9d1"
            angle = np.degrees(np.arctan2(y[j] - y[i], x[j] - x[i]))
            mesh.add(box(length + 0.05, 0.25, 0.6), color, (x[i] + x[j]) / 2, (y[i] + y[j]) / 2, 0, angle)


def _gantry(track: Track, mesh: Mesh) -> None:
    x, y = to_world(*track.points[0])
    angle, half = -np.degrees(track.heading[0]), (track.half + 17) * METERS
    for k in (-1, 1):
        mesh.add(box(0.3, 0.3, 6, 0, half * k), "#2a2d33", x, y, 0, angle)
    mesh.add(box(0.35, half * 2 + 0.3, 1.3, 0, 0, 4.8), "#16181d", x, y, 0, angle)
    cells = 24
    for i in range(cells):
        for j in range(2):
            if (i + j) % 2:
                tile = box(0.42, half * 2 / cells, 0.5, 0, -half + (i + 0.5) * half * 2 / cells, 4.95 + j * 0.5)
                mesh.add(tile, "#ffffff", x, y, 0, angle)


def _prop(kind: str, mesh: Mesh, glow: Mesh, x: float, y: float, r: float, rng) -> None:
    heading = float(rng.uniform(0, 360))
    if kind in ("desert", "canyon"):
        if kind == "desert" and rng.random() < 0.55:  # cactus
            h = rng.uniform(1.8, 3.2)
            mesh.add(cone(0.3, 0.26, h, 8), "#4f8a4c", x, y)
            for k in (-1, 1):
                mesh.add(box(0.8, 0.28, 0.28, 0.45 * k, 0, h * 0.45), "#4f8a4c", x, y, 0, heading)
                mesh.add(
                    cone(0.17, 0.15, h * 0.35, 7),
                    "#5a9856",
                    x + 0.8 * k * np.cos(np.radians(heading)),
                    y + 0.8 * k * np.sin(np.radians(heading)),
                    h * 0.45,
                )
        else:
            tones = ["#b5643c", "#a4553a", "#c27547"] if kind == "canyon" else ["#b98f62", "#a87f56", "#c79d6e"]
            z, size = 0.0, r * (0.8 if kind == "canyon" else 0.5)
            for _ in range(4 if kind == "canyon" else 2):  # layered rock
                h = size * rng.uniform(0.45, 0.7)
                mesh.add(cone(size, size * 0.86, h, 9, z), pick(rng, tones), x, y, 0, heading)
                z, size = z + h, size * rng.uniform(0.7, 0.85)
    elif kind == "beach":
        if rng.random() < 0.5:
            add_palm(mesh, x, y, rng.uniform(5, 8), rng)
        else:
            color = pick(rng, ["#e2574c", "#2f8fc4", "#f0a63a", "#3aa389"])
            mesh.add(cone(0.05, 0.05, 2.4, 6), "#f3efe6", x, y).add(cone(1.9, 0.05, 0.7, 10, 2.2), color, x, y)
            mesh.add(box(1.8, 0.7, 0.25, 0.5, 1.2), "#fffaf0", x, y, 0, heading)
    elif kind == "city":
        wall = pick(rng, ["#545f80", "#606b8c", "#4a5372", "#6a6580"])
        w, d = rng.uniform(1.1, 1.5, 2) * r
        add_building(mesh, glow, x, y, w, d, rng.uniform(5, 13), wall, rng)
    elif kind == "harbor":
        colors = ["#cf5a40", "#e0ab3f", "#3f8f80", "#4d7fbd", "#e9edf0"]
        angle = pick(rng, [0, 90])
        for row in (-1, 0, 1):
            for level in range(int(rng.integers(1, 4))):
                mesh.add(box(6, 2.3, 2.4, 0, row * 2.5, level * 2.45), pick(rng, colors), x, y, 0, angle)
    elif kind == "snow":
        if rng.random() < 0.65:
            add_pine(mesh, x, y, rng.uniform(1.8, 3), snow=True)
        else:
            mesh.add(blob(r * 0.55, rng), "#94806f", x, y, r * 0.1).add(blob(r * 0.4, rng), "#fbfdff", x, y, r * 0.36)
    elif kind == "circuit" and r > 6:
        shirts = ["#dc2626", "#1f6fd6", "#f0b429", "#ffffff", "#2f8f6b", "#33383f"]
        for row in range(6):  # grandstand
            mesh.add(box(12, 1, 0.55 * (row + 1), 0, row - 2.5), "#d3d9e0", x, y)
            for k in np.arange(-5.6, 5.7, 0.7):
                if rng.random() < 0.8:
                    mesh.add(box(0.36, 0.3, 0.75, k, row - 2.5, 0.55 * (row + 1)), pick(rng, shirts), x, y)
        mesh.add(box(12.6, 6.6, 0.18, 0, 0, 6), "#c0392b", x, y)
        for k in (-1, 1):
            mesh.add(cone(0.12, 0.12, 6, 6), "#8b949e", x + 6 * k, y + 3)
    elif rng.random() < 0.3:
        add_pine(mesh, x, y, rng.uniform(1.8, 2.8))
    else:
        add_tree(mesh, x, y, rng.uniform(1.4, 2.4), rng)


def build(stage: Stage, track: Track) -> None:
    """Replace the current scenery with this track."""
    mood, ground, *_ = LOOKS[track.scenery]
    root = stage.clear_scenery()
    stage.set_mood(mood, 115)
    base = Mesh().add(box(1400, 1400, 0.5, 0, 0, -0.56), ground)
    stage.attach(base, root)
    stage.decal(paint_ground(track), WIDTH * METERS, HEIGHT * METERS, root)

    mesh, glow, rng = Mesh(), Mesh(), np.random.default_rng(len(track.key) * 101)
    _barriers(track, mesh)
    _gantry(track, mesh)
    big = track.scenery in ("city", "harbor", "canyon", "circuit")
    placed: list[tuple[float, float, float]] = []
    for _ in range(1500):
        if len(placed) >= (75 if big else 120):
            break
        r = rng.uniform(4.5, 7.5) if big else rng.uniform(1.8, 3)
        x, y = rng.uniform(-0.12, 1.12) * WIDTH, rng.uniform(-0.12, 1.12) * HEIGHT
        off_map = not (0 < x < WIDTH and 0 < y < HEIGHT)
        if off_map and rng.random() < 0.3 or y > HEIGHT * 1.03:  # keep the view open in front
            continue
        if not off_map and track.edge(x, y) > -(r / METERS + 20):
            continue
        wx, wy = to_world(x, y)
        gap = r * (1.9 if big else 1.2)
        if any((wx - a) ** 2 + (wy - b) ** 2 < (gap + c) ** 2 for a, b, c in placed):
            continue
        placed.append((wx, wy, r * 0.8))
        _prop(track.scenery, mesh, glow, float(wx), float(wy), r, rng)
    stage.attach(mesh, root)
    stage.attach(glow, root, unlit=True)
    if track.scenery in ("beach", "harbor"):  # open water behind the track
        water = Mesh().add(box(1400, 500, 0.1, 0, 60 + 250 + 12, -0.05), "#2f93ab")
        stage.attach(water, root, gloss=0.5)
