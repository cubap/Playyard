# Game module interface

The console owns the webcam, pose model, mirrored avatar, player profile, game
clock, and persistent score totals. A game module owns only its rules and
rendered game layer.

## Registering a game

Add an entry to `games/catalog.js`:

```js
{
  id: "my-game",
  name: "My Game",
  description: "A short player-facing instruction.",
  durationSeconds: 60,
  durationOptions: [45, 60],
  framing: {
    label: "head, shoulders, and hands",
    joints: ["head", "leftShoulder", "rightShoulder", "leftHand", "rightHand"],
    fullBody: false
  },
  load: () => import("./my-game/game.js")
}
```

`durationOptions` is optional. When present, it limits the durations shown in
setup and accepted for that game's saved options; otherwise the console offers
its standard duration choices.

`framing.joints` declares the joints the console checks before play. The hint is
shown in the game library and setup panel; `fullBody` enables a step-closer
check for games that need a full-body view. The dynamic import is evaluated
only after the player selects **Load game**. Modules and their assets can live
beside the game entry file.

## Implementing the game

Export `createGame({ player, session, settings, options })` from the entry
module. `settings` and `options` are additive; existing modules using only
`player` and `session` remain compatible. The module returns:

```js
{
  update({ motion, deltaSeconds, elapsedSeconds, timeRemaining, width, height }) {},
  render(context, { width, height, elapsedSeconds, timeRemaining }) {},
  dispose() {} // optional: release resources owned by the game
}
```

`motion` is either `null` or a frame with a millisecond `timestamp` and named
`joints`. Joint `x` and `y` values are normalized to 0–1, with `x` already
mirrored for the player-facing camera; `confidence` ranges from 0–1. Current
names are `leftShoulder`, `rightShoulder`, `leftElbow`, `rightElbow`,
`leftHand`, `rightHand`, `leftHip`, `rightHip`, `leftKnee`, `rightKnee`,
`leftFoot`, `rightFoot`, and `head`. A missing joint is `null`; a frame with no
detected pose has an empty `joints` object.

`player.calibration` is either `null` or a locally stored neutral-pose baseline
with a `capturedAt` timestamp and normalized `joints`. Re-calibration is an
explicit console action that measures a stable full-body pose for 2.5 seconds.
`player.handedness` is `right` or `left`; for left-handed players the console
swaps the two hand joints in game input. The camera mirror/avatar display is
unchanged.

Call `session.addScore(points)` to report score changes. A game with an early
win/loss condition can call `session.endGame()` from `update()`; the console
records the result using the elapsed session time. The console supplies the
countdown, current player, and persistent per-game and overall totals. Keep
game state inside the returned object and release any resources in `dispose`.
Physics `deltaSeconds` is capped at 0.05 to keep movement stable after a slow
frame; `elapsedSeconds` and `timeRemaining` follow the real session clock.
Do not access the webcam directly: the motion feed is the game's input.

`settings` contains the local console preferences: `soundEnabled`,
`backgroundTheme` (`forest`, `midnight`, or `sunset`), `avatarEnabled`, and
`avatarColor`. `options` contains the selected game's `difficulty`,
`durationSeconds`, and `backgroundTheme`. These settings are passed when the
game starts. Audio is enabled by default, but games should check
`settings.soundEnabled` before playing sound. Let's Go Dancey generates its
original track with Web Audio and does not load external music. Difficulty and
theme behavior remains the responsibility of each game.

## Players and trust

Players choose or add a named local profile; the current prototype does not
identify people biometrically. Profile names, neutral-pose baselines, handedness,
aggregate statistics, and console preferences remain in the browser's local
storage. The camera feed and pose frames are not recorded or uploaded.

Registered games are trusted same-origin JavaScript modules. Dynamic import
defers downloading a game until selected, and the console disposes its session
when leaving it, but browser module code may stay cached for the page lifetime.
Do not register third-party game code as trusted. Loading untrusted or remotely
authored games later requires a sandboxed iframe and a narrower message-based
interface.
