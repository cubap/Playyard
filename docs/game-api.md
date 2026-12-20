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
  load: () => import("./my-game/game.js")
}
```

The dynamic import is evaluated only after the player selects **Load game**.
Modules and their assets can live beside the game entry file.

## Implementing the game

Export `createGame({ player, session })` from the entry module. It returns:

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

Call `session.addScore(points)` to report score changes. The console supplies
the countdown, current player, and persistent per-game and overall totals. Keep
game state inside the returned object and release any resources in `dispose`.
Physics `deltaSeconds` is capped at 0.05 to keep movement stable after a slow
frame; `elapsedSeconds` and `timeRemaining` follow the real session clock.
Do not access the webcam directly: the motion feed is the game's input.

## Players and trust

Players choose or add a named local profile; the current prototype does not
identify people biometrically. Profile names and aggregate statistics remain
in the browser's local storage.

Registered games are trusted same-origin JavaScript modules. Dynamic import
defers downloading a game until selected, and the console disposes its session
when leaving it, but browser module code may stay cached for the page lifetime.
Do not register third-party game code as trusted. Loading untrusted or remotely
authored games later requires a sandboxed iframe and a narrower message-based
interface.
