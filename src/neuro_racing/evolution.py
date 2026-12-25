"""Genetic algorithm that improves a population of network genomes.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import numpy as np


class Evolution:
    """Elitism, tournament selection, uniform crossover and Gaussian mutation."""

    ELITE = 0.05  # share of the population copied unchanged
    FRESH = 0.05  # share replaced by new random genomes, to keep diversity
    TOURNAMENT = 5
    CROSSOVER = 0.35
    MUTATION_RATE = 0.16
    INITIAL_SCALE = 0.9

    def __init__(self, size: int, genes: int, rng: np.random.Generator, mutation: float = 0.3):
        self.size = size
        self.genes = genes
        self.rng = rng
        self.mutation = mutation
        self.generation = 1
        self.genomes = self._random(size)

    def _random(self, count: int) -> np.ndarray:
        return self.rng.normal(0, self.INITIAL_SCALE, (count, self.genes))

    def _select(self, ranking: np.ndarray, count: int) -> np.ndarray:
        """Tournament selection: the best of a few random candidates, ``count`` times."""
        entrants = self.rng.integers(0, self.size, (count, self.TOURNAMENT))
        return self.genomes[ranking[entrants.min(axis=1)]]

    def evolve(self, scores: np.ndarray) -> None:
        """Replace the population with the next generation, given one score per genome."""
        scores = np.asarray(scores)
        if scores.shape != (self.size,):
            raise ValueError(f"expected {self.size} scores, got shape {scores.shape}")
        rng = self.rng
        ranking = np.argsort(-scores, kind="stable")
        elites = max(2, round(self.size * self.ELITE))
        fresh = round(self.size * self.FRESH)
        count = self.size - elites - fresh

        first, second = self._select(ranking, count), self._select(ranking, count)
        crossed = rng.random((count, 1)) < self.CROSSOVER
        children = np.where(crossed & (rng.random(first.shape) < 0.5), second, first)
        mutated = rng.random(first.shape) < self.MUTATION_RATE
        children = children + mutated * rng.normal(0, self.mutation, first.shape)

        self.genomes = np.vstack([self.genomes[ranking[:elites]], children, self._random(fresh)])
        self.generation += 1
