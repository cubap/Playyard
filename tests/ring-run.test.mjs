import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../games/ring-run/game.js";
import { games } from "../games/catalog.js";

const calibration = {
  joints: {
    head: { x: 0.5, y: 0.25 },
    leftShoulder: { x: 0.44, y: 0.3 },
    rightShoulder: { x: 0.56, y: 0.3 },
    leftHand: { x: 0.4, y: 0.5 },
    rightHand: { x: 0.6, y: 0.5 },
    leftHip: { x: 0.42, y: 0.52 },
    rightHip: { x: 0.58, y: 0.52 }
  }
};

function motion(timestamp, {
  hipX = 0.5,
  hipY = 0.52,
  duck = false,
  leftHandY = 0.5,
  rightHandY = 0.5
} = {}) {
  return {
    timestamp,
    joints: {
      head: { x: 0.5, y: duck ? 0.37 : 0.25, confidence: 1 },
      leftShoulder: { x: 0.44, y: duck ? 0.39 : 0.3, confidence: 1 },
      rightShoulder: { x: 0.56, y: duck ? 0.39 : 0.3, confidence: 1 },
      leftHand: { x: 0.4, y: leftHandY, confidence: 1 },
      rightHand: { x: 0.6, y: rightHandY, confidence: 1 },
      leftHip: { x: hipX - 0.08, y: hipY, confidence: 1 },
      rightHip: { x: hipX + 0.08, y: hipY, confidence: 1 }
    }
  };
}

function createTestGame(settingsOverrides = {}) {
  const scores = [];
  let ended = false;
  const game = createGame({
    player: { calibration },
    session: {
      addScore(points) { scores.push(points); },
      endGame() { ended = true; }
    },
    settings: { backgroundTheme: "forest", avatarColor: "#d1ff80", ...settingsOverrides },
    options: { difficulty: "normal", backgroundTheme: "forest" }
  });
  return { game, scores, hasEnded: () => ended };
}

function simulate(game, seconds, poseAt = () => ({})) {
  for (let elapsed = 0; elapsed <= seconds; elapsed += 0.05) {
    game.update({
      motion: motion(Math.round(elapsed * 1000), poseAt(elapsed)),
      deltaSeconds: 0.05,
      elapsedSeconds: elapsed
    });
  }
}

function renderedText(game, elapsedSeconds) {
  const labels = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    createLinearGradient() { return gradient; },
    createRadialGradient() { return gradient; },
    fillText(text) { labels.push(String(text)); }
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
  game.render(context, { width: 960, height: 540, elapsedSeconds, timeRemaining: 75 - elapsedSeconds });
  return labels;
}

function withRandomSequence(values, callback) {
  const originalRandom = Math.random;
  let index = 0;
  Math.random = () => values[index++] ?? values.at(-1) ?? 0.1;
  try {
    return callback();
  } finally {
    Math.random = originalRandom;
  }
}

function withFakeAudioContext(callback) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  let startedOscillators = 0;
  class FakeAudioContext {
    currentTime = 0;
    destination = {};
    createOscillator() {
      return {
        frequency: { value: 0 },
        connect() {},
        start() { startedOscillators += 1; },
        stop() {}
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {}
      };
    }
    close() { return Promise.resolve(); }
  }
  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    value: FakeAudioContext
  });
  try {
    return callback(() => startedOscillators);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "AudioContext", descriptor);
    else delete globalThis.AudioContext;
  }
}

test("Ring Run is a lazy-loaded full-body game with 60-90 second options", async () => {
  const definition = games.find(game => game.id === "ring-run");
  assert.ok(definition);
  assert.equal(definition.durationSeconds, 75);
  assert.deepEqual(definition.durationOptions, [60, 75, 90]);
  assert.equal(definition.framing.fullBody, true);
  const gameModule = await definition.load();
  assert.equal(typeof gameModule.createGame, "function");
});

test("Ring Run ends after three obstacle hits", () => {
  withRandomSequence([0.1], () => {
    const result = createTestGame();
    simulate(result.game, 12);
    assert.equal(result.hasEnded(), true);
    assert.equal(result.scores.some(points => points > 0), true);
    result.game.dispose();
  });
});

test("a calibrated lane lean moves the runner away from a lane obstacle", () => {
  withRandomSequence([0.1], () => {
    const result = createTestGame();
    simulate(result.game, 4, elapsed => ({ hipX: elapsed >= 0.5 ? 0.59 : 0.5 }));
    assert.equal(result.hasEnded(), false);
    assert.ok(renderedText(result.game, 4).includes("HITS  0/3"));
    result.game.dispose();
  });
});

test("crouch-release clears a low barrier and ducking clears a high bar", () => {
  withRandomSequence([0.1], () => {
    const jump = createTestGame();
    simulate(jump.game, 3.5, elapsed => ({
      hipY: elapsed >= 2.4 && elapsed < 2.55 ? 0.59 : elapsed >= 2.55 && elapsed < 2.6 ? 0.53 : 0.52
    }));
    assert.ok(renderedText(jump.game, 3.5).includes("HITS  0/3"));
    jump.game.dispose();
  });

  withRandomSequence([0.1, 0.1, 0.5], () => {
    const duck = createTestGame();
    simulate(duck.game, 3.5, elapsed => ({ duck: elapsed >= 2.8 }));
    assert.ok(renderedText(duck.game, 3.5).includes("HITS  0/3"));
    duck.game.dispose();
  });
});

test("ring lines score bonus points and shield bonuses absorb one hit", () => {
  withRandomSequence([0.7, 0.1], () => {
    const rings = createTestGame();
    simulate(rings.game, 4);
    assert.ok(rings.scores.some(points => points >= 10));
    rings.game.dispose();
  });

  withRandomSequence([0.95, 0.1, 0.1, 0.1, 0.1, 0.1], () => {
    const shield = createTestGame();
    simulate(shield.game, 5);
    assert.equal(shield.hasEnded(), false);
    const labels = renderedText(shield.game, 5);
    assert.ok(labels.includes("HITS  0/3"));
    assert.equal(labels.includes("SHIELD READY"), false);
    shield.game.dispose();
  });
});

test("Ring Run paints an opaque themed two-lane scene", () => {
  const { game } = createTestGame();
  const fills = [];
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    fillRect(...args) { fills.push(args); },
    createLinearGradient() { return gradient; },
    createRadialGradient() { return gradient; }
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
  game.render(context, { width: 960, height: 540, elapsedSeconds: 0, timeRemaining: 75 });
  assert.ok(fills.some(([x, y, width, height]) => x === 0 && y === 0 && width === 960 && height === 540));
  game.dispose();
});

test("alternating arm pumps increase the distance feedback", () => {
  const still = createTestGame();
  simulate(still.game, 4);
  const stillDistance = Number(renderedText(still.game, 4)
    .find(label => label.startsWith("DISTANCE")).match(/\d+/)[0]);
  still.game.dispose();

  const pumping = createTestGame();
  simulate(pumping.game, 4, elapsed => {
    const high = Math.floor(elapsed * 20) % 2 === 0;
    return { leftHandY: high ? 0.4 : 0.6, rightHandY: high ? 0.6 : 0.4 };
  });
  const pumpingDistance = Number(renderedText(pumping.game, 4)
    .find(label => label.startsWith("DISTANCE")).match(/\d+/)[0]);
  pumping.game.dispose();
  assert.ok(pumpingDistance > stillDistance);
});

test("ring collection sound follows the console sound preference", () => {
  withFakeAudioContext(getStartedOscillators => withRandomSequence([0.7, 0.1], () => {
    const muted = createTestGame({ soundEnabled: false });
    simulate(muted.game, 4);
    muted.game.dispose();
    assert.equal(getStartedOscillators(), 0);

    const audible = createTestGame({ soundEnabled: true });
    simulate(audible.game, 4);
    audible.game.dispose();
    assert.ok(getStartedOscillators() > 0);
  }));
});

test("ring chains render without negative ellipse radii", () => {
  withRandomSequence([0.7, 0.1], () => {
    const { game } = createTestGame();
    game.update({
      motion: motion(1000),
      deltaSeconds: 0.05,
      elapsedSeconds: 1
    });

    const gradient = { addColorStop() {} };
    const context = new Proxy({
      createLinearGradient() { return gradient; },
      createRadialGradient() { return gradient; },
      ellipse(_x, _y, radiusX, radiusY) {
        if (radiusX < 0 || radiusY < 0) {
          throw new RangeError(
            "Failed to execute 'ellipse' on 'CanvasRenderingContext2D': a radius is negative."
          );
        }
      }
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

    assert.doesNotThrow(() => game.render(context, {
      width: 960,
      height: 540,
      elapsedSeconds: 1,
      timeRemaining: 74
    }));
    game.dispose();
  });
});
