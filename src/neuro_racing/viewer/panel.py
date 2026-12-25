"""The side panel: what the network sees, what it decides and why.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

from dataclasses import dataclass, field
from functools import cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont

BACKGROUND, CARD, LINE = "#12151c", "#1b2029", "#2c3340"
INK, SOFT = "#f2f5f9", "#9aa5b5"
POSITIVE, NEGATIVE, HIGHLIGHT = "#4c93ff", "#ff8b3d", "#ffc21a"
SCALE = 2  # draw at twice the size and shrink, for smooth lines


@cache
def _font(size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.load_default(size * SCALE)


def _mix(color: str, other: str, amount: float) -> tuple[int, ...]:
    a = [int(color[i : i + 2], 16) for i in (1, 3, 5)]
    b = [int(other[i : i + 2], 16) for i in (1, 3, 5)]
    return tuple(round(p + (q - p) * amount) for p, q in zip(a, b, strict=True))


@dataclass
class PanelState:
    """Everything the panel shows."""

    title: str
    subtitle: str
    stats: list[tuple[str, str]]
    decision: str
    reason: str
    inputs: tuple[str, ...]
    outputs: tuple[tuple[str, str, str], ...]  # name, positive label, negative label
    readings: list[str]
    layers: list[np.ndarray]  # activations of one network, layer by layer
    weights: list[np.ndarray]  # (neurons, 1 + inputs) per layer
    influence: np.ndarray  # (inputs, outputs)
    history: list[tuple[float, float]] = field(default_factory=list)  # best, mean
    history_label: str = ""
    keys: str = ""


class Panel:
    """Draws a :class:`PanelState` into an image."""

    def __init__(self, width: int, height: int):
        self.width, self.height = width, height

    def draw(self, state: PanelState) -> Image.Image:
        """Render the whole panel."""
        image = Image.new("RGB", (self.width * SCALE, self.height * SCALE), BACKGROUND)
        self._pen = ImageDraw.Draw(image)
        self._text(20, 16, state.title, 21, INK)
        self._text(20, 44, state.subtitle, 13, SOFT)
        self._stats(state.stats, 70)
        self._card(16, 128, self.width - 16, 184, HIGHLIGHT)
        self._text(28, 135, state.decision, 17, "#17130a")
        self._text(28, 160, state.reason, 12.5, "#4a3a08")
        rows = len(state.inputs)
        pitch = min(26, 234 / rows)
        top = 222
        self._network(state, top, pitch)
        bottom = top + pitch * rows + 14
        self._influence(state, bottom)
        self._history(state)
        self._text(20, self.height - 24, state.keys, 10.5, SOFT)
        return image.resize((self.width, self.height), Image.Resampling.BOX)

    # ----- Drawing helpers, in panel pixels -----

    def _text(self, x, y, text, size, color, anchor="la") -> None:
        self._pen.text((x * SCALE, y * SCALE), text, font=_font(size), fill=color, anchor=anchor)

    def _card(self, x1, y1, x2, y2, color) -> None:
        self._pen.rounded_rectangle([v * SCALE for v in (x1, y1, x2, y2)], 8 * SCALE, fill=color)

    def _line(self, points, color, width=1.0) -> None:
        self._pen.line(
            [(x * SCALE, y * SCALE) for x, y in points], fill=color, width=max(1, round(width * SCALE)), joint="curve"
        )

    def _dot(self, x, y, radius, fill) -> None:
        box = [(x - radius) * SCALE, (y - radius) * SCALE, (x + radius) * SCALE, (y + radius) * SCALE]
        self._pen.ellipse(box, fill=fill, outline=INK, width=SCALE)

    # ----- Sections -----

    def _stats(self, stats, y) -> None:
        width = (self.width - 32 - 8 * (len(stats) - 1)) / len(stats)
        for i, (label, value) in enumerate(stats):
            x = 16 + i * (width + 8)
            self._card(x, y, x + width, y + 48, CARD)
            self._text(x + 10, y + 7, label, 11, SOFT)
            self._text(x + 10, y + 22, value, 17, INK)

    def _network(self, state: PanelState, top: float, pitch: float) -> None:
        self._text(20, top - 26, "Neural network", 13, SOFT)
        rows, columns = len(state.inputs), [150, 262, self.width - 112]
        middle = top + pitch * (rows - 1) / 2
        spots = []
        for x, layer in zip(columns, state.layers, strict=True):
            n = len(layer)
            gap = pitch if n == rows else min(pitch * rows / n, 100)
            spots.append([(x, middle + (i - (n - 1) / 2) * gap) for i in range(n)])
        for source, target, weights, values in zip(spots, spots[1:], state.weights, state.layers, strict=False):
            strongest = np.abs(weights[:, 1:]).max() or 1
            for j, end in enumerate(target):
                for i, start in enumerate(source):
                    flow = weights[j, i + 1] * values[i]
                    strength = min(1, abs(flow) / strongest)
                    if strength > 0.04:
                        color = _mix(LINE, POSITIVE if flow > 0 else NEGATIVE, 0.25 + 0.75 * strength)
                        self._line([start, end], color, 0.6 + 2.2 * strength)
        for layer, spot, size in zip(state.layers, spots, (6, 8, 12), strict=True):
            for value, (x, y) in zip(layer, spot, strict=True):
                shade = POSITIVE if value > 0 else NEGATIVE
                self._dot(x, y, size, _mix("#ffffff", shade, min(1, abs(float(value)))))
        for name, (_, y) in zip(state.inputs, spots[0], strict=True):
            self._text(columns[0] - 14, y, name, 11.5, INK, "rm")
        for (name, plus, minus), value, (x, y) in zip(state.outputs, state.layers[-1], spots[-1], strict=True):
            self._text(x + 19, y - 9, name, 13, INK, "lm")
            self._text(x + 19, y + 8, f"{plus if value > 0 else minus} {abs(value) * 100:.0f}%", 12, SOFT, "lm")

    def _influence(self, state: PanelState, top: float) -> None:
        """Diverging bars: how far each input pushes each output."""
        bottom = self.height - 176
        self._text(20, top, "Influence on the decision", 13, SOFT)
        columns = [(244, 326), (344, 426)]
        for (left, right), (name, plus, minus) in zip(columns, state.outputs, strict=True):
            self._text((left + right) / 2, top + 20, name, 11, INK, "ma")
            self._text(left, top + 34, minus, 10, NEGATIVE)
            self._text(right, top + 34, plus, 10, POSITIVE, "ra")
        first = top + 52
        pitch = min(25, (bottom - first) / len(state.inputs))
        for i, (name, reading) in enumerate(zip(state.inputs, state.readings, strict=True)):
            y = first + pitch * (i + 0.5)
            self._text(20, y, name, 11.5, INK, "lm")
            self._text(232, y, reading, 11.5, SOFT, "rm")
            for k, (left, right) in enumerate(columns):
                centre, push = (left + right) / 2, float(np.clip(state.influence[i, k], -1, 1))
                self._card(left, y - pitch * 0.3, right, y + pitch * 0.3, CARD)
                if abs(push) > 0.02:
                    ends = sorted((centre, centre + push * (right - left) / 2))
                    self._pen.rectangle(
                        [ends[0] * SCALE, (y - pitch * 0.3) * SCALE, ends[1] * SCALE, (y + pitch * 0.3) * SCALE],
                        fill=POSITIVE if push > 0 else NEGATIVE,
                    )
                self._line([(centre, y - pitch * 0.38), (centre, y + pitch * 0.38)], SOFT, 0.5)

    def _history(self, state: PanelState) -> None:
        if not state.history:
            return
        top, bottom, left, right = self.height - 146, self.height - 44, 48, self.width - 62
        self._text(20, top - 26, state.history_label, 13, SOFT)
        data = np.array(state.history[-200:])
        peak = max(float(data.max()), 1e-6)
        peak = float(np.ceil(peak * 2) / 2) if peak < 10 else 100.0
        for level in (0, 0.5, 1):
            y = bottom - (bottom - top) * level
            self._line([(left, y), (right, y)], LINE, 0.6)
            self._text(left - 6, y, f"{peak * level:g}", 10, SOFT, "rm")
        xs = np.linspace(left, right, max(len(data), 2))[: len(data)]
        labels = []
        for k, (name, color) in enumerate((("Best", HIGHLIGHT), ("Average", SOFT))):
            points = [(x, bottom - (bottom - top) * min(1, v / peak)) for x, v in zip(xs, data[:, k], strict=True)]
            if len(points) > 1:
                self._line(points, color, 1.8)
            labels.append([name, color, points[-1][1]])
        if labels[1][2] - labels[0][2] < 14:  # keep the two labels apart
            labels[1][2] = labels[0][2] + 14
        for name, color, y in labels:
            self._text(right + 6, y, name, 11, color, "lm")
