import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../games/whack-a-mole/game.js";

function motion(timestamp, x, y) {
  return {
    timestamp,
    joints: {
      leftElbow: { x, y: y - 0.12, confidence: 1 },
      leftHand: { x, y, confidence: 1 }
    }
  };
}

function runFrame(game, timestamp, elapsedSeconds, x, y) {
  game.update({
    motion: motion(timestamp, x, y),
    deltaSeconds: 0.05,
    elapsedSeconds,
    width: 960,
    height: 540
  });
}

test("Whack-a-Mole requires a downward swing through the mole", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;
  try {
    let score = 0;
    const game = createGame({ session: { addScore: points => { score += points; } } });
    runFrame(game, 100, 0.01, 0.2, 0.58);
    runFrame(game, 200, 0.11, 0.2, 0.58);
    assert.equal(score, 0);

    runFrame(game, 300, 0.21, 0.2, 0.5);
    runFrame(game, 400, 0.31, 0.2, 0.58);
    assert.equal(score, 10);

    runFrame(game, 500, 0.41, 0.2, 0.66);
    assert.equal(score, 10);
  } finally {
    Math.random = originalRandom;
  }
});

test("Whack-a-Mole builds a combo and resets it after a mole escapes", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;
  try {
    let score = 0;
    const game = createGame({ session: { addScore: points => { score += points; } } });

    runFrame(game, 100, 0.01, 0.2, 0.5);
    runFrame(game, 200, 0.11, 0.2, 0.58);
    assert.equal(score, 10);

    runFrame(game, 300, 0.55, 0.2, 0.58);
    runFrame(game, 400, 0.8, 0.8, 0.22);
    runFrame(game, 500, 0.9, 0.8, 0.3);
    assert.equal(score, 30);

    runFrame(game, 600, 1.4, 0.8, 0.3);
    runFrame(game, 700, 1.7, 0.2, 0.5);
    runFrame(game, 800, 2.8, 0.2, 0.5);
    runFrame(game, 900, 3.2, 0.2, 0.5);
    runFrame(game, 1000, 3.5, 0.8, 0.22);
    runFrame(game, 1100, 3.6, 0.8, 0.3);
    assert.equal(score, 40);
  } finally {
    Math.random = originalRandom;
  }
});

test("Whack-a-Mole paints an opaque board with all six holes", () => {
  const fills = [];
  let holeCount = 0;
  const context = new Proxy({
    fillRect(...args) { fills.push({ color: this.fillStyle, args }); },
    fill() {
      if (this.fillStyle === "#15120e") holeCount += 1;
    },
    createLinearGradient() { return { addColorStop() {} }; }
  }, {
    get(target, property) {
      if (property in target) return target[property];
      return () => {};
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    }
  });
  const game = createGame({ session: { addScore() {} } });

  game.render(context, { width: 960, height: 540 });

  assert.deepEqual(fills[0], { color: "#15291f", args: [0, 0, 960, 540] });
  assert.equal(holeCount, 6);
});
