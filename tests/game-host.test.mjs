import assert from "node:assert/strict";
import test from "node:test";
import { GameHost } from "../src/game-host.js";

test("game host lazy-loads games and records a completed player session", async () => {
  let imports = 0;
  let disposals = 0;
  const simulationDeltas = [];
  const progress = [];
  const completions = [];
  let scored = false;
  const definition = {
    id: "demo",
    name: "Demo",
    durationSeconds: 2,
    async load() {
      imports += 1;
      return {
        createGame({ session }) {
          return {
            update({ deltaSeconds }) {
              simulationDeltas.push(deltaSeconds);
              if (!scored) {
                session.addScore(5);
                scored = true;
              }
            },
            render() {},
            dispose() { disposals += 1; }
          };
        }
      };
    }
  };
  const host = new GameHost({
    onProgress: value => progress.push(value),
    onComplete: value => completions.push(value)
  });

  assert.equal(imports, 0);
  await host.load(definition);
  assert.equal(imports, 1);
  host.start({ id: "player-1", name: "Sam" });
  host.update(null, 0.5, { width: 960, height: 540 });
  host.update(null, 1.5, { width: 960, height: 540 });

  assert.equal(host.running, false);
  assert.deepEqual(simulationDeltas, [0.05, 0.05]);
  assert.equal(progress.at(-1).score, 5);
  assert.deepEqual(completions[0], {
    player: { id: "player-1", name: "Sam" },
    gameId: "demo",
    gameName: "Demo",
    score: 5,
    durationSeconds: 2
  });
  host.unload();
  assert.equal(disposals, 1);
});

test("game host reports a render failure once and disposes the game on unload", async () => {
  const errors = [];
  let disposals = 0;
  const host = new GameHost({ onError: error => errors.push(error.message) });
  await host.load({
    id: "broken",
    name: "Broken",
    durationSeconds: 10,
    async load() {
      return {
        createGame() {
          return {
            update() {},
            render() { throw new Error("render failed"); },
            dispose() { disposals += 1; }
          };
        }
      };
    }
  });
  host.start({ id: "player-1", name: "Sam" });

  host.render({}, { width: 960, height: 540 });
  host.render({}, { width: 960, height: 540 });
  host.unload();

  assert.deepEqual(errors, ["render failed"]);
  assert.equal(disposals, 1);
});

test("game host passes setup options and swaps hand controls for left-handed players", async () => {
  let gameInput;
  const host = new GameHost();
  await host.load({
    id: "setup-aware",
    name: "Setup aware",
    durationSeconds: 30,
    async load() {
      return {
        createGame(input) {
          gameInput = input;
          return {
            update({ motion }) { gameInput.motion = motion; },
            render() {}
          };
        }
      };
    }
  });
  const player = { id: "player-1", handedness: "left", calibration: { joints: {} } };
  const settings = { soundEnabled: false };
  const options = { difficulty: "hard", durationSeconds: 30 };
  host.start(player, { settings, options });
  const motion = {
    timestamp: 1,
    joints: {
      leftHand: { x: 0.2, y: 0.3 },
      rightHand: { x: 0.8, y: 0.3 }
    }
  };
  host.update(motion, 0.01, { width: 960, height: 540 });

  assert.equal(gameInput.player, player);
  assert.equal(gameInput.settings, settings);
  assert.equal(gameInput.options, options);
  assert.equal(gameInput.motion.joints.leftHand.x, 0.8);
  assert.equal(gameInput.motion.joints.rightHand.x, 0.2);
  assert.equal(motion.joints.leftHand.x, 0.2);
});

test("game can end a session early and the host records the elapsed time", async () => {
  const completions = [];
  const progress = [];
  const host = new GameHost({
    onComplete: result => completions.push(result),
    onProgress: value => progress.push(value)
  });
  await host.load({
    id: "early-finish",
    name: "Early finish",
    durationSeconds: 60,
    async load() {
      return {
        createGame({ session }) {
          return {
            update() { session.endGame(); },
            render() {}
          };
        }
      };
    }
  });
  host.start({ id: "player-1", name: "Sam" });
  host.update(null, 2.5, { width: 960, height: 540 });

  assert.equal(host.running, false);
  assert.equal(completions.length, 1);
  assert.equal(completions[0].durationSeconds, 2.5);
  assert.equal(progress.at(-1).timeRemaining, 0);
});
