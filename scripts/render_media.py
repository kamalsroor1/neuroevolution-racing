"""Render the pictures and animations used in the README, without a window.

Author: Kamal Sroor (https://github.com/kamalsroor1)
"""

from pathlib import Path

from PIL import Image

from neuro_racing.cli import MODEL
from neuro_racing.training import load_champions
from neuro_racing.viewer.app import Viewer

DOCS = Path(__file__).parent.parent / "docs"
FPS = 12


def record(viewer: Viewer, seconds: float, path: Path) -> None:
    """Save what the viewer shows as an animated WebP."""
    frames = []
    for _ in range(round(seconds * FPS)):
        for _ in range(4):  # small steps, so the simulation never hits its time budget
            viewer.advance(1 / FPS / 4)
        viewer.draw(1 / FPS)
        frames.append(viewer.capture().resize((880, 495), Image.Resampling.LANCZOS))
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=1000 // FPS, loop=0, quality=72, method=6)


def main() -> None:
    DOCS.mkdir(exist_ok=True)
    viewer = Viewer(load_champions(MODEL), "train", seed=2, size=(1600, 900), offscreen=True)
    while viewer.trainer.evolution.generation < 4:
        viewer.advance(1 / 60)
    for _ in range(150):
        viewer.advance(1 / 60)
    viewer.draw(1, ease=1)
    record(viewer, 7, DOCS / "training.webp")

    for key in ("downtown", "canyon", "alpine", "harbor"):
        viewer.browse = key
        viewer.camera_mode = "angle"
        viewer.set_mode("demo")
        for _ in range(420):
            viewer.advance(1 / 60)
        viewer.draw(1, ease=1)
        viewer.capture().save(DOCS / f"{key}.png")
    viewer.browse, viewer.camera_mode = "coast", "chase"
    viewer.set_mode("demo")
    for _ in range(120):
        viewer.advance(1 / 60)
    viewer.draw(1, ease=1)
    record(viewer, 7, DOCS / "champion.webp")


if __name__ == "__main__":
    main()
