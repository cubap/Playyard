import { drawAvatar } from "./avatar.js";
import { games } from "../games/catalog.js";
import { GameHost } from "./game-host.js";
import { PlayerStore } from "./player-store.js";

const canvas = document.querySelector("#scene");
const context = canvas.getContext("2d");
const video = document.querySelector("#camera");
const status = document.querySelector("#status");
const statusText = document.querySelector("#status-text");
const message = document.querySelector("#stage-message");
const messageTitle = document.querySelector("#message-title");
const messageCopy = document.querySelector("#message-copy");
const cameraButton = document.querySelector("#camera-button");
const loadGameButton = document.querySelector("#load-game");
const gameButton = document.querySelector("#game-button");
const gameSelect = document.querySelector("#game-select");
const playerSelect = document.querySelector("#player-select");
const addPlayerButton = document.querySelector("#add-player");
const playerSummary = document.querySelector("#player-summary");
const mirrorButton = document.querySelector("#mirror-mode");
const scoreboard = document.querySelector("#scoreboard");
const scoreLabel = document.querySelector("#score");
const timeLabel = document.querySelector("#time");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const viewport = { width: WIDTH, height: HEIGHT };
const players = new PlayerStore();
const state = {
  tracker: null,
  motion: null,
  mode: "mirror",
  game: null,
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

for (const game of games) {
  const option = document.createElement("option");
  option.value = game.id;
  option.textContent = game.name;
  gameSelect.append(option);
}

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
}

function recordGame(result) {
  try {
    const player = players.recordResult({
      playerId: result.player.id,
      gameId: result.gameId,
      score: result.score,
      durationSeconds: result.durationSeconds
    });
    updatePlayerControls();
    setSessionControls(false);
    gameButton.disabled = false;
    gameButton.textContent = "Play again";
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
  state.mode = mode;
  mirrorButton.setAttribute("aria-pressed", String(mode === "mirror"));
  scoreboard.classList.toggle("visible", mode === "game" && gameHost.running);
  if (mode === "mirror") {
    gameHost.unload();
    state.game = null;
    gameButton.hidden = true;
    showMessage("Your movement, mirrored", "Move your shoulders, elbows, and hands to see the console track your pose.");
    return;
  }

  gameButton.hidden = false;
  gameButton.disabled = !state.tracker || !state.game;
  showMessage(
    state.game ? `${state.game.name} is ready` : "Load a game to begin",
    state.tracker
      ? state.game?.description ?? "Choose a game and load its rules and art for this session."
      : state.game
        ? "Start the camera, then start this game."
        : "Start the camera, then load a game to play."
  );
}

async function loadSelectedGame() {
  const definition = games.find(game => game.id === gameSelect.value);
  if (!definition) return;

  loadGameButton.disabled = true;
  loadGameButton.textContent = "Loading…";
  setStatus(`Loading ${definition.name}`, "idle");
  try {
    await gameHost.load(definition);
    state.game = definition;
    selectMode("game");
    gameButton.textContent = `Start ${definition.name}`;
    gameButton.disabled = !state.tracker;
    setStatus(`${definition.name} loaded`, "ready");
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

async function startCamera() {
  if (state.tracker) return;
  cameraButton.disabled = true;
  cameraButton.textContent = "Starting…";
  setStatus("Loading camera and pose tracker", "idle");
  hideMessage();

  try {
    const { MotionTracker } = await import("./motion-tracker.js");
    state.tracker = new MotionTracker(video);
    await state.tracker.start(motion => {
      state.motion = motion;
      if (state.mode === "game" && gameHost.running) {
        setStatus("Swipe through the fruit!", "ready");
      }
    });
    cameraButton.disabled = false;
    cameraButton.textContent = "Stop camera";
    if (state.game) gameButton.disabled = false;
    setStatus("Camera on · move to see your avatar", "ready");
    if (state.mode === "game" && state.game) {
      showMessage(`${state.game.name} is ready`, state.game.description);
    } else {
      showMessage("Your movement, mirrored", "Move your shoulders, elbows, and hands to see the console track your pose.");
    }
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
  state.game = null;
  gameHost.unload();
  state.mode = "mirror";
  mirrorButton.setAttribute("aria-pressed", "true");
  setSessionControls(false);
  gameButton.hidden = true;
  scoreboard.classList.remove("visible");
  cameraButton.textContent = "Start camera";
  setStatus("Camera off", "idle");
  showMessage("Camera off", "Start the camera to use the movement mirror or load a game.");
}

function startGame() {
  if (!state.tracker || !state.game) return;
  try {
    gameHost.start(players.getActivePlayer());
    state.mode = "game";
    mirrorButton.setAttribute("aria-pressed", "false");
    scoreboard.classList.add("visible");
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

function render(now) {
  const frameDeltaSeconds = Math.max(0, (now - state.lastFrame) / 1000);
  state.lastFrame = now;
  context.clearRect(0, 0, WIDTH, HEIGHT);

  if (!state.tracker?.drawCamera(context, WIDTH, HEIGHT)) {
    const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, "#263323");
    gradient.addColorStop(1, "#101812");
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "#ffffff18";
    for (let x = 30; x < WIDTH; x += 48) context.fillRect(x, 0, 1, HEIGHT);
    for (let y = 30; y < HEIGHT; y += 48) context.fillRect(0, y, WIDTH, 1);
  }

  drawAvatar(context, state.motion, WIDTH, HEIGHT);
  gameHost.update(state.motion, frameDeltaSeconds, viewport);
  if (state.mode === "game") gameHost.render(context, viewport);
  requestAnimationFrame(render);
}

playerSelect.addEventListener("change", () => {
  players.selectPlayer(playerSelect.value);
  updatePlayerControls();
});
addPlayerButton.addEventListener("click", addPlayer);
mirrorButton.addEventListener("click", () => selectMode("mirror"));
loadGameButton.addEventListener("click", loadSelectedGame);
gameButton.addEventListener("click", startGame);
cameraButton.addEventListener("click", () => state.tracker ? stopCamera() : startCamera());

updatePlayerControls();
requestAnimationFrame(render);
