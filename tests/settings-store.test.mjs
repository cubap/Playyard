import assert from "node:assert/strict";
import test from "node:test";
import { SettingsStore } from "../src/settings-store.js";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
}

test("settings and per-game options persist with safe defaults", () => {
  const storage = new MemoryStorage();
  const store = new SettingsStore(storage);
  store.updatePreferences({ soundEnabled: false, backgroundTheme: "midnight" });
  store.setGameOptions("demo", {
    difficulty: "hard",
    durationSeconds: 60,
    backgroundTheme: "sunset"
  });

  const reloaded = new SettingsStore(storage);
  assert.equal(reloaded.getSettings().soundEnabled, false);
  assert.deepEqual(reloaded.getGameOptions("demo", { durationSeconds: 45 }), {
    difficulty: "hard",
    durationSeconds: 60,
    backgroundTheme: "sunset"
  });
  assert.equal(reloaded.getGameOptions("new-game", { durationSeconds: 45 }).durationSeconds, 45);
});

test("settings reject invalid per-game options", () => {
  const store = new SettingsStore(new MemoryStorage());
  assert.throws(() => store.setGameOptions("demo", { durationSeconds: 0 }), /positive number/);
  assert.throws(() => store.setGameOptions("demo", { difficulty: "extreme" }), /supported game difficulty/);
});
