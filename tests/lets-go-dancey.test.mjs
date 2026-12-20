import assert from "node:assert/strict";
import test from "node:test";
import { CHART, MOVES, TRACK, getMove } from "../games/lets-go-dancey/chart.js";
import {
  createGame,
  finalGrade,
  gradeBeat,
  scoreForBeat,
  scorePoseSimilarity
} from "../games/lets-go-dancey/game.js";
import { games } from "../games/catalog.js";

const calibration = {
  joints: {
    leftShoulder: { x: 0.4, y: 0.3 },
    rightShoulder: { x: 0.6, y: 0.3 },
    leftHip: { x: 0.43, y: 0.5 },
    rightHip: { x: 0.57, y: 0.5 }
  }
};

function poseMotion(move, { span = 0.2, torso = 0.2 } = {}) {
  const points = {
    head: [0, -0.3],
    leftShoulder: [-0.5, 0],
    rightShoulder: [0.5, 0],
    leftElbow: [-1.05, 0.6],
    rightElbow: [1.05, 0.6],
    leftHand: [-1.5, 1.3],
    rightHand: [1.5, 1.3],
    leftHip: [-0.55, 1],
    rightHip: [0.55, 1],
    leftKnee: [-0.6, 2.1],
    rightKnee: [0.6, 2.1],
    leftFoot: [-0.65, 3.2],
    rightFoot: [0.65, 3.2]
  };
  for (const [name, [x, y]] of Object.entries(move.targets)) points[name] = [x, y];
  const joints = Object.fromEntries(Object.entries(points).map(([name, [x, y]]) => [
    name,
    { x: 0.5 + x * span, y: 0.3 + y * torso, confidence: 1 }
  ]));
  return { timestamp: 0, joints };
}

function testGame() {
  const scores = [];
  const game = createGame({
    player: { calibration },
    session: { addScore: points => scores.push(points) },
    settings: { soundEnabled: false },
    options: { difficulty: "normal", backgroundTheme: "midnight" }
  });
  return { game, scores };
}

function drawLabels(game, elapsedSeconds, timeRemaining) {
  const labels = [];
  const context = new Proxy({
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
  game.render(context, { width: 960, height: 540, elapsedSeconds, timeRemaining });
  return labels;
}

test("Let's Go Dancey is a lazy-loaded 75-second full-body song game", async () => {
  const definition = games.find(game => game.id === "lets-go-dancey");
  assert.ok(definition);
  assert.equal(definition.durationSeconds, 75);
  assert.deepEqual(definition.durationOptions, [75]);
  assert.equal(definition.framing.fullBody, true);
  assert.equal(MOVES.length, 8);
  assert.equal(CHART.length, 35);
  assert.equal(TRACK.durationSeconds, 72);
  assert.equal(typeof (await definition.load()).createGame, "function");
});

test("pose similarity is body-scaled, rejects missing tracked joints, and uses calibration scale", () => {
  const armsUp = getMove("arms-up");
  const exactPose = poseMotion(armsUp);
  assert.ok(scorePoseSimilarity(exactPose, armsUp) > 0.999);

  const differentlyScaled = poseMotion(armsUp, { span: 0.2, torso: 0.2 });
  const personalizedCalibration = {
    joints: {
      leftShoulder: { x: 0.35, y: 0.3 },
      rightShoulder: { x: 0.65, y: 0.3 },
      leftHip: { x: 0.4, y: 0.6 },
      rightHip: { x: 0.6, y: 0.6 }
    }
  };
  assert.ok(scorePoseSimilarity(differentlyScaled, armsUp, personalizedCalibration) < 0.9);

  const incomplete = poseMotion(armsUp);
  incomplete.joints.rightHand.confidence = 0.1;
  assert.equal(scorePoseSimilarity(incomplete, armsUp), null);
  assert.ok(scorePoseSimilarity(poseMotion(getMove("t-pose")), armsUp) < armsUp.threshold);
});

test("beat timing and pose accuracy grade Perfect, Good, or Miss without awarding misses", () => {
  const windows = { threshold: 0.65, windowSeconds: 0.42, perfectSeconds: 0.13 };
  assert.equal(gradeBeat({ ...windows, offsetSeconds: 0.04, similarity: 0.96 }), "Perfect");
  assert.equal(gradeBeat({ ...windows, offsetSeconds: 0.2, similarity: 0.9 }), "Good");
  assert.equal(gradeBeat({ ...windows, offsetSeconds: 0.1, similarity: 0.6 }), null);
  assert.equal(gradeBeat({ ...windows, offsetSeconds: 0.5, similarity: 0.95 }), null);
  assert.equal(scoreForBeat("Perfect", 1), 100);
  assert.equal(scoreForBeat("Good", 3), 70);
  assert.equal(scoreForBeat("Miss", 8), 0);
});

test("matching chart poses scores on the beat and combos add points", () => {
  const { game, scores } = testGame();
  game.update({ motion: poseMotion(getMove("arms-up")), elapsedSeconds: 2 });
  game.update({ motion: poseMotion(getMove("t-pose")), elapsedSeconds: 4 });
  assert.deepEqual(scores, [100, 105]);
  assert.ok(drawLabels(game, 4, 71).includes("COMBO  x2"));
  game.dispose();
});

test("a missed beat resets the combo before the next successful pose", () => {
  const { game, scores } = testGame();
  game.update({ motion: null, elapsedSeconds: 2.5 });
  game.update({ motion: poseMotion(getMove("t-pose")), elapsedSeconds: 4 });
  assert.deepEqual(scores, [100]);
  assert.ok(drawLabels(game, 4, 71).includes("COMBO  x1"));
  game.dispose();
});

test("left-handed pose matching accounts for the console's hand-joint mapping", () => {
  const scores = [];
  const move = getMove("salute");
  const physicalPose = poseMotion(move);
  const consoleMappedMotion = {
    ...physicalPose,
    joints: {
      ...physicalPose.joints,
      leftHand: physicalPose.joints.rightHand,
      rightHand: physicalPose.joints.leftHand
    }
  };
  const game = createGame({
    player: { handedness: "left", calibration },
    session: { addScore: points => scores.push(points) },
    settings: { soundEnabled: false }
  });
  game.update({ motion: consoleMappedMotion, elapsedSeconds: 12 });
  assert.deepEqual(scores, [100]);
  game.dispose();
});

test("the song ends with a visible final grade and per-song result counts", () => {
  const { game } = testGame();
  game.update({ motion: null, elapsedSeconds: TRACK.durationSeconds + 0.5 });
  const labels = drawLabels(game, TRACK.durationSeconds + 0.5, 2.5);
  assert.ok(labels.includes("SONG COMPLETE"));
  assert.ok(labels.includes("D"));
  assert.ok(labels.some(label => label.includes("35 MISS")));
  game.dispose();
});

test("sound preference is honored and audio resources are released", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  const contexts = [];
  class FakeAudioContext {
    currentTime = 0;
    destination = {};
    state = "running";
    closed = false;
    constructor() { contexts.push(this); }
    createOscillator() {
      return {
        type: "",
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {},
        start() {},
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
    resume() { return Promise.resolve(); }
    close() {
      this.closed = true;
      return Promise.resolve();
    }
  }
  Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: FakeAudioContext });
  try {
    const silent = createGame({
      player: { calibration },
      session: { addScore() {} },
      settings: { soundEnabled: false }
    });
    assert.equal(contexts.length, 0);
    silent.dispose();

    const audible = createGame({
      player: { calibration },
      session: { addScore() {} },
      settings: { soundEnabled: true }
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(contexts.length > 0);
    audible.dispose();
    assert.equal(contexts[0].closed, true);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "AudioContext", descriptor);
    else delete globalThis.AudioContext;
  }
});
