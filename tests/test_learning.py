"""Author: Kamal Sroor (https://github.com/kamalsroor1)"""

import numpy as np

from neuro_racing.evolution import Evolution
from neuro_racing.network import Population, explain, genome_size
from neuro_racing.simulation import LAYERS


def test_network_matches_a_hand_written_forward_pass():
    rng = np.random.default_rng(0)
    genome, inputs = rng.normal(size=genome_size((3, 4, 2))), rng.random(3)
    hidden = [
        np.tanh(genome[j * 4] + sum(genome[j * 4 + 1 + i] * (inputs[i] * 2 - 1) for i in range(3))) for j in range(4)
    ]
    expected = [np.tanh(genome[16 + k * 5] + np.dot(genome[17 + k * 5 : 21 + k * 5], hidden)) for k in range(2)]
    np.testing.assert_allclose(Population(genome, (3, 4, 2)).think(inputs[None])[0], expected)


def test_explanation_is_the_exact_change_in_the_decision():
    rng = np.random.default_rng(1)
    genome, usual = rng.normal(size=genome_size(LAYERS)), np.full(LAYERS[0], 0.5)
    inputs = usual.copy()
    inputs[3] = 0.1  # only one reading is unusual
    influence = explain(genome, LAYERS, inputs, usual)
    brain = Population(genome, LAYERS)
    np.testing.assert_allclose(influence[3], (brain.think(inputs[None]) - brain.think(usual[None]))[0])
    np.testing.assert_allclose(np.delete(influence, 3, axis=0), 0, atol=1e-12)


def test_evolution_keeps_the_best_and_improves():
    target = np.linspace(-1, 1, 10)
    evolution = Evolution(50, 10, np.random.default_rng(2))
    best = []
    for _ in range(60):
        scores = -np.square(evolution.genomes - target).sum(axis=1)
        best.append(scores.max())
        champion = evolution.genomes[scores.argmax()].copy()
        evolution.evolve(scores)
        np.testing.assert_array_equal(evolution.genomes[0], champion)
    assert np.all(np.diff(best) >= 0)
    assert best[-1] > -0.5 > best[0]
