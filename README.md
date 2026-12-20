# Playyard

Browser-based webcam motion gaming prototype. The console owns camera access,
pose tracking, player profiles, and session statistics; games are loaded on
demand and receive normalized movement instead of camera or tracker details.

## Run it

From this directory, start a local static server:

```powershell
python -m http.server 8000
```

Open <http://localhost:8000> in a modern browser, allow camera access, and load
Fruit Slash. An internet connection is needed for the MediaPipe library and
pose model. Video is processed locally and is not recorded or uploaded. Player
profiles and statistics are saved in this browser.

## Add a game

Add a game module and register its lazy `import()` in `games/catalog.js`. The
game receives normalized pose landmarks and a small session interface; it
doesn't initialize the camera or depend on MediaPipe. See
[`docs/game-api.md`](docs/game-api.md) for the interface and trust model.

Run the focused module tests with `node --test tests/*.test.mjs`.
