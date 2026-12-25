"""Command line: train, evaluate or open the 3D viewer.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from __future__ import annotations

import argparse
from pathlib import Path

from .simulation import Rollout, Start
from .track import TRACKS, load_track
from .training import EXAM_CARS, Trainer, exam, load_champions, save_champions

MODEL = Path(__file__).parent / "data" / "champions.json"


def train(args: argparse.Namespace) -> None:
    """Train without a window and save the champions."""
    trainer = Trainer(args.seed, args.population)
    while trainer.track and trainer.evolution.generation <= args.generations:
        report = trainer.generation()
        exam_result = "" if report.exam_passed is None else f"  exam {report.exam_passed}/{EXAM_CARS}"
        print(
            f"gen {report.generation:4}  {TRACKS[report.track].name:15}  best {report.best:5.2f} laps"
            f"  mean {report.mean:5.2f}  finished {report.finishers:3}/{args.population}{exam_result}"
        )
    save_champions(args.output, trainer)
    print(f"passed {len(trainer.champions)} of {len(TRACKS)} tracks, saved to {args.output}")


def evaluate(args: argparse.Namespace) -> None:
    """Print how well each saved champion drives the track it was trained on."""
    print(f"{'track':15}  {'exam':>5}  {'best lap':>8}")
    for key, genome in load_champions(args.model).items():
        track = load_track(key)
        passed = int((exam(track, genome).run().cars.laps > 0).sum())
        lap = Rollout(track, genome, [Start()]).run().cars.best_lap[0]
        print(f"{track.name:15}  {passed}/{EXAM_CARS:<3}  {lap:6.1f} s")


def view(args: argparse.Namespace) -> None:
    """Open the 3D viewer."""
    from .viewer.app import Viewer  # imported late so training works without a display

    champions = load_champions(args.model) if args.model.exists() else {}
    Viewer(champions, args.mode, args.track, args.seed).start()


def main(argv: list[str] | None = None) -> None:
    """Entry point."""
    parser = argparse.ArgumentParser(prog="neuro-racing", description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)

    command = commands.add_parser("view", help="open the 3D viewer")
    command.add_argument("--mode", choices=("train", "demo", "race"), default="train")
    command.add_argument("--track", choices=tuple(TRACKS), help="track for demo and race modes")
    command.add_argument("--seed", type=int, help="repeat a training run")
    command.add_argument("--model", type=Path, default=MODEL)
    command.set_defaults(run=view)

    command = commands.add_parser("train", help="train from scratch without a window")
    command.add_argument("--seed", type=int, default=2)
    command.add_argument("--population", type=int, default=60)
    command.add_argument("--generations", type=int, default=300, help="stop after this many")
    command.add_argument("--output", type=Path, default=Path("champions.json"))
    command.set_defaults(run=train)

    command = commands.add_parser("evaluate", help="test the saved champions")
    command.add_argument("--model", type=Path, default=MODEL)
    command.set_defaults(run=evaluate)

    args = parser.parse_args(argv)
    args.run(args)
