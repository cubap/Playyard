import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../games/jump/game.js";

const calibration = {
  joints: {
    leftHip: { x: 0.42, y: 0.5 },
    rightHip: { x: 0.58, y: 0.5 }
  }
};

function motion(timestamp, hipY) {
  return {
    timestamp,
    joints: {
      head: { x: 0.5, y: 0.27, confidence: 1 },
      leftHand: { x: 0.5, y: 0.8, confidence: 1 },
      rightHand: { x: 0.5, y: 0.8, confidence: 1 },
      leftHip: { x: 0.42, y: hipY, confidence: 1 },
      rightHip: { x: 0.58, y: hipY, confidence: 1 }
    }
  };
}

function simulate({ kindRoll, endAfter = 2.8, allowJumps = true }) {
  const originalRandom = Math.random;
  Math.random = () => kindRoll;
  const scores = [];
  let ended = false;
  const game = createGame({
    player: { calibration },
    settings: { avatarEnabled: true, avatarColor: "#d1ff80" },
    options: { difficulty: "normal", backgroundTheme: "forest" },
    session: {
      addScore(points) { scores.push(points); },
      endGame() { ended = true; }
    }
  });
  try {
    for (let elapsed = 0; elapsed <= endAfter && !ended; elapsed += 0.05) {
      let hipY = 0.5;
      if (allowJumps && ((elapsed >= 1.3 && elapsed < 1.4) ||
          (elapsed >= 2.8 && elapsed < 2.9) ||
          (elapsed >= 4.2 && elapsed < 4.3))) {
        hipY = 0.57;
      } else if (allowJumps && ((elapsed >= 1.4 && elapsed < 1.5) ||
          (elapsed >= 2.9 && elapsed < 3.0) ||
          (elapsed >= 4.3 && elapsed < 4.4))) {
        hipY = 0.51;
      }
      game.update({
        motion: motion(Math.round(elapsed * 1000), hipY),
        deltaSeconds: 0.05,
        elapsedSeconds: elapsed,
        width: 960,
        height: 540
      });
    }
    return { scores, ended, game };
  } finally {
    Math.random = originalRandom;
  }
}

test("Jump scores common items only after a calibrated crouch-release jump", () => {
  const result = simulate({ kindRoll: 0.9 });
  assert.ok(result.scores.includes(1), `expected a +1 common-item score, got ${result.scores}`);
  assert.equal(result.ended, false);
  result.game.dispose();
});

test("Jump cannot grab items while the player stays grounded", () => {
  const result = simulate({ kindRoll: 0.9, allowJumps: false });
  assert.deepEqual(result.scores, []);
  result.game.dispose();
});

test("Jump ends after three bane hits and subtracts points for each hit", () => {
  const result = simulate({ kindRoll: 0.2, endAfter: 8 });
  assert.equal(result.ended, true);
  assert.equal(result.scores.filter(points => points === -5).length, 3);
  result.game.dispose();
});

test("Jump renders its opaque themed scene", () => {
  const fills = [];
  const context = new Proxy({
    fillRect(...args) { fills.push(args); },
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
  const game = createGame({
    player: { calibration },
    session: { addScore() {}, endGame() {} },
    settings: { avatarEnabled: true },
    options: { backgroundTheme: "midnight" }
  });

  game.render(context, { width: 960, height: 540 });

  assert.deepEqual(fills[0], [0, 0, 960, 540]);
  game.dispose();
});
