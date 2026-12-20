const STORAGE_KEY = "playyard.settings.v1";
const THEMES = ["forest", "midnight", "sunset"];
const DIFFICULTIES = ["easy", "normal", "hard"];

const DEFAULT_SETTINGS = {
  soundEnabled: true,
  backgroundTheme: "forest",
  avatarEnabled: true,
  avatarColor: "#d1ff80",
  gameOptions: {}
};

function isTheme(theme) {
  return THEMES.includes(theme);
}

function copySettings(settings) {
  return {
    ...settings,
    gameOptions: Object.fromEntries(
      Object.entries(settings.gameOptions).map(([id, options]) => [id, { ...options }])
    )
  };
}

export class SettingsStore {
  constructor(storage = globalThis.localStorage) {
    if (!storage) throw new Error("Browser storage is required for console settings.");
    this.storage = storage;
    this.settings = this.read();
  }

  getSettings() {
    return copySettings(this.settings);
  }

  updatePreferences(patch) {
    this.settings = { ...this.settings, ...patch };
    this.save();
    return this.getSettings();
  }

  getGameOptions(gameId, definition) {
    const options = this.settings.gameOptions[gameId] ?? {};
    const durationOptions = definition.durationOptions;
    return {
      difficulty: DIFFICULTIES.includes(options.difficulty) ? options.difficulty : "normal",
      durationSeconds: Number.isFinite(options.durationSeconds) && options.durationSeconds > 0 &&
        (!Array.isArray(durationOptions) || durationOptions.includes(options.durationSeconds))
        ? options.durationSeconds
        : definition.durationSeconds,
      backgroundTheme: isTheme(options.backgroundTheme)
        ? options.backgroundTheme
        : this.settings.backgroundTheme
    };
  }

  setGameOptions(gameId, patch, definition = null) {
    const current = this.settings.gameOptions[gameId] ?? {};
    const next = { ...current, ...patch };
    if (next.difficulty && !DIFFICULTIES.includes(next.difficulty)) {
      throw new Error("Choose a supported game difficulty.");
    }
    if (next.durationSeconds !== undefined &&
        (!Number.isFinite(next.durationSeconds) || next.durationSeconds <= 0)) {
      throw new Error("Game duration must be a positive number.");
    }
    if (next.durationSeconds !== undefined && Array.isArray(definition?.durationOptions) &&
        !definition.durationOptions.includes(next.durationSeconds)) {
      throw new Error("Choose a supported game duration.");
    }
    if (next.backgroundTheme && !isTheme(next.backgroundTheme)) {
      throw new Error("Choose a supported background theme.");
    }
    this.settings.gameOptions = { ...this.settings.gameOptions, [gameId]: next };
    this.save();
    return { ...next };
  }

  read() {
    const stored = this.storage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULT_SETTINGS, gameOptions: {} };

    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_SETTINGS, gameOptions: {} };
    }
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      backgroundTheme: isTheme(parsed.backgroundTheme)
        ? parsed.backgroundTheme
        : DEFAULT_SETTINGS.backgroundTheme,
      avatarColor: typeof parsed.avatarColor === "string"
        ? parsed.avatarColor
        : DEFAULT_SETTINGS.avatarColor,
      gameOptions: parsed.gameOptions && typeof parsed.gameOptions === "object"
        ? parsed.gameOptions
        : {}
    };
  }

  save() {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
  }
}
