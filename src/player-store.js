const STORAGE_KEY = "playyard.players.v1";

function copyPlayer(player) {
  return {
    ...player,
    calibration: player.calibration
      ? {
          ...player.calibration,
          joints: Object.fromEntries(
            Object.entries(player.calibration.joints ?? {}).map(([name, point]) => [
              name,
              { ...point }
            ])
          )
        }
      : null,
    stats: {
      ...player.stats,
      byGame: Object.fromEntries(
        Object.entries(player.stats.byGame).map(([id, stats]) => [id, { ...stats }])
      )
    }
  };
}

export class PlayerStore {
  constructor(storage = globalThis.localStorage) {
    if (!storage) throw new Error("Browser storage is required for player profiles.");
    this.storage = storage;
    this.data = this.read();
  }

  getPlayers() {
    return this.data.players.map(copyPlayer);
  }

  getActivePlayer() {
    const player = this.data.players.find(item => item.id === this.data.activePlayerId);
    return player ? copyPlayer(player) : null;
  }

  selectPlayer(playerId) {
    if (!this.data.players.some(player => player.id === playerId)) {
      throw new Error(`Unknown player: ${playerId}`);
    }
    this.data.activePlayerId = playerId;
    this.save();
    return this.getActivePlayer();
  }

  createPlayer(name) {
    const trimmedName = name.trim();
    if (!trimmedName) throw new Error("Enter a name for the player.");

    const player = {
      id: crypto.randomUUID(),
      name: trimmedName,
      calibration: null,
      handedness: "right",
      stats: { gamesPlayed: 0, totalScore: 0, bestScore: 0, byGame: {} }
    };
    this.data.players.push(player);
    this.data.activePlayerId = player.id;
    this.save();
    return copyPlayer(player);
  }

  recordResult({ playerId = this.data.activePlayerId, gameId, score, durationSeconds }) {
    if (!Number.isFinite(score) || score < 0) throw new Error("Score must be a non-negative number.");
    if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
      throw new Error("Duration must be a non-negative number.");
    }

    const player = this.data.players.find(item => item.id === playerId);
    if (!player) throw new Error("Select a player before recording a game.");

    const gameStats = player.stats.byGame[gameId] ?? { gamesPlayed: 0, totalScore: 0, bestScore: 0 };
    gameStats.gamesPlayed += 1;
    gameStats.totalScore += score;
    gameStats.bestScore = Math.max(gameStats.bestScore, score);
    player.stats.byGame[gameId] = gameStats;
    player.stats.gamesPlayed += 1;
    player.stats.totalScore += score;
    player.stats.bestScore = Math.max(player.stats.bestScore, score);
    this.save();
    return copyPlayer(player);
  }

  setCalibration(playerId, calibration) {
    const player = this.data.players.find(item => item.id === playerId);
    if (!player) throw new Error("Select a player before saving calibration.");
    if (!calibration || typeof calibration !== "object") {
      throw new Error("A valid neutral-pose calibration is required.");
    }
    player.calibration = calibration;
    this.save();
    return copyPlayer(player);
  }

  setHandedness(playerId, handedness) {
    if (handedness !== "left" && handedness !== "right") {
      throw new Error("Handedness must be left or right.");
    }
    const player = this.data.players.find(item => item.id === playerId);
    if (!player) throw new Error("Select a player before changing handedness.");
    player.handedness = handedness;
    this.save();
    return copyPlayer(player);
  }

  read() {
    const stored = this.storage.getItem(STORAGE_KEY);
    if (stored) {
      const data = JSON.parse(stored);
      if (Array.isArray(data.players) && data.players.length > 0 &&
          data.players.some(player => player.id === data.activePlayerId)) {
        for (const player of data.players) {
          player.calibration ??= null;
          if (player.handedness !== "left") player.handedness = "right";
        }
        return data;
      }
    }

    const guest = {
      id: "guest",
      name: "Guest",
      calibration: null,
      handedness: "right",
      stats: { gamesPlayed: 0, totalScore: 0, bestScore: 0, byGame: {} }
    };
    const data = { activePlayerId: guest.id, players: [guest] };
    this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return data;
  }

  save() {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
  }
}
