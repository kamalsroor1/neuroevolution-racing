"""Curriculum training: learn a track, pass an exam, move on to the next one.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .evolution import Evolution
from .network import genome_size
from .simulation import LAYERS, Rollout, Start
from .track import TRACKS, Track, load_track

EXAM_CARS = 5
MIN_FINISHERS = 6  # cars that must complete a lap before the champion sits the exam


def exam_starts(track: Track) -> list[Start]:
    """Five poses spread around the track, so memorising one start is not enough."""
    return [
        Start((k % 3 - 1) * track.half * 0.35, round(k * track.count / EXAM_CARS), (k % 2 - 0.5) * 0.24)
        for k in range(EXAM_CARS)
    ]


def exam(track: Track, genome: np.ndarray) -> Rollout:
    """An exam in which one brain must finish a clean lap from every start."""
    return Rollout(track, np.tile(genome, (EXAM_CARS, 1)), exam_starts(track), laps=1)


@dataclass
class Report:
    """What happened in one generation."""

    generation: int
    track: str
    best: float
    mean: float
    finishers: int
    exam_passed: int | None = None  # cars that passed, or None if no exam was held

    @property
    def passed(self) -> bool:
        return self.exam_passed == EXAM_CARS


@dataclass
class Trainer:
    """Evolves one population through the tracks in order of difficulty."""

    seed: int = 1
    size: int = 60
    tracks: list[str] = field(default_factory=lambda: list(TRACKS))

    def __post_init__(self) -> None:
        self.evolution = Evolution(self.size, genome_size(LAYERS), np.random.default_rng(self.seed))
        self.champions: dict[str, np.ndarray] = {}
        self.history: list[Report] = []
        self.champion = self.evolution.genomes[0]
        self._mistakes: list[Start] = []

    @property
    def track(self) -> Track | None:
        """The track being learned, or None once every exam is passed."""
        return next((load_track(k) for k in self.tracks if k not in self.champions), None)

    def new_round(self) -> Rollout:
        """A rollout for the current generation, starting where the last exam failed."""
        start = self._mistakes.pop(0) if self._mistakes else Start()
        return Rollout(self.track, self.evolution.genomes, [start] * self.size)

    def finish_round(self, rollout: Rollout) -> Report:
        """Score a finished rollout and breed the next generation."""
        scores = rollout.scores()
        self.champion = self.evolution.genomes[scores.argmax()].copy()
        report = Report(
            self.evolution.generation, rollout.track.key, float(scores.max()),
            float(scores.mean()), int((rollout.cars.laps > 0).sum()),
        )  # fmt: skip
        self.history.append(report)
        self.evolution.evolve(scores)
        return report

    def ready_for_exam(self, report: Report) -> bool:
        return report.best >= 1 and report.finishers >= MIN_FINISHERS

    def finish_exam(self, rollout: Rollout) -> bool:
        """Record the exam. Failed starts are practised in the next generations."""
        passed = rollout.cars.laps >= 1
        self.history[-1].exam_passed = int(passed.sum())
        starts = exam_starts(rollout.track)
        self._mistakes = [s for s, ok in zip(starts, passed, strict=True) if not ok]
        if passed.all():
            self.champions[rollout.track.key] = self.champion
        return bool(passed.all())

    def generation(self) -> Report:
        """Run one full generation, including the exam when the champion is ready."""
        track = self.track
        report = self.finish_round(self.new_round().run())
        if self.ready_for_exam(report):
            self.finish_exam(exam(track, self.champion).run())
        return report


def save_champions(path: Path, trainer: Trainer) -> None:
    """Write every champion and the training history to a JSON file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "layers": LAYERS,
        "seed": trainer.seed,
        "champions": {k: [round(float(g), 5) for g in v] for k, v in trainer.champions.items()},
        "history": [
            [r.generation, r.track, round(r.best, 3), round(r.mean, 3), r.finishers, r.exam_passed]
            for r in trainer.history
        ],
    }
    path.write_text(json.dumps(data) + "\n")


def load_champions(path: Path) -> dict[str, np.ndarray]:
    """Read the champions written by :func:`save_champions`."""
    data = json.loads(path.read_text())
    if tuple(data["layers"]) != LAYERS:
        raise ValueError(f"{path} was trained for layers {data['layers']}, expected {LAYERS}")
    return {key: np.array(genome) for key, genome in data["champions"].items()}
