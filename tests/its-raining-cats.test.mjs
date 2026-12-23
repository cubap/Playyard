import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../games/its-raining-cats/game.js";

function motion(timestamp, y) {
  const joints = Number.isFinite(y)
    ? { leftHand: { x: 0.5, y, confidence: 1 } }
    : {};
  return { timestamp, joints };
}

function update(game, elapsedSeconds, y, deltaSeconds = 0.05) {
  game.update({
    motion: motion(elapsedSeconds * 1000, y),
    deltaSeconds,
    elapsedSeconds,
    width: 960,
    height: 540
  });
}

test("upward wrist swing beneath a falling cat launches it for rescue", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;
  try {
    let score = 0;
    let endCount = 0;
    const game = createGame({
      session: {
        addScore: points => { score += points; },
        endGame: () => { endCount += 1; }
      }
    });

    update(game, 0.3, 0.36);
    for (let frame = 1; frame <= 21; frame++) {
      update(game, 0.3 + frame * 0.05, 0.36);
    }
    assert.equal(score, 0, "holding a hand beneath the cat should not count");

    update(game, 1.4, 0.45);
    assert.equal(score, 0, "a downward motion should not launch the cat");
    update(game, 1.5, 0.27);
    for (let frame = 1; frame <= 10; frame++) {
      update(game, 1.5 + frame * 0.05, 0.27);
    }

    assert.ok(score > 0, "the launched cat should reach the rescue zone and score");
    assert.equal(endCount, 0);
  } finally {
    Math.random = originalRandom;
  }
});

test("five cats reaching the ground end the round", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;
  try {
    let endCount = 0;
    const game = createGame({
      session: {
        addScore() {},
        endGame: () => { endCount += 1; }
      }
    });

    for (let frame = 1; frame <= 260 && endCount === 0; frame++) {
      update(game, frame * 0.05, null);
    }

    assert.equal(endCount, 1);
    update(game, 14, null);
    assert.equal(endCount, 1, "the finished round should not end twice");
  } finally {
    Math.random = originalRandom;
  }
});

test("the falling-cat scene is drawn as a self-contained opaque game", () => {
  const fills = [];
  const context = new Proxy({
    fillRect(...args) { fills.push({ color: this.fillStyle, args }); },
    createLinearGradient() { return { addColorStop() {} }; },
    roundRect() {}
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
  const game = createGame({ session: { addScore() {}, endGame() {} } });

  game.render(context, { width: 960, height: 540 });

  assert.equal(fills[0].args[2], 960);
  assert.equal(fills[0].args[3], 540);
  assert.equal(typeof fills[0].color, "object");
});

function artContext() {
  return new Proxy({
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    createPattern() { return null; },
    measureText() { return { width: 10 }; },
    roundRect() {},
    drawImage() {}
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
}

test("falling cats and popped parachutes render without throwing", () => {
  const originalRandom = Math.random;
  Math.random = () => 0.5;
  try {
    let score = 0;
    const game = createGame({
      session: {
        addScore: points => { score += points; },
        endGame() {}
      }
    });
    const context = artContext();

    // Let a cat fall, then render it mid-tumble.
    update(game, 0.3, 0.36);
    for (let frame = 1; frame <= 14; frame++) {
      update(game, 0.3 + frame * 0.05, 0.36);
    }
    game.render(context, { width: 960, height: 540, elapsedSeconds: 1.0 });

    // Swing beneath it to pop the chute, then render the opening canopy.
    update(game, 1.05, 0.45);
    update(game, 1.15, 0.27);
    assert.ok(score > 0, "the swing should pop the parachute");
    for (let frame = 1; frame <= 10; frame++) {
      update(game, 1.15 + frame * 0.05, 0.27);
    }
    game.render(context, { width: 960, height: 540, elapsedSeconds: 1.65 });
    game.render(context, { width: 960, height: 540, elapsedSeconds: 2.4 });
  } finally {
    Math.random = originalRandom;
  }
});
