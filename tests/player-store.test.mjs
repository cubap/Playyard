import assert from "node:assert/strict";
import test from "node:test";
import { PlayerStore } from "../src/player-store.js";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
}

test("player profiles keep independent game statistics across reloads", () => {
  const storage = new MemoryStorage();
  const store = new PlayerStore(storage);
  const guestId = store.getActivePlayer().id;
  const player = store.createPlayer("Sam");

  store.recordResult({
    playerId: player.id,
    gameId: "fruit-slash",
    score: 30,
    durationSeconds: 45
  });
  store.selectPlayer(guestId);

  const reloaded = new PlayerStore(storage);
  assert.equal(reloaded.getActivePlayer().name, "Guest");
  assert.equal(reloaded.getPlayers().find(item => item.id === player.id).stats.bestScore, 30);
  assert.equal(reloaded.getPlayers().find(item => item.id === player.id).stats.byGame["fruit-slash"].gamesPlayed, 1);
});

test("player store rejects invalid results without persisting them", () => {
  const storage = new MemoryStorage();
  const store = new PlayerStore(storage);

  assert.throws(() => store.recordResult({
    gameId: "fruit-slash",
    score: -1,
    durationSeconds: 45
  }), /Score must be a non-negative number/);
  assert.equal(store.getActivePlayer().stats.gamesPlayed, 0);
});
