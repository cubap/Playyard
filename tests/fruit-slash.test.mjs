import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../games/fruit-slash/game.js";

test("Fruit Slash awards points when a wrist path crosses a fruit", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;
  try {
    let score = 0;
    const game = createGame({ session: { addScore: points => { score += points; } } });
    const motion = (timestamp, y) => ({
      timestamp,
      joints: { leftHand: { x: 0.5, y, confidence: 1 } }
    });

    let elapsedSeconds = 0.01;
    game.update({ motion: motion(1, 0.9), deltaSeconds: 0.01, elapsedSeconds, width: 960, height: 540 });
    for (let frame = 2; frame <= 16; frame++) {
      elapsedSeconds += 0.05;
      game.update({
        motion: motion(frame, 0.9),
        deltaSeconds: 0.05,
        elapsedSeconds,
        width: 960,
        height: 540
      });
    }
    elapsedSeconds += 0.05;
    game.update({
      motion: motion(17, 1.1),
      deltaSeconds: 0.05,
      elapsedSeconds,
      width: 960,
      height: 540
    });

    assert.equal(score, 10);
  } finally {
    Math.random = originalRandom;
  }
});
