"""Author: Kamal Sroor (https://github.com/kamalsroor1)"""

import numpy as np
import pytest

from neuro_racing.cli import MODEL
from neuro_racing.network import genome_size
from neuro_racing.simulation import LAYERS, SENSOR_RANGE, Cars, Rollout, Start
from neuro_racing.track import HEIGHT, TRACKS, WIDTH, load_track
from neuro_racing.training import EXAM_CARS, Trainer, exam, load_champions, save_champions


@pytest.mark.parametrize("key", TRACKS)
def test_track_is_drivable(key):
    track = load_track(key)
    assert track.clearance() > track.width + 16, "two parts of the road are too close"
    assert track.min_radius() > track.half - 2, "a corner is tighter than the road"
    assert np.all((track.points > track.half) & (track.points < np.array([WIDTH, HEIGHT]) - track.half))


def test_distance_to_the_edge_and_sensors_agree():
    track = load_track("harbor")
    x, y = track.points[:1].T
    # The distance field is sampled on a 4-unit grid, so its sharp ridge along the centre line is rounded off.
    assert track.edge(x, y)[0] == pytest.approx(track.half, abs=2)
    side = track.cast(x, y, track.heading[:1] + np.pi / 2, SENSOR_RANGE)[0]
    assert side == pytest.approx(track.half, abs=2)


def test_a_crash_ends_the_run_and_progress_is_signed():
    track = load_track("desert")
    cars, who = Cars(track, [Start(), Start(tilt=np.pi)]), np.array([0, 1])
    for _ in range(90):
        cars.step(who, np.zeros(2), np.ones(2))
    assert cars.progress[0] > 0 > cars.progress[1]
    straight = Rollout(track, np.zeros((1, genome_size(LAYERS))), [Start()])  # does nothing, so it stalls
    straight.run()
    assert straight.time < 3 and not straight.cars.crashed[0]


def test_bundled_champions_pass_every_exam():
    champions = load_champions(MODEL)
    assert list(champions) == list(TRACKS)
    for key, genome in champions.items():
        assert (exam(load_track(key), genome).run().cars.laps > 0).sum() == EXAM_CARS, key


def test_learns_the_first_two_tracks_from_scratch(tmp_path):
    trainer = Trainer(seed=3, tracks=["desert", "coast"])
    while trainer.track and trainer.evolution.generation < 60:
        trainer.generation()
    assert trainer.track is None
    save_champions(tmp_path / "model.json", trainer)
    loaded = load_champions(tmp_path / "model.json")
    np.testing.assert_allclose(loaded["coast"], trainer.champions["coast"], atol=1e-5)
