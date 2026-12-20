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
Fruit Slash. Choose a camera after granting permission; the preview and pose
tracking continue when switching devices. Use the game framing hint and the
explicit **Calibrate neutral pose** control to save a 2.5-second stand-still
baseline for the selected local player. The game library shows per-player
records, and the hand pointer dwells for one second on supported controls.

An internet connection is needed for the MediaPipe library and pose model.
Video is processed locally and is not recorded or uploaded. Player profiles,
calibration baselines, console preferences, and game options are saved in this
browser. Sound, theme, avatar visibility/color, handedness, difficulty, and
round duration are exposed to games through the console contract.

## Add a game

Add a game module and register its lazy `import()` in `games/catalog.js`. The
game receives normalized pose landmarks and a small session interface; it
doesn't initialize the camera or depend on MediaPipe. See
[`docs/game-api.md`](docs/game-api.md) for the interface and trust model.

Run the focused module tests with `node --test tests/*.test.mjs`.

## License

Copyright (c) 2026 cubap. All rights reserved. See [LICENSE](LICENSE).

Third-party components loaded from CDNs (e.g., Google MediaPipe, Apache License 2.0) remain under their own licenses; see the Third-Party Notices in [LICENSE](LICENSE).
