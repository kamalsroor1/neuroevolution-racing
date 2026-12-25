"""Car physics and sensors for a whole population at once.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .network import Population
from .track import METERS, Track, wrap_angle

DT = 1 / 60
LAYERS = (8, 6, 2)
SENSOR_ANGLES = np.radians([-90, -50, -22, 0, 22, 50, 90])
SENSOR_RANGE = 320.0
INPUT_NAMES = (
    "Left", "Front-left (wide)", "Front-left", "Front",
    "Front-right", "Front-right (wide)", "Right", "Speed",
)  # fmt: skip

ENGINE, BRAKE, DRAG, GRIP, TURN = 230.0, 420.0, 0.6, 430.0, 3.0
TOP_SPEED = ENGINE / DRAG
STALL_TIME = 1.6  # seconds without progress before a car is retired


def kmh(speed: float) -> float:
    """World units per second to km/h."""
    return speed * METERS * 3.6


@dataclass(frozen=True)
class Start:
    """A starting pose relative to the track's centre line."""

    offset: float = 0.0
    index: int = 0
    tilt: float = 0.0


class Cars:
    """The state of ``n`` independent cars on one track, stored as arrays."""

    def __init__(self, track: Track, starts: list[Start]):
        self.track = track
        n = len(starts)
        index = np.array([s.index for s in starts], dtype=np.intp) % track.count
        offset = np.array([s.offset for s in starts], dtype=float)
        heading = track.heading[index]
        self.x = track.points[index, 0] - np.sin(heading) * offset
        self.y = track.points[index, 1] + np.cos(heading) * offset
        self.angle = heading + np.array([s.tilt for s in starts], dtype=float)
        self.vx, self.vy, self.speed, self.slip = (np.zeros(n) for _ in range(4))
        self.steer, self.pedal = np.zeros(n), np.zeros(n)
        self.index = index
        self.progress = np.zeros(n, dtype=np.intp)  # centre-line points, negative if reversing
        self.laps = np.zeros(n, dtype=np.intp)
        self.lap_start, self.last_lap = np.zeros(n), np.full(n, np.nan)
        self.best_lap = np.full(n, np.inf)
        self.time = np.zeros(n)
        self.alive = np.ones(n, dtype=bool)
        self.crashed = np.zeros(n, dtype=bool)
        self._mark, self._stalled = np.zeros(n, dtype=np.intp), np.zeros(n)

    def __len__(self) -> int:
        return len(self.x)

    def sense(self, who: np.ndarray | None = None) -> np.ndarray:
        """Network inputs in [0, 1]: seven distance sensors and the speed."""
        who = np.arange(len(self)) if who is None else who
        rays = self.track.cast(
            self.x[who, None], self.y[who, None], self.angle[who, None] + SENSOR_ANGLES, SENSOR_RANGE
        )
        speed = np.maximum(self.speed[who], 0) / TOP_SPEED
        return np.column_stack([rays / SENSOR_RANGE, speed])

    def step(
        self,
        who: np.ndarray,
        steer: np.ndarray,
        pedal: np.ndarray,
        dt: float = DT,
        reverse: bool = False,
    ) -> None:
        """Advance the selected cars by one time step."""
        self.time[who] += dt
        wheel = self.steer[who] + (steer - self.steer[who]) * min(1, 14 * dt)
        angle, vx, vy = self.angle[who], self.vx[who], self.vy[who]
        before = vx * np.cos(angle) + vy * np.sin(angle)
        direction = np.where(before < 0, -1, 1)
        angle = angle + wheel * TURN * np.minimum(1, np.abs(before) / 120) * direction * dt
        cos, sin = np.cos(angle), np.sin(angle)

        forward, side = vx * cos + vy * sin, -vx * sin + vy * cos
        brake = pedal * np.where(forward > 0, BRAKE, 140)
        forward = forward + (np.where(pedal > 0, pedal * ENGINE, brake) - forward * DRAG) * dt
        forward = np.maximum(-90 if reverse else 0, forward)
        # Tyres can only absorb so much sideways speed; the rest becomes a slide.
        side = np.sign(side) * np.maximum(np.abs(side) - GRIP * dt, 0)

        self.steer[who], self.pedal[who], self.angle[who] = wheel, pedal, angle
        self.speed[who], self.slip[who] = forward, side
        self.vx[who], self.vy[who] = forward * cos - side * sin, forward * sin + side * cos
        self.x[who] += self.vx[who] * dt
        self.y[who] += self.vy[who] * dt
        self._track_progress(who)

    def _track_progress(self, who: np.ndarray) -> None:
        count = self.track.count
        index = self.track.locate(self.x[who], self.y[who], self.index[who])
        moved = index - self.index[who]
        moved = (moved + count // 2) % count - count // 2  # shortest way round the loop
        self.index[who] = index
        self.progress[who] += moved
        done = who[self.progress[who] >= (self.laps[who] + 1) * count]
        self.laps[done] += 1
        self.last_lap[done] = self.time[done] - self.lap_start[done]
        self.best_lap[done] = np.minimum(self.best_lap[done], self.last_lap[done])
        self.lap_start[done] = self.time[done]

    def off_road(self, who: np.ndarray) -> np.ndarray:
        """Whether the centre or the nose of each car has left the road."""
        x, y, angle = self.x[who], self.y[who], self.angle[who]
        nose = self.track.edge(x + np.cos(angle) * 14, y + np.sin(angle) * 14)
        return (self.track.edge(x, y) < 7) | (nose < 3)

    def stalled(self, who: np.ndarray, dt: float = DT) -> np.ndarray:
        """Whether each car has stopped making progress. Call once per step."""
        moved = self.progress[who] > self._mark[who] + 3
        self._mark[who] = np.where(moved, self.progress[who], self._mark[who])
        self._stalled[who] = np.where(moved, 0, self._stalled[who] + dt)
        return self._stalled[who] > STALL_TIME

    def bounce(self, i: int) -> None:
        """Push car ``i`` back onto the road. Used for human drivers instead of a crash."""
        edge, x, y = self.track.edge, self.x[i], self.y[i]
        depth = 10 - float(edge(x, y))
        if depth <= 0:
            return
        normal = np.array([edge(x + 3, y) - edge(x - 3, y), edge(x, y + 3) - edge(x, y - 3)])
        normal /= np.linalg.norm(normal) or 1
        self.x[i] += normal[0] * depth
        self.y[i] += normal[1] * depth
        velocity = np.array([self.vx[i], self.vy[i]])
        into = float(velocity @ normal)
        if into < 0:
            self.vx[i], self.vy[i] = (velocity - normal * into * 1.35) * 0.97
            along = np.arctan2(self.vy[i], self.vx[i])
            if self.speed[i] > 20:
                self.angle[i] += wrap_angle(along - self.angle[i]) * 0.18


class Rollout:
    """Runs a population of drivers until each one crashes, stalls or runs out of time."""

    def __init__(self, track: Track, genomes: np.ndarray, starts: list[Start], laps: int = 0):
        self.track = track
        self.cars = Cars(track, starts)
        self.brains = Population(genomes, LAYERS)
        self.laps = laps  # stop each car after this many laps (0 = keep driving)
        self.time = 0.0
        self.limit = track.length / 112  # about two and a half laps for a good driver

    @property
    def done(self) -> bool:
        return not self.cars.alive.any() or self.time >= self.limit

    def step(self) -> None:
        """Advance every running car by one time step."""
        cars, who = self.cars, np.flatnonzero(self.cars.alive)
        self.time += DT
        steer, pedal = self.brains.take(who).think(cars.sense(who)).T
        cars.step(who, steer, pedal)
        crashed = cars.off_road(who)
        finished = (cars.laps[who] >= self.laps) if self.laps else np.zeros(len(who), dtype=bool)
        cars.crashed[who] = crashed & ~finished
        cars.alive[who] = ~(crashed | finished | cars.stalled(who))

    def run(self) -> Rollout:
        """Step until every car is done."""
        while not self.done:
            self.step()
        return self

    def scores(self) -> np.ndarray:
        """Laps driven in the time limit: fast and clean driving wins."""
        return np.maximum(self.cars.progress, 0) / self.track.count
