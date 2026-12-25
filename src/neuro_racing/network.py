"""Feed-forward neural networks evaluated for a whole population at once.

Author: Kamal Sroor (https://github.com/kamalsroor1)

A genome is a flat vector of weights. For every layer and every neuron it stores
the bias followed by the incoming weights, so crossover and mutation can work on
plain arrays without knowing anything about the network's shape.
"""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np


def genome_size(layers: Sequence[int]) -> int:
    """Number of parameters (weights and biases) in a network with these layers."""
    return sum(out * (inp + 1) for inp, out in zip(layers, layers[1:], strict=False))


class Population:
    """A batch of small tanh networks that share one architecture."""

    def __init__(self, genomes: np.ndarray, layers: Sequence[int]):
        genomes = np.atleast_2d(np.asarray(genomes, dtype=np.float64))
        if genomes.shape[1] != genome_size(layers):
            raise ValueError(f"expected {genome_size(layers)} genes, got {genomes.shape[1]}")
        self.layers = tuple(layers)
        self.weights: list[np.ndarray] = []  # each: (networks, neurons, 1 + inputs)
        start = 0
        for inp, out in zip(layers, layers[1:], strict=False):
            stop = start + out * (inp + 1)
            self.weights.append(genomes[:, start:stop].reshape(-1, out, inp + 1))
            start = stop

    def activations(self, inputs: np.ndarray) -> list[np.ndarray]:
        """Activations of every layer for inputs in [0, 1], one row per network."""
        # Centre the readings on zero so "near" and "far" pull in opposite directions.
        values = [np.asarray(inputs, dtype=np.float64) * 2 - 1]
        for weights in self.weights:
            total = weights[:, :, 0] + np.einsum("noi,ni->no", weights[:, :, 1:], values[-1])
            values.append(np.tanh(total))
        return values

    def think(self, inputs: np.ndarray) -> np.ndarray:
        """Network outputs in [-1, 1], one row per network."""
        return self.activations(inputs)[-1]

    def take(self, index: np.ndarray | Sequence[int]) -> Population:
        """The selected networks as a new population."""
        chosen = object.__new__(Population)
        chosen.layers = self.layers
        chosen.weights = [weights[index] for weights in self.weights]
        return chosen


def explain(genome: np.ndarray, layers: Sequence[int], inputs: np.ndarray, baseline: np.ndarray) -> np.ndarray:
    """Measure how much each input drives the decision, by ablation.

    Each input is replaced by its usual value, one at a time. The change in the
    output is that input's influence. Returns an ``(inputs, outputs)`` array.
    """
    count = len(inputs)
    probes = np.tile(np.asarray(inputs, dtype=np.float64), (count + 1, 1))
    probes[np.arange(count), np.arange(count)] = baseline
    outputs = Population(np.tile(genome, (count + 1, 1)), layers).think(probes)
    return outputs[-1] - outputs[:-1]
