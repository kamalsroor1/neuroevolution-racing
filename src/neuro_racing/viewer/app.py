"""The interactive viewer: watch the population learn, watch a champion, or race it.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import time

import numpy as np
from panda3d.core import NodePath

from ..network import Population, explain
from ..simulation import (
    DT,
    INPUT_NAMES,
    LAYERS,
    SENSOR_ANGLES,
    SENSOR_RANGE,
    Cars,
    Rollout,
    Start,
    kmh,
)
from ..track import METERS, TRACKS, Track, load_track
from ..training import EXAM_CARS, Trainer, exam
from . import scenery
from .meshes import Mesh, box, car_mesh, cone
from .panel import HIGHLIGHT, NEGATIVE, POSITIVE, Panel, PanelState
from .stage import Stage

SPEEDS = (0.25, 0.5, 1, 2, 4, 8)
CAMERAS = ("angle", "top", "chase")
OUTPUTS = (("Steering", "right", "left"), ("Pedal", "throttle", "brake"))
CAR_SCALE = 1.16
RACE_LAPS = 3
HELP = "1 Train  2 Demo  3 Race  N/P Track  C Camera  +/- Speed  Space Pause  R Restart"


class Viewer(Stage):
    """Window and game loop."""

    def __init__(
        self,
        champions: dict[str, np.ndarray],
        mode: str = "train",
        track: str | None = None,
        seed: int | None = None,
        **window,
    ):
        super().__init__("Neuroevolution Racing", **window)
        self.champions = champions
        self.trainer = Trainer(seed if seed is not None else int(time.time()))
        self.speed, self.paused, self.camera_mode = 1.0, False, "angle"
        self.browse = track or next(iter(TRACKS))
        self.rollout: Rollout | None = None
        self.solo: Cars | None = None
        self.player: Cars | None = None
        self.message = ""
        self._built, self._clock, self._panel_age = "", 0.0, 1.0
        self._last_camera = ""
        self._baseline = np.full(len(INPUT_NAMES), 0.5)
        self._side = Panel(self.PANEL, self.size[1])
        self._keys: dict[str, bool] = {}
        self._make_cars()
        for key, action, args in (
            ("1", self.set_mode, ["train"]), ("2", self.set_mode, ["demo"]), ("3", self.set_mode, ["race"]),
            ("n", self.change_track, [1]), ("p", self.change_track, [-1]), ("c", self.next_camera, []),
            ("+", self.change_speed, [1]), ("=", self.change_speed, [1]), ("-", self.change_speed, [-1]),
            ("space", self.toggle_pause, []), ("r", self.begin, []), ("escape", self.userExit, []),
        ):  # fmt: skip
            self.accept(key, action, args)
        for key in ("arrow_up", "arrow_down", "arrow_left", "arrow_right"):
            self.accept(key, self._keys.__setitem__, [key, True])
            self.accept(f"{key}-up", self._keys.__setitem__, [key, False])
        self.set_mode(mode)

    # ----- Scene objects -----

    def _make_cars(self) -> None:
        self.ghosts: list[NodePath] = []
        ghost = car_mesh("#ffffff", detailed=False)
        first = self.attach(ghost, self.render)
        for _ in range(self.trainer.size):
            node = first.copyTo(self.render)
            self.make_ghost(node, 0.26)
            self.ghosts.append(node)
        first.removeNode()
        self.team = [self.attach(car_mesh(HIGHLIGHT), self.render, gloss=1.0) for _ in range(EXAM_CARS)]
        self.human = self.attach(car_mesh("#e02f2f"), self.render, gloss=1.0)
        for node in (*self.ghosts, *self.team, self.human):
            node.setScale(CAR_SCALE)
        for node in (*self.team, self.human):
            node.setBin("fixed", 20)  # drawn after the ghosts, so they never cover it
        self.rays, self.tips = [], []
        for _ in SENSOR_ANGLES:
            ray = self.attach(Mesh().add(box(1, 0.16, 0.04, 0.5), "#ffffff"), self.render, unlit=True)
            self.make_ghost(ray, 0.85)
            self.rays.append(ray)
            self.tips.append(self.attach(Mesh().add(cone(0.4, 0.4, 0.1), "#ffffff"), self.render, unlit=True))

    @staticmethod
    def _place(node: NodePath, cars: Cars, i: int) -> None:
        x, y = scenery.to_world(cars.x[i], cars.y[i])
        node.setPos(float(x), float(y), 0.02)
        node.setH(-float(np.degrees(cars.angle[i])))
        node.show()

    # ----- Modes and controls -----

    @property
    def track(self) -> Track:
        """The track on screen."""
        if self.mode == "train":
            return self.rollout.track
        return load_track(self.browse)

    def genome(self) -> np.ndarray:
        """The best brain for the track: trained in this session, or a saved one."""
        return self.trainer.champions.get(self.browse, self.champions.get(self.browse, self.trainer.champion))

    def set_mode(self, mode: str) -> None:
        self.mode = mode
        self.begin()

    def change_track(self, step: int) -> None:
        if self.mode != "train":
            keys = list(TRACKS)
            self.browse = keys[(keys.index(self.browse) + step) % len(keys)]
            self.begin()

    def change_speed(self, step: int) -> None:
        self.speed = SPEEDS[int(np.clip(SPEEDS.index(self.speed) + step, 0, len(SPEEDS) - 1))]

    def next_camera(self) -> None:
        self.camera_mode = CAMERAS[(CAMERAS.index(self.camera_mode) + 1) % len(CAMERAS)]

    def toggle_pause(self) -> None:
        self.paused = not self.paused

    def begin(self) -> None:
        """Begin the current mode again."""
        self.message = ""
        if self.mode == "train":
            if self.trainer.track is None:  # graduated: start over with new brains
                self.trainer = Trainer(self.trainer.seed + 1)
            if self.rollout is None or self.rollout.done:
                self.rollout, self.examining = self.trainer.new_round(), False
        else:
            racing = self.mode == "race"
            track = load_track(self.browse)
            self.solo = Cars(track, [Start(-15 if racing else 0)])
            self.brain = Population(self.genome(), LAYERS)
            self.player = Cars(track, [Start(15)]) if racing else None
            self._rest = 0.0
        self._show_track()

    def _show_track(self) -> None:
        if self.track.key != self._built:
            scenery.build(self, self.track)
            self._built = self.track.key

    # ----- Simulation -----

    def _step_training(self) -> None:
        self.rollout.step()
        if not self.rollout.done:
            return
        if self.examining:
            self.trainer.finish_exam(self.rollout)
            passed = self.trainer.history[-1].exam_passed
            name = self.rollout.track.name
            self.message = (
                f"Passed the {name} exam" if passed == EXAM_CARS else f"Exam: {passed} of {EXAM_CARS}, back to training"
            )
            if self.trainer.track is None:
                self.browse = self.rollout.track.key
                self.set_mode("demo")
                return
        else:
            report = self.trainer.finish_round(self.rollout)
            if self.trainer.ready_for_exam(report):
                self.rollout, self.examining = exam(self.rollout.track, self.trainer.champion), True
                self.message = "Exam: one brain, five new starts"
                return
        self.rollout, self.examining = self.trainer.new_round(), False
        self._show_track()

    def _step_solo(self) -> None:
        everyone = np.array([0])
        if self.player is not None:
            if not any(self._keys.values()) and self.player.time[0] == 0:
                return  # the race starts when the player does
            held = {k: float(self._keys.get(k, False)) for k in ("arrow_up", "arrow_down", "arrow_left", "arrow_right")}
            if self.player.laps[0] < RACE_LAPS:
                steer = np.array([held["arrow_right"] - held["arrow_left"]])
                pedal = np.array([held["arrow_up"] - held["arrow_down"]])
                self.player.step(everyone, steer, pedal, reverse=True)
                self.player.bounce(0)
                if self.player.laps[0] >= RACE_LAPS:
                    self.message = "You win!" if self.solo.laps[0] < RACE_LAPS else "The AI wins"
        if self.player is None or self.solo.laps[0] < RACE_LAPS:
            if self.solo.alive[0]:
                self.solo.step(everyone, *self.brain.think(self.solo.sense()).T)
                self.solo.alive[0] = not (self.solo.off_road(everyone)[0] or self.solo.stalled(everyone)[0])
            else:
                self._rest += DT
                if self._rest > 1.2:  # crashed: go back to the last point on the road
                    laps, index = self.solo.laps.copy(), int(self.solo.index[0])
                    progress, clock = self.solo.progress.copy(), self.solo.time.copy()
                    self.solo = Cars(self.track, [Start(0, index)])
                    self.solo.laps, self.solo.progress, self.solo.time = laps, progress, clock
                    self._rest = 0.0

    def advance(self, dt: float) -> None:
        """Move the simulation forward by ``dt`` seconds of screen time."""
        if self.paused:
            return
        self._clock += dt * (1 if self.mode == "race" else self.speed)
        deadline = time.perf_counter() + 0.04
        while self._clock >= DT:
            self._clock -= DT
            if self.mode == "train":
                self._step_training()
            else:
                self._step_solo()
            if time.perf_counter() > deadline:  # slow computer: run slower instead of freezing
                self._clock = 0.0

    # ----- Drawing -----

    def _leader(self) -> tuple[Cars, int, np.ndarray]:
        """The car whose thoughts are on the panel, and its genome."""
        if self.mode != "train":
            return self.solo, 0, self.genome()
        cars = self.rollout.cars
        running = np.where(cars.alive, cars.progress, -(10**6))
        i = int(running.argmax()) if cars.alive.any() else int(cars.progress.argmax())
        return cars, i, self.trainer.champion if self.examining else self.trainer.evolution.genomes[i]

    def draw(self, dt: float, ease: float | None = None) -> None:
        """Update every node, the camera and the side panel."""
        cars, lead, genome = self._leader()
        for node in (*self.ghosts, *self.team, self.human):
            node.hide()
        if self.mode == "train" and self.examining:
            for i, node in enumerate(self.team):
                self._place(node, cars, i)
        else:
            if self.mode == "train":
                for i, node in enumerate(self.ghosts):
                    if i != lead:
                        self._place(node, cars, i)
                        node.setAlphaScale(0.26 if cars.alive[i] else 0.1)
            self._place(self.team[0], cars, lead)
        if self.player is not None and self.mode == "race":
            self._place(self.human, self.player, 0)

        inputs = cars.sense(np.array([lead]))[0]
        influence = explain(genome, LAYERS, inputs, self._baseline)
        self._baseline += (inputs - self._baseline) * 0.01
        self._draw_rays(cars, lead, inputs, influence)
        self._move_camera(cars, lead, dt, ease)
        self._panel_age += dt
        if self._panel_age > 0.1:
            self._panel_age = 0.0
            self.show_panel(self._side.draw(self._panel_state(cars, lead, genome, inputs, influence)))

    def _draw_rays(self, cars: Cars, i: int, inputs: np.ndarray, influence: np.ndarray) -> None:
        x, y = scenery.to_world(cars.x[i], cars.y[i])
        for k, (ray, tip) in enumerate(zip(self.rays, self.tips, strict=True)):
            angle = cars.angle[i] + SENSOR_ANGLES[k]
            reach = float(inputs[k]) * SENSOR_RANGE * METERS
            ray.setPos(float(x), float(y), 0.5)
            ray.setH(-float(np.degrees(angle)))
            push = influence[k, 0]
            wide = (1 + min(2, abs(push) * 4)) * (0.45 if self.camera_mode == "chase" else 2)
            ray.setScale(max(reach, 0.01), wide, 1)
            color = (1, 1, 1) if abs(push) < 0.08 else self._rgb(POSITIVE if push > 0 else NEGATIVE)
            ray.setColorScale(*color, 0.85)
            tip.setPos(float(x + np.cos(angle) * reach), float(y - np.sin(angle) * reach), 0.45)

    @staticmethod
    def _rgb(color: str) -> tuple[float, ...]:
        return tuple(int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))

    def _move_camera(self, cars: Cars, i: int, dt: float, ease: float | None) -> None:
        if self.camera_mode == "chase":
            who, k = (self.player, 0) if self.player is not None and self.mode == "race" else (cars, i)
            x, y = scenery.to_world(who.x[k], who.y[k])
            self.focus = np.array([float(x), float(y), 1.2])
            self.orbit[:] = float(np.degrees(who.angle[k])) + 90, 16, 13
        elif self._last_camera != self.camera_mode:
            self.orbit[:] = (0, 50, 226) if self.camera_mode == "angle" else (0, 89, 222)
            self.focus = np.array([0.0, -5.0, 0.0])
        self._last_camera = self.camera_mode
        self.aim(1 - np.exp(-dt * 5) if ease is None else ease)

    # ----- Panel -----

    def _panel_state(self, cars, i, genome, inputs, influence) -> PanelState:
        brain = Population(genome, LAYERS)
        layers = [layer[0] for layer in brain.activations(inputs[None])]
        steer, pedal = layers[-1]
        track = self.track
        if self.mode == "train":
            alive = int(cars.alive.sum())
            subtitle = self.message or "Live training: the whole generation drives together"
            stats = [
                ("Generation", str(self.trainer.evolution.generation)),
                ("Track", f"{list(TRACKS).index(track.key) + 1} of {len(TRACKS)}"),
                ("On the road", f"{alive} of {len(cars)}"),
            ]
        else:
            best = cars.best_lap[0]
            subtitle = self.message or (
                "Champion driving alone" if self.mode == "demo" else f"Race: {RACE_LAPS} laps, use the arrow keys"
            )
            stats = [
                ("Lap", str(cars.laps[0] + 1)),
                ("Best lap", f"{best:.1f} s" if np.isfinite(best) else "-"),
                ("Speed", f"{kmh(cars.speed[i]):.0f} km/h"),
            ]
        readings = [f"{v * SENSOR_RANGE * METERS:.0f} m" for v in inputs[:-1]] + [f"{kmh(cars.speed[i]):.0f} km/h"]
        return PanelState(
            title=track.name, subtitle=subtitle, stats=stats,
            decision=self._decision(steer, pedal), reason=self._reason(steer, pedal, influence, readings),
            inputs=INPUT_NAMES, outputs=OUTPUTS, readings=readings,
            layers=layers, weights=[w[0] for w in brain.weights], influence=influence,
            history=[(r.best, r.mean) for r in self.trainer.history],
            history_label="Training: laps completed per generation", keys=HELP,
        )  # fmt: skip

    @staticmethod
    def _decision(steer: float, pedal: float) -> str:
        side = "right" if steer > 0 else "left"
        amount = "Straight ahead" if abs(steer) < 0.12 else f"Turning {side}" if abs(steer) < 0.6 else f"Hard {side}"
        action = (
            "coasting"
            if abs(pedal) < 0.1
            else "braking"
            if pedal < 0
            else "full throttle"
            if pedal > 0.8
            else "light throttle"
        )
        return f"{amount}, {action}"

    @staticmethod
    def _reason(steer, pedal, influence, readings) -> str:
        output = 0 if abs(steer) >= 0.12 else 1
        push = influence[:, output] * np.sign((steer, pedal)[output])
        k = int(push.argmax())
        if push[k] < 0.06:
            return "No single input stands out, all readings are near normal"
        return f"Mostly because of {INPUT_NAMES[k]}: {readings[k]}"

    # ----- Loop -----

    def start(self) -> None:
        """Open the window and run until it is closed."""

        def tick(task):
            dt = self.frame_time()
            self.advance(dt)
            self.draw(dt)
            return task.cont

        self.taskMgr.add(tick, "viewer")
        self.run()
