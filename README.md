# Pac-Man: Neon Maze

A browser-based Pac-Man game built with vanilla HTML, CSS, and JavaScript. It includes custom PNG assets (generated with a Python stdlib script), classic pellet/ghost gameplay, score tracking, and responsive controls.

## Features

- Classic maze gameplay: pellets, power orbs, frightened ghosts, bonus fruit, lives, and level progression
- Ghost behaviors: scatter/chase-style targeting, frightened mode, eaten-eyes return to house
- Polished UI: HUD, overlay states (start/pause/win/game over), local best-score persistence (`localStorage`)
- Responsive controls: Arrow keys/WASD, pause/restart, button, and canvas tap/click steering
- Custom assets: tile/sprite PNGs generated via `generate_assets.py` (no external image deps)

## Tech Stack

- Static web app: `index.html`, `style.css`, `game.js`
- Asset generator: `generate_assets.py` (Python 3 stdlib only)
- No package manager/build step required

## Project Structure

```text
.
├── assets/                 # Generated sprite/tile PNGs used by the game
├── game.js                 # Game logic, rendering, input, state machine
├── generate_assets.py      # Regenerates PNG assets (stdlib only)
├── index.html              # App shell and HUD/overlay markup
├── style.css               # Visual styling/layout
└── README.md
```

## Requirements

- A modern web browser (Chrome/Firefox/Safari/Edge)
- Python 3 (optional, only for local static serving and asset regeneration)

## Run Locally

### Option 1: Open directly
Open `index.html` in your browser.

### Option 2: Serve locally (recommended)

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Controls

- `Arrow Keys` / `WASD`: Move Pac-Man
- `P`: Pause / resume
- `R`: Restart
- `Space` / `Enter` / Play button: Start or resume
- Mouse/touch on canvas: Steer toward tapped side

## Gameplay Notes

- Clear all pellets to win the level.
- Power orbs make ghosts frightened for a limited time; eat them for chaining bonus points.
- Eating ghosts sends them back to the ghost house as eyes.
- A bonus fruit appears after eating part of the maze.
- Best score is saved in browser `localStorage`.

## Regenerate Assets

```bash
python3 generate_assets.py
```

This rewrites PNGs in `assets/`.

## Development / Checks

This project has no build step. Useful checks:

```bash
python3 -m py_compile generate_assets.py
node --check game.js
```

## Deployment (GitHub Pages)

This repo includes a GitHub Actions workflow that deploys the static site to GitHub Pages on pushes to `main`.

- Workflow: `.github/workflows/deploy-pages.yml`
- Pages URL: _set after first successful deploy_ (see repository Pages settings / Actions output)

## License

No license file is currently included. Add one if you plan to distribute or accept contributions.
