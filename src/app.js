import { drawAvatar } from "./avatar.js";
import { games } from "../games/catalog.js";
import { CalibrationSession, DwellNavigator, getFramingStatus } from "./console-tools.js";
import { GameHost } from "./game-host.js";
import { PlayerStore } from "./player-store.js";
import { SettingsStore } from "./settings-store.js";

const canvas = document.querySelector("#scene");
const context = canvas.getContext("2d");
const video = document.querySelector("#camera");
const status = document.querySelector("#status");
const statusText = document.querySelector("#status-text");
const message = document.querySelector("#stage-message");
const messageTitle = document.querySelector("#message-title");
const messageCopy = document.querySelector("#message-copy");
const cameraButton = document.querySelector("#camera-button");
const cameraSelect = document.querySelector("#camera-select");
const loadGameButton = document.querySelector("#load-game");
const gameButton = document.querySelector("#game-button");
const leaveGameButton = document.querySelector("#console-menu");
const gameSelect = document.querySelector("#game-select");
const playerSelect = document.querySelector("#player-select");
const addPlayerButton = document.querySelector("#add-player");
const playerSummary = document.querySelector("#player-summary");
const mirrorButton = document.querySelector("#mirror-mode");
const scoreboard = document.querySelector("#scoreboard");
const scoreLabel = document.querySelector("#score");
const timeLabel = document.querySelector("#time");
const gameList = document.querySelector("#game-list");
const gameDescription = document.querySelector("#game-description");
const gameStats = document.querySelector("#game-stats");
const framingStatus = document.querySelector("#framing-status");
const cameraFramingStatus = document.querySelector("#camera-framing-status");
const calibrationStatus = document.querySelector("#calibration-status");
const calibrationButton = document.querySelector("#calibrate");
const handednessSelect = document.querySelector("#handedness");
const soundToggle = document.querySelector("#sound-enabled");
const backgroundSelect = document.querySelector("#background-theme");
const avatarToggle = document.querySelector("#avatar-enabled");
const avatarColor = document.querySelector("#avatar-color");
const difficultySelect = document.querySelector("#game-difficulty");
const durationSelect = document.querySelector("#game-duration");
const gameBackgroundSelect = document.querySelector("#game-background");
const pointer = document.querySelector("#hand-pointer");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const viewport = { width: WIDTH, height: HEIGHT };
const players = new PlayerStore();
const settings = new SettingsStore();
const dwellNavigator = new DwellNavigator();
const state = {
  tracker: null,
  motion: null,
  mode: "menu",
  game: null,
  selectedGameId: games[0]?.id ?? "",
  calibration: null,
  calibrationPlayerId: null,
  lastFrame: performance.now()
};

const gameHost = new GameHost({
  onProgress: updateScoreboard,
  onComplete: recordGame,
  onError: error => {
    setStatus("Game error", "error");
    showMessage("The game stopped", error.message);
    setSessionControls(false);
    gameButton.disabled = false;
    gameButton.textContent = "Try again";
    scoreboard.classList.remove("visible");
  }
});

function setStatus(label, value) {
  statusText.textContent = label;
  status.dataset.state = value;
}

function showMessage(title, copy) {
  messageTitle.textContent = title;
  messageCopy.textContent = copy;
  message.hidden = false;
}

function hideMessage() {
  message.hidden = true;
}

function updatePlayerControls() {
  const active = players.getActivePlayer();
  playerSelect.replaceChildren();
  for (const player of players.getPlayers()) {
    const option = document.createElement("option");
    option.value = player.id;
    option.textContent = player.name;
    option.selected = player.id === active.id;
    playerSelect.append(option);
  }
  playerSummary.textContent = `${active.stats.gamesPlayed} games · best ${active.stats.bestScore}`;
  handednessSelect.value = active.handedness ?? "right";
  calibrationStatus.textContent = active.calibration
    ? "Neutral pose saved for this player."
    : "Not calibrated yet.";
  updateGameList();
  updateGameDetails();
}

function updateScoreboard({ score, timeRemaining }) {
  scoreLabel.textContent = String(score);
  timeLabel.textContent = String(Math.ceil(timeRemaining));
}

function setSessionControls(disabled) {
  loadGameButton.disabled = disabled;
  gameSelect.disabled = disabled;
  playerSelect.disabled = disabled;
  addPlayerButton.disabled = disabled;
  mirrorButton.disabled = disabled;
  cameraSelect.disabled = disabled || !state.tracker;
  calibrationButton.disabled = disabled || !state.tracker;
  handednessSelect.disabled = disabled;
  for (const control of [difficultySelect, durationSelect, gameBackgroundSelect]) {
    control.disabled = disabled;
  }
  gameList.querySelectorAll("button").forEach(button => { button.disabled = disabled; });
}

function recordGame(result) {
  try {
    const player = players.recordResult({
      playerId: result.player.id,
      gameId: result.gameId,
      score: result.score,
      durationSeconds: result.durationSeconds
    });
    state.mode = "menu";
    updatePlayerControls();
    setSessionControls(false);
    gameButton.disabled = false;
    gameButton.textContent = "Play again";
    leaveGameButton.hidden = true;
    scoreboard.classList.remove("visible");
    showMessage(
      "Round complete",
      `${player.name}: ${result.score} points in ${result.gameName}. Your stats are saved on this device.`
    );
  } catch (error) {
    setStatus("Stats could not be saved", "error");
    showMessage("Round complete, stats not saved", error.message);
    setSessionControls(false);
    gameButton.disabled = false;
    console.error(error);
  }
}

function selectMode(mode) {
  setSessionControls(false);
  if (mode === "mirror") {
    gameHost.unload();
    state.game = null;
    state.mode = "mirror";
    gameButton.hidden = true;
    leaveGameButton.hidden = true;
    scoreboard.classList.remove("visible");
    mirrorButton.setAttribute("aria-pressed", "true");
    showMessage(
      "Your movement, mirrored",
      "Move your shoulders, elbows, and hands to see the console track your pose."
    );
    return;
  }

  gameHost.unload();
  state.game = null;
  state.mode = "menu";
  gameButton.hidden = true;
  leaveGameButton.hidden = true;
  scoreboard.classList.remove("visible");
  mirrorButton.setAttribute("aria-pressed", "false");
  showMessage("Playyard console", "Choose a game, check your framing, or adjust your local settings.");
}

function optionFor(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function updateGameList() {
  const active = players.getActivePlayer();
  gameList.replaceChildren();
  for (const definition of games) {
    const stats = active.stats.byGame[definition.id] ?? { gamesPlayed: 0, bestScore: 0 };
    const button = document.createElement("button");
    button.className = "game-card";
    button.type = "button";
    button.dataset.gameId = definition.id;
    button.dataset.dwell = "";
    button.setAttribute("aria-pressed", String(definition.id === state.selectedGameId));
    button.innerHTML = `<strong></strong><span></span><small></small>`;
    button.querySelector("strong").textContent = definition.name;
    button.querySelector("span").textContent = definition.description;
    button.querySelector("small").textContent =
      `${definition.durationSeconds}s · ${stats.gamesPlayed} plays · best ${stats.bestScore}`;
    button.addEventListener("click", () => selectGame(definition.id));
    gameList.append(button);
  }
}

function updateGameDetails() {
  const definition = games.find(game => game.id === state.selectedGameId);
  if (!definition) return;
  gameSelect.value = definition.id;
  gameDescription.textContent = `${definition.description} Typical round: ${definition.durationSeconds} seconds.`;
  const stats = players.getActivePlayer().stats.byGame[definition.id] ??
    { gamesPlayed: 0, bestScore: 0 };
  gameStats.textContent = `Personal best ${stats.bestScore} · ${stats.gamesPlayed} plays`;
  const options = settings.getGameOptions(definition.id, definition);
  difficultySelect.value = options.difficulty;
  gameBackgroundSelect.value = options.backgroundTheme;
  durationSelect.replaceChildren();
  const durationOptions = definition.durationOptions ??
    [...new Set([30, 45, 60, 90, definition.durationSeconds])].sort((a, b) => a - b);
  for (const seconds of durationOptions) {
    durationSelect.append(optionFor(String(seconds), `${seconds} seconds`));
  }
  durationSelect.value = String(options.durationSeconds);
  updateFramingStatus(definition);
}

function updateFramingStatus(definition = games.find(game => game.id === state.selectedGameId)) {
  if (!definition) return;
  const framing = getFramingStatus(state.motion, definition.framing);
  framingStatus.textContent = framing.message;
  framingStatus.dataset.ready = String(framing.ready);
  cameraFramingStatus.textContent = framing.message;
  cameraFramingStatus.dataset.ready = String(framing.ready);
}

function selectGame(gameId) {
  if (!games.some(game => game.id === gameId)) return;
  state.selectedGameId = gameId;
  gameHost.unload();
  state.game = null;
  gameButton.hidden = true;
  updateGameList();
  updateGameDetails();
}

function saveGameOptions() {
  const definition = games.find(game => game.id === state.selectedGameId);
  if (!definition) return;
  settings.setGameOptions(definition.id, {
    difficulty: difficultySelect.value,
    durationSeconds: Number(durationSelect.value),
    backgroundTheme: gameBackgroundSelect.value
  }, definition);
}

function applySettings() {
  const current = settings.getSettings();
  soundToggle.checked = current.soundEnabled;
  backgroundSelect.value = current.backgroundTheme;
  avatarToggle.checked = current.avatarEnabled;
  avatarColor.value = current.avatarColor;
  document.body.dataset.theme = current.backgroundTheme;
}

function updateCameraControls() {
  cameraButton.textContent = state.tracker ? "Stop camera" : "Start camera";
  cameraSelect.disabled = !state.tracker;
  calibrationButton.disabled = !state.tracker;
}

async function refreshCameraList(selectedDeviceId = cameraSelect.value) {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const cameras = devices.filter(device => device.kind === "videoinput");
  cameraSelect.replaceChildren();
  if (!cameras.length) {
    cameraSelect.append(optionFor("", "No camera found"));
    cameraSelect.disabled = !state.tracker;
    return;
  }
  cameras.forEach((device, index) => {
    cameraSelect.append(optionFor(device.deviceId, device.label || `Camera ${index + 1}`));
  });
  if (cameras.some(device => device.deviceId === selectedDeviceId)) {
    cameraSelect.value = selectedDeviceId;
  } else if (state.tracker) {
    const activeId = state.tracker.stream?.getVideoTracks()[0]?.getSettings().deviceId;
    cameraSelect.value = cameras.find(device => device.deviceId === activeId)?.deviceId ??
      cameras[0].deviceId;
  } else {
    cameraSelect.value = cameras[0].deviceId;
  }
  cameraSelect.disabled = !state.tracker;
}

async function changeCamera() {
  if (!state.tracker) return;
  const previousId = state.tracker.stream?.getVideoTracks()[0]?.getSettings().deviceId ?? "";
  try {
    await state.tracker.changeCamera(cameraSelect.value);
    state.motion = null;
    setStatus("Camera switched", "ready");
  } catch (error) {
    if (previousId) cameraSelect.value = previousId;
    setStatus("Camera could not switch", "error");
    showMessage("Couldn't switch camera", error.message);
  }
}

function handleMotion(motion) {
  state.motion = motion;
  updateFramingStatus();
  if (state.mode === "calibration" && state.calibration) {
    const result = state.calibration.update(motion);
    if (result.complete) {
      try {
        players.setCalibration(state.calibrationPlayerId, {
          capturedAt: new Date().toISOString(),
          joints: result.baseline
        });
        state.calibration = null;
        state.calibrationPlayerId = null;
        state.mode = "menu";
        setSessionControls(false);
        gameButton.disabled = !state.tracker || !state.game;
        calibrationStatus.textContent = "Neutral pose saved for this player.";
        setStatus("Calibration saved", "ready");
        showMessage("Calibration complete", "Your neutral pose is saved with this local player profile.");
        updatePlayerControls();
      } catch (error) {
        state.calibration = null;
        state.calibrationPlayerId = null;
        state.mode = "menu";
        setSessionControls(false);
        gameButton.disabled = !state.tracker || !state.game;
        setStatus("Calibration could not be saved", "error");
        showMessage("Couldn't save calibration", error.message);
      }
    } else {
      showMessage("Stand still", `${result.message} ${Math.round(result.progress * 100)}%`);
    }
  }
  if (state.mode === "game" && gameHost.running) {
    setStatus("Move to play!", "ready");
  }
}

async function startCamera() {
  if (state.tracker) return;
  cameraButton.disabled = true;
  cameraButton.textContent = "Starting…";
  setStatus("Loading camera and pose tracker", "idle");
  hideMessage();

  try {
    const { MotionTracker } = await import("./motion-tracker.js");
    state.tracker = new MotionTracker(video);
    await state.tracker.start(handleMotion, cameraSelect.value);
    await refreshCameraList(state.tracker.stream?.getVideoTracks()[0]?.getSettings().deviceId);
    updateCameraControls();
    if (state.game) gameButton.disabled = false;
    setStatus("Camera on · check your framing", "ready");
    showMessage("Camera ready", "Choose a game and follow its framing hint before you play.");
  } catch (error) {
    state.tracker?.stop();
    state.tracker = null;
    cameraButton.disabled = false;
    cameraButton.textContent = "Start camera";
    gameButton.disabled = true;
    setStatus("Camera unavailable", "error");
    showMessage("Couldn't start the camera", error.message || "Check browser camera permissions and try again.");
    console.error(error);
  }
}

function stopCamera() {
  state.tracker?.stop();
  state.tracker = null;
  state.motion = null;
  state.calibration = null;
  state.calibrationPlayerId = null;
  state.game = null;
  gameHost.unload();
  state.mode = "menu";
  setSessionControls(false);
  gameButton.hidden = true;
  leaveGameButton.hidden = true;
  scoreboard.classList.remove("visible");
  updateCameraControls();
  setStatus("Camera off", "idle");
  showMessage("Camera off", "Start the camera to check framing, calibrate, or play.");
  updateGameDetails();
}

async function loadSelectedGame() {
  const definition = games.find(game => game.id === state.selectedGameId);
  if (!definition) return;
  const options = settings.getGameOptions(definition.id, definition);
  const configuredGame = { ...definition, durationSeconds: options.durationSeconds };

  loadGameButton.disabled = true;
  loadGameButton.textContent = "Loading…";
  setStatus(`Loading ${definition.name}`, "idle");
  try {
    await gameHost.load(configuredGame);
    state.game = configuredGame;
    state.mode = "menu";
    gameButton.hidden = false;
    gameButton.textContent = `Start ${definition.name}`;
    gameButton.disabled = !state.tracker;
    setStatus(`${definition.name} loaded`, "ready");
    showMessage(`${definition.name} is ready`, "Check the framing hint, then start when you are ready.");
  } catch (error) {
    state.game = null;
    setStatus("Game could not load", "error");
    showMessage("Couldn't load this game", error.message);
    console.error(error);
  } finally {
    loadGameButton.disabled = false;
    loadGameButton.textContent = "Load game";
  }
}

function startCalibration() {
  if (!state.tracker) return;
  state.calibration = new CalibrationSession(2500);
  state.calibrationPlayerId = players.getActivePlayer().id;
  state.mode = "calibration";
  setSessionControls(true);
  gameButton.disabled = true;
  setStatus("Calibration in progress", "idle");
  showMessage("Stand still", "Show your full body, then hold a comfortable neutral pose for 2–3 seconds.");
}

function startGame() {
  if (!state.tracker || !state.game) return;
  try {
    const options = settings.getGameOptions(state.game.id, state.game);
    gameHost.start(players.getActivePlayer(), {
      settings: settings.getSettings(),
      options
    });
    state.mode = "game";
    mirrorButton.setAttribute("aria-pressed", "false");
    scoreboard.classList.add("visible");
    leaveGameButton.hidden = false;
    gameButton.disabled = true;
    gameButton.textContent = "Game running";
    setSessionControls(true);
    setStatus("Move to play", "ready");
    hideMessage();
  } catch (error) {
    setStatus("Game could not start", "error");
    showMessage("Couldn't start this game", error.message);
    setSessionControls(false);
    console.error(error);
  }
}

function addPlayer() {
  const name = window.prompt("Name this player");
  if (name === null) return;
  try {
    players.createPlayer(name);
    updatePlayerControls();
  } catch (error) {
    showMessage("Couldn't add player", error.message);
  }
}

function updateHandPointer(deltaSeconds) {
  if (!state.tracker || state.mode === "game" || state.mode === "calibration") {
    pointer.hidden = true;
    dwellNavigator.update(null, deltaSeconds);
    return;
  }
  const player = players.getActivePlayer();
  const joint = state.motion?.joints?.[player.handedness === "left" ? "leftHand" : "rightHand"];
  if (!joint || joint.confidence < 0.45) {
    pointer.hidden = true;
    dwellNavigator.update(null, deltaSeconds);
    return;
  }

  const x = joint.x * window.innerWidth;
  const y = joint.y * window.innerHeight;
  pointer.hidden = false;
  pointer.style.left = `${x}px`;
  pointer.style.top = `${y}px`;
  const hovered = document.elementFromPoint(x, y)?.closest("[data-dwell]");
  const target = hovered && !hovered.disabled ? hovered : null;
  const dwell = dwellNavigator.update(target, deltaSeconds);
  pointer.style.background = `conic-gradient(var(--lime) ${dwell.progress}turn, #ffffff55 0)`;
  if (dwell.activate) target.click();
}

function render(now) {
  const frameDeltaSeconds = Math.max(0, (now - state.lastFrame) / 1000);
  state.lastFrame = now;
  context.clearRect(0, 0, WIDTH, HEIGHT);
  const currentSettings = settings.getSettings();
  const activeTheme = state.mode === "game" && state.game
    ? settings.getGameOptions(state.game.id, state.game).backgroundTheme
    : currentSettings.backgroundTheme;

  if (!state.tracker?.drawCamera(context, WIDTH, HEIGHT)) {
    const colors = {
      forest: ["#263323", "#101812"],
      midnight: ["#263149", "#0c101b"],
      sunset: ["#59372e", "#170f18"]
    }[activeTheme];
    const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, colors[0]);
    gradient.addColorStop(1, colors[1]);
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "#ffffff18";
    for (let x = 30; x < WIDTH; x += 48) context.fillRect(x, 0, 1, HEIGHT);
    for (let y = 30; y < HEIGHT; y += 48) context.fillRect(0, y, WIDTH, 1);
  }

  if (currentSettings.avatarEnabled) {
    drawAvatar(context, state.motion, WIDTH, HEIGHT, { color: currentSettings.avatarColor });
  }
  gameHost.update(state.motion, frameDeltaSeconds, viewport);
  if (state.mode === "game") gameHost.render(context, viewport);
  document.body.dataset.theme = activeTheme;
  updateHandPointer(frameDeltaSeconds);
  requestAnimationFrame(render);
}

playerSelect.addEventListener("change", () => {
  players.selectPlayer(playerSelect.value);
  updatePlayerControls();
});
addPlayerButton.addEventListener("click", addPlayer);
mirrorButton.addEventListener("click", () => selectMode("mirror"));
leaveGameButton.addEventListener("click", () => selectMode("menu"));
loadGameButton.addEventListener("click", loadSelectedGame);
gameButton.addEventListener("click", startGame);
cameraButton.addEventListener("click", () => state.tracker ? stopCamera() : startCamera());
cameraSelect.addEventListener("change", changeCamera);
calibrationButton.addEventListener("click", startCalibration);
handednessSelect.addEventListener("change", () => {
  players.setHandedness(players.getActivePlayer().id, handednessSelect.value);
});
gameSelect.addEventListener("change", () => selectGame(gameSelect.value));
difficultySelect.addEventListener("change", saveGameOptions);
durationSelect.addEventListener("change", saveGameOptions);
gameBackgroundSelect.addEventListener("change", saveGameOptions);
soundToggle.addEventListener("change", () => {
  settings.updatePreferences({ soundEnabled: soundToggle.checked });
});
backgroundSelect.addEventListener("change", () => {
  settings.updatePreferences({ backgroundTheme: backgroundSelect.value });
  document.body.dataset.theme = backgroundSelect.value;
  updateGameDetails();
});
avatarToggle.addEventListener("change", () => {
  settings.updatePreferences({ avatarEnabled: avatarToggle.checked });
});
avatarColor.addEventListener("input", () => {
  settings.updatePreferences({ avatarColor: avatarColor.value });
});
navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  refreshCameraList().catch(error => console.error("Could not refresh camera devices.", error));
});

for (const definition of games) {
  gameSelect.append(optionFor(definition.id, definition.name));
}
updatePlayerControls();
applySettings();
refreshCameraList().catch(error => {
  cameraSelect.replaceChildren(optionFor("", "Camera list unavailable"));
  setStatus("Camera list unavailable", "error");
  console.error(error);
});
updateCameraControls();
requestAnimationFrame(render);
