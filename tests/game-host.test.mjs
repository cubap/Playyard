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
