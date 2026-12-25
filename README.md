# Neuroevolution Racing

[![tests](https://github.com/kamalsroor1/neuroevolution-racing/actions/workflows/tests.yml/badge.svg)](https://github.com/kamalsroor1/neuroevolution-racing/actions/workflows/tests.yml)
![python](https://img.shields.io/badge/python-3.11%2B-blue)

Cars that teach themselves to race. A small neural network drives each car, and a genetic algorithm improves the
networks over generations until one of them can lap the track cleanly. Then training moves on to the next track, ten in
all. You can watch it happen in 3D, including **why** the network makes each decision, and race the result yourself.

The network, the genetic algorithm, the car physics and the 3D scenes are written from scratch in Python, with NumPy
for the maths and Panda3D for rendering. No machine-learning framework and no downloaded assets.

![A trained network driving, with its sensors and decision panel](docs/champion.webp)

## Highlights

- **Learns quickly.** The bundled run passed all 10 tracks in 21 generations of 60 cars.
- **Explainable.** The side panel shows live activations, the action in plain words, and how much each sensor
  influenced it, measured by replacing one input at a time with its typical value.
- **Vectorised.** Every car of a generation is simulated together in NumPy arrays: sensors, network and physics.
- **Reproducible.** A seed fixes the whole training run, and the tests include learning from scratch.

![A generation in training](docs/training.webp)

## Quick start

```bash
git clone https://github.com/kamalsroor1/neuroevolution-racing.git
cd neuroevolution-racing
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e .

neuro-racing view                                   # watch training live
neuro-racing view --mode demo --track alpine        # watch a trained champion
neuro-racing view --mode race --track riverside     # race against it
neuro-racing train                                  # train without a window
neuro-racing evaluate                               # print the results table
```

| Key | Action | Key | Action |
|---|---|---|---|
| `1` `2` `3` | Train, demo, race | `+` `-` | Simulation speed |
| `N` `P` | Next or previous track | `Space` | Pause |
| `C` | Change the camera | `R` | Restart |
| Arrows | Drive in race mode | `Esc` | Quit |

## Results

Each champion must complete a clean lap from five different places on its track, with different angles and offsets.

| Track | Generations | Exam | Best lap |
|---|---:|---:|---:|
| Desert Loop | 4 | 5/5 | 14.7 s |
| Coastal Bay | 1 | 5/5 | 15.0 s |
| Canyon Bend | 2 | 5/5 | 13.4 s |
| Downtown Night | 1 | 5/5 | 13.5 s |
| Lakeside | 5 | 5/5 | 16.0 s |
| Riverside | 2 | 5/5 | 20.7 s |
| Harbor | 1 | 5/5 | 20.2 s |
| Alpine Pass | 1 | 5/5 | 21.4 s |
| Old Town | 3 | 5/5 | 19.5 s |
| Grand Prix | 1 | 5/5 | 23.3 s |

Later tracks need few generations because the population keeps what it learned on the earlier ones. Two other seeds also
passed every track, in 17 and 19 generations.

| | |
|---|---|
| ![Downtown Night](docs/downtown.png) | ![Canyon Bend](docs/canyon.png) |
| ![Alpine Pass](docs/alpine.png) | ![Harbor](docs/harbor.png) |

## How it works

1. **Sense.** Seven distance sensors and the current speed give 8 inputs.
2. **Decide.** A fully connected `8-6-2` network with tanh activations outputs steering and pedal. It has 68 weights.
3. **Score.** Fitness is the distance driven in the time limit, measured in laps, so fast and clean driving wins.
4. **Evolve.** The best 5% survive unchanged. The rest are bred with tournament selection, uniform crossover and
   Gaussian mutation, plus 5% new random networks for diversity.
5. **Examine.** Once at least six cars finish a lap, the best one sits the exam. Starts it fails are practised in the
   following generations.

```
src/neuro_racing/
├── network.py      a population of networks evaluated in one batch
├── evolution.py    the genetic algorithm
├── track.py        track shapes, distance field and ray casting
├── simulation.py   sensors, car physics and scoring
├── training.py     curriculum, exams, saving and loading
├── cli.py          view, train and evaluate commands
└── viewer/         3D scenes, shaders, cameras and the decision panel
```

## Limitations

- Each champion is a specialist for its own track. Most of them fail on several of the others.
- The car model is a simplified arcade one, without tyre or suspension physics.
- Cars in a generation do not collide with each other.

## Development

```bash
pip install -e ".[dev]"
pytest
ruff check .
python scripts/render_media.py   # rebuild the images on this page
```

## Author

**Kamal Sroor** · [github.com/kamalsroor1](https://github.com/kamalsroor1)

See also [Neuroevolution Parking](https://github.com/kamalsroor1/neuroevolution-parking), where the same approach learns
to park.
