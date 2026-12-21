import { CrouchJumpDetector, LaneLeanDetector } from "../../src/gestures.js";

const CONFIDENCE = 0.45;
const COLLISION_DEPTH = 0.17;
const JUMP_SECONDS = 0.9;

const DIFFICULTIES = {
  easy: { speed: 0.9, spawn: 1.12 },
  normal: { speed: 1, spawn: 1 },
  hard: { speed: 1.12, spawn: 0.88 }
};

const THEMES = {
  forest: {
    sky: ["#142b25", "#263c2b"],
    glow: "#a9df70",
    track: "#334e42",
    rail: "#8fc77e",
    accent: "#d8ff87"
  },
  midnight: {
    sky: ["#131c35", "#273756"],
    glow: "#94b6f3",
    track: "#303e59",
    rail: "#7c9ed2",
    accent: "#b8d5ff"
  },
  sunset: {
    sky: ["#512f36", "#9d5940"],
    glow: "#ffc276",
    track: "#5b4944",
    rail: "#e5a56f",
    accent: "#ffe0a2"
  }
};

const POWERUPS = [
  { id: "shield", label: "SHIELD", color: "#77e3d2", icon: "S" },
  { id: "magnet", label: "MAGNET", color: "#f196c9", icon: "M" },
  { id: "double", label: "2× POINTS", color: "#ffd363", icon: "2" },
  { id: "slow", label: "SLOW-DOWN", color: "#9bb6ff", icon: "T" }
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (from, to, amount) => from + (to - from) * amount;

function averageY(joints, names) {
  const points = names.map(name => joints?.[name]);
  if (points.some(point => !point || point.confidence < CONFIDENCE)) return null;
  return points.reduce((sum, point) => sum + point.y, 0) / points.length;
}

function duckDepth(motion, calibration) {
  const current = averageY(motion?.joints, ["head", "leftShoulder", "rightShoulder"]);
  const baseline = averageY(calibration?.joints, ["head", "leftShoulder", "rightShoulder"]);
  return current === null || baseline === null ? null : current - baseline;
}

function trackPoint(lane, depth, width, height) {
  const nearCenter = lane === 0 ? 0.36 : 0.64;
  const farCenter = lane === 0 ? 0.475 : 0.525;
  const perspective = 1 - depth;
  return {
    x: lerp(farCenter, nearCenter, perspective) * width,
    y: height * (0.25 + perspective * 0.66),
    scale: Math.max(0.1, 0.24 + perspective * 0.9)
  };
}

export function createGame({ player, session, settings = {}, options = {} }) {
  const difficulty = DIFFICULTIES[options.difficulty] ?? DIFFICULTIES.normal;
  const theme = THEMES[options.backgroundTheme] ??
    THEMES[settings.backgroundTheme] ?? THEMES.forest;
  const calibration = player?.calibration;
  const laneDetector = new LaneLeanDetector();
  const jumpDetector = new CrouchJumpDetector();
  const entities = [];
  const powerupEnds = {};
  let lane = 0;
  let hits = 0;
  let rings = 0;
  let distance = 0;
  let distanceAwarded = 0;
  let nextSpawnAt = 1;
  let entityId = 0;
  let jumpStartedAt = null;
  let ducking = false;
  let shieldCharges = 0;
  let disposed = false;
  let ended = false;
  let effort = 0;
  let runPhase = 0;
  let previousArms = null;
  let audioContext = null;

  function isPoweredUp(type, elapsedSeconds) {
    return (powerupEnds[type] ?? 0) > elapsedSeconds;
  }

  function playTone(frequency, durationSeconds = 0.12) {
    if (settings.soundEnabled === false) return;
    const AudioContextConstructor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (typeof AudioContextConstructor !== "function") return;
    audioContext ??= new AudioContextConstructor();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSeconds);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + durationSeconds);
  }

  function addEntity(kind, entityLane, depth = 1, powerup = null) {
    entities.push({
      id: ++entityId,
      kind,
      lane: entityLane,
      depth,
      powerup,
      resolved: false
    });
  }

  function spawnEntity() {
    const roll = Math.random();
    const entityLane = Math.random() < 0.5 ? 0 : 1;
    if (roll < 0.52) {
      const obstacleRoll = Math.random();
      const kind = obstacleRoll < 0.38 ? "low" : obstacleRoll < 0.68 ? "high" : "block";
      addEntity(kind, entityLane);
    } else if (roll < 0.84) {
      for (let index = 0; index < 4; index++) {
        addEntity("ring", entityLane, 1 + index * 0.12);
      }
    } else {
      const powerup = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
      addEntity("powerup", entityLane, 1, powerup.id);
    }
  }

  function award(points, elapsedSeconds) {
    const multiplier = isPoweredUp("double", elapsedSeconds) ? 2 : 1;
    session.addScore(points * multiplier);
  }

  function applyHit() {
    if (shieldCharges > 0) {
      shieldCharges -= 1;
      playTone(460, 0.16);
      return;
    }
    hits += 1;
    playTone(180, 0.2);
    if (hits >= 3) {
      ended = true;
      session.endGame();
    }
  }

  function collect(entity, elapsedSeconds) {
    entity.resolved = true;
    if (entity.kind === "ring") {
      rings += 1;
      award(10, elapsedSeconds);
      playTone(620 + (rings % 4) * 80);
      return;
    }
    if (entity.kind === "powerup") {
      if (entity.powerup === "shield") shieldCharges += 1;
      else powerupEnds[entity.powerup] = elapsedSeconds + 8;
      playTone(860, 0.16);
      return;
    }

    const avoided = entity.kind === "low"
      ? jumpStartedAt !== null && elapsedSeconds - jumpStartedAt < JUMP_SECONDS
      : entity.kind === "high" && ducking;
    if (!avoided) applyHit();
  }

  function updateArmPump(motion, deltaSeconds) {
    const hands = [motion?.joints?.leftHand, motion?.joints?.rightHand];
    if (!Number.isFinite(motion?.timestamp) ||
        hands.some(hand => !hand || hand.confidence < CONFIDENCE)) {
      previousArms = null;
      effort = Math.max(0, effort - deltaSeconds * 2);
      return;
    }

    if (previousArms) {
      const elapsed = motion.timestamp - previousArms.timestamp;
      if (elapsed > 0 && elapsed <= 500) {
        const leftVelocity = (hands[0].y - previousArms.leftY) / (elapsed / 1000);
        const rightVelocity = (hands[1].y - previousArms.rightY) / (elapsed / 1000);
        const alternating = leftVelocity * rightVelocity < 0;
        const intensity = clamp((Math.abs(leftVelocity) + Math.abs(rightVelocity)) / 1.1, 0, 1);
        const target = alternating ? intensity : 0;
        effort += (target - effort) * Math.min(1, deltaSeconds * 5);
      }
    }
    previousArms = {
      timestamp: motion.timestamp,
      leftY: hands[0].y,
      rightY: hands[1].y
    };
  }

  function updateEntities(deltaSeconds, elapsedSeconds, speed) {
    const slowFactor = isPoweredUp("slow", elapsedSeconds) ? 0.58 : 1;
    const magnetActive = isPoweredUp("magnet", elapsedSeconds);
    for (let index = entities.length - 1; index >= 0; index--) {
      const entity = entities[index];
      entity.depth -= speed * deltaSeconds * slowFactor;
      if (!entity.resolved && entity.depth <= COLLISION_DEPTH) {
        if (entity.kind === "ring" || entity.kind === "powerup") {
          if (entity.lane === lane || (entity.kind === "ring" && magnetActive)) {
            collect(entity, elapsedSeconds);
          }
        } else if (entity.lane === lane) {
          collect(entity, elapsedSeconds);
        }
      }
      if (entity.depth < -0.08) entities.splice(index, 1);
      if (ended) return;
    }
  }

  return {
    update({ motion, deltaSeconds, elapsedSeconds }) {
      if (disposed || ended) return;
      const dt = clamp(deltaSeconds, 0, 0.05);
      updateArmPump(motion, dt);
      runPhase += dt * (4 + effort * 7);

      if (calibration?.joints) {
        const lean = laneDetector.update(motion, calibration);
        if (lean.switched) lane = clamp(lane + lean.direction, 0, 1);
        const jump = jumpDetector.update(motion, calibration);
        if (jump.jump) jumpStartedAt = elapsedSeconds;

        const depth = duckDepth(motion, calibration);
        if (depth !== null) {
          if (ducking ? depth <= 0.04 : depth >= 0.075) ducking = !ducking;
        } else {
          ducking = false;
        }
      } else {
        laneDetector.reset();
        jumpDetector.reset();
        ducking = false;
      }

      const baseSpeed = Math.min(0.78, 0.42 + elapsedSeconds * 0.006);
      const speed = baseSpeed * difficulty.speed * (1 + effort * 0.18);
      const slowFactor = isPoweredUp("slow", elapsedSeconds) ? 0.58 : 1;
      distance += speed * slowFactor * dt * 10;
      const wholeMeters = Math.floor(distance);
      if (wholeMeters > distanceAwarded) {
        award(wholeMeters - distanceAwarded, elapsedSeconds);
        distanceAwarded = wholeMeters;
      }

      if (elapsedSeconds >= nextSpawnAt) {
        spawnEntity();
        nextSpawnAt = elapsedSeconds +
          Math.max(0.92, 1.75 - elapsedSeconds * 0.008) * difficulty.spawn;
      }
      updateEntities(dt, elapsedSeconds, speed);
    },

    render(context, { width, height, elapsedSeconds = 0, timeRemaining = 0 }) {
      if (disposed) return;
      drawScene(context, width, height, elapsedSeconds, theme);
      drawEntities(context, entities, width, height, theme, elapsedSeconds);
      if (settings.avatarEnabled !== false) {
        drawRunner(context, width, height, lane, runPhase, effort, jumpStartedAt, ducking, elapsedSeconds, settings);
      }
      drawHud(context, width, height, {
        hits,
        rings,
        distance,
        timeRemaining,
        effort,
        lane,
        shieldCharges,
        powerupEnds,
        elapsedSeconds,
        calibrated: Boolean(calibration?.joints)
      }, theme);
    },

    dispose() {
      disposed = true;
      entities.length = 0;
      previousArms = null;
      audioContext?.close().catch(error => {
        console.error("Ring Run audio context could not close.", error);
      });
    }
  };
}

function drawScene(context, width, height, elapsedSeconds, theme) {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, theme.sky[0]);
  sky.addColorStop(1, theme.sky[1]);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  const glow = context.createRadialGradient(width * 0.5, height * 0.34, 1, width * 0.5, height * 0.34, width * 0.46);
  glow.addColorStop(0, `${theme.glow}55`);
  glow.addColorStop(1, `${theme.glow}00`);
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height * 0.75);

  context.fillStyle = "#0a141233";
  for (let index = 0; index < 16; index++) {
    const buildingWidth = width * 0.035;
    const buildingHeight = height * (0.055 + (index % 4) * 0.02);
    const x = index * width / 15 - buildingWidth / 2;
    context.fillRect(x, height * 0.34 - buildingHeight, buildingWidth, buildingHeight);
  }

  context.fillStyle = theme.track;
  context.beginPath();
  context.moveTo(width * 0.475, height * 0.25);
  context.lineTo(width * 0.525, height * 0.25);
  context.lineTo(width * 0.98, height);
  context.lineTo(width * 0.02, height);
  context.closePath();
  context.fill();

  context.strokeStyle = `${theme.rail}77`;
  context.lineWidth = Math.max(2, width * 0.003);
  context.beginPath();
  context.moveTo(width * 0.475, height * 0.25);
  context.lineTo(width * 0.02, height);
  context.moveTo(width * 0.525, height * 0.25);
  context.lineTo(width * 0.98, height);
  context.moveTo(width * 0.5, height * 0.25);
  context.lineTo(width * 0.5, height);
  context.stroke();

  context.strokeStyle = "#ffffff2b";
  context.lineWidth = Math.max(1, width * 0.0015);
  for (let index = 0; index < 9; index++) {
    const progress = ((index / 9 + elapsedSeconds * 0.22) % 1);
    const y = height * (0.25 + progress * 0.66);
    const halfWidth = lerp(width * 0.025, width * 0.46, progress);
    context.beginPath();
    context.moveTo(width * 0.5 - halfWidth, y);
    context.lineTo(width * 0.5 + halfWidth, y);
    context.stroke();
  }
}

function drawEntities(context, entities, width, height, theme, elapsedSeconds) {
  for (const entity of entities) {
    const point = trackPoint(entity.lane, entity.depth, width, height);
    const scale = point.scale;
    context.save();
    context.translate(point.x, point.y);
    if (entity.kind === "ring") {
      const spin = 0.72 + Math.abs(Math.sin(elapsedSeconds * 5 + entity.id)) * 0.28;
      context.strokeStyle = "#ffcf57";
      context.lineWidth = Math.max(3, height * 0.012 * scale);
      context.shadowColor = "#ffcf57";
      context.shadowBlur = height * 0.025 * scale;
      context.beginPath();
      context.ellipse(
        0,
        0,
        Math.max(0, height * 0.045 * scale * spin),
        Math.max(0, height * 0.055 * scale),
        0,
        0,
        Math.PI * 2
      );
      context.stroke();
      context.shadowBlur = 0;
      context.fillStyle = "#fff4b5";
      context.beginPath();
      context.arc(-height * 0.012 * scale, -height * 0.02 * scale, height * 0.006 * scale, 0, Math.PI * 2);
      context.fill();
    } else if (entity.kind === "powerup") {
      const item = POWERUPS.find(powerup => powerup.id === entity.powerup);
      context.fillStyle = item.color;
      context.shadowColor = item.color;
      context.shadowBlur = height * 0.025 * scale;
      context.beginPath();
      context.arc(0, 0, height * 0.036 * scale, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#17201b";
      context.font = `900 ${Math.round(height * 0.033 * scale)}px system-ui, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(item.icon, 0, 1);
    } else {
      drawObstacle(context, entity.kind, height, scale, theme);
    }
    context.restore();
  }
}

function drawObstacle(context, kind, height, scale, theme) {
  const size = height * scale;
  context.shadowColor = "#08110e99";
  context.shadowBlur = size * 0.12;
  if (kind === "low") {
    context.fillStyle = "#e17b58";
    context.fillRect(-size * 0.14, -size * 0.16, size * 0.28, size * 0.16);
    context.fillStyle = "#ffd19a";
    for (let stripe = -1; stripe <= 1; stripe += 2) {
      context.fillRect(stripe * size * 0.065 - size * 0.025, -size * 0.15, size * 0.04, size * 0.12);
    }
  } else if (kind === "high") {
    context.fillStyle = "#83c7bd";
    context.fillRect(-size * 0.17, -size * 0.08, size * 0.04, size * 0.08);
    context.fillRect(size * 0.13, -size * 0.08, size * 0.04, size * 0.08);
    context.fillRect(-size * 0.19, -size * 0.105, size * 0.38, size * 0.05);
    context.fillStyle = theme.accent;
    context.fillRect(-size * 0.15, -size * 0.105, size * 0.3, size * 0.018);
  } else {
    context.fillStyle = "#bd6171";
    context.beginPath();
    context.moveTo(-size * 0.17, 0);
    context.lineTo(-size * 0.13, -size * 0.35);
    context.lineTo(size * 0.13, -size * 0.35);
    context.lineTo(size * 0.17, 0);
    context.closePath();
    context.fill();
    context.fillStyle = "#ffd3bb";
    context.fillRect(-size * 0.095, -size * 0.28, size * 0.05, size * 0.05);
    context.fillRect(size * 0.045, -size * 0.28, size * 0.05, size * 0.05);
  }
}

function drawRunner(context, width, height, lane, runPhase, effort, jumpStartedAt, ducking, elapsedSeconds, settings) {
  const point = trackPoint(lane, 0.12, width, height);
  const jumpProgress = jumpStartedAt === null ? 1 :
    clamp((elapsedSeconds - jumpStartedAt) / JUMP_SECONDS, 0, 1);
  const jumpLift = jumpProgress < 1 ? Math.sin(jumpProgress * Math.PI) * height * 0.16 : 0;
  const bodyY = point.y - height * (ducking ? 0.025 : 0) - jumpLift;
  const size = height * 0.16;
  const color = settings.avatarColor ?? "#d1ff80";
  const swing = Math.sin(runPhase) * (0.28 + effort * 0.45);
  context.save();
  context.translate(point.x, bodyY);
  context.strokeStyle = "#091611aa";
  context.lineWidth = size * 0.085;
  context.lineCap = "round";
  context.beginPath();
  context.ellipse(0, size * 0.015, size * 0.25, size * 0.075, 0, 0, Math.PI * 2);
  context.fillStyle = "#08130e77";
  context.fill();

  context.strokeStyle = color;
  context.lineWidth = size * 0.09;
  context.beginPath();
  context.moveTo(0, -size * 0.32);
  context.lineTo(0, size * 0.02);
  context.moveTo(0, -size * 0.2);
  context.lineTo(-size * (0.16 + swing * 0.45), -size * (0.01 + swing * 0.25));
  context.moveTo(0, -size * 0.2);
  context.lineTo(size * (0.16 - swing * 0.45), -size * (0.01 - swing * 0.25));
  context.moveTo(0, size * 0.02);
  context.lineTo(-size * (0.13 - swing * 0.35), size * 0.34);
  context.moveTo(0, size * 0.02);
  context.lineTo(size * (0.13 + swing * 0.35), size * 0.34);
  context.stroke();

  context.fillStyle = color;
  context.beginPath();
  context.arc(0, -size * 0.43, size * 0.105, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#f5f0d7";
  context.beginPath();
  context.arc(size * 0.034, -size * 0.45, size * 0.018, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawHud(context, width, height, state, theme) {
  const unit = Math.min(width, height);
  context.textBaseline = "middle";
  context.textAlign = "left";
  context.fillStyle = "#fff5dc";
  context.font = `800 ${Math.round(unit * 0.04)}px system-ui, sans-serif`;
  context.fillText("RING RUN", width * 0.055, height * 0.075);
  context.font = `700 ${Math.round(unit * 0.023)}px system-ui, sans-serif`;
  context.fillStyle = "#ffffffd6";
  context.fillText(`DISTANCE  ${Math.floor(state.distance)}m`, width * 0.055, height * 0.125);
  context.fillText(`RINGS  ${state.rings}`, width * 0.055, height * 0.165);
  context.textAlign = "right";
  context.fillText(`${Math.ceil(state.timeRemaining)}s`, width * 0.945, height * 0.075);
  context.fillStyle = state.hits ? "#ff9b82" : "#b9f1bd";
  context.fillText(`HITS  ${state.hits}/3`, width * 0.945, height * 0.125);
  if (state.shieldCharges > 0) {
    context.fillStyle = "#84ecdf";
    context.fillText("SHIELD READY", width * 0.945, height * 0.165);
  }

  context.fillStyle = "#ffffff4d";
  context.fillRect(width * 0.055, height * 0.93, width * 0.18, height * 0.012);
  context.fillStyle = theme.accent;
  context.fillRect(width * 0.055, height * 0.93, width * 0.18 * state.effort, height * 0.012);
  context.font = `700 ${Math.round(unit * 0.016)}px system-ui, sans-serif`;
  context.textAlign = "left";
  context.fillStyle = "#ffffffc9";
  context.fillText("ARM PUMP", width * 0.055, height * 0.958);

  const active = Object.entries(state.powerupEnds)
    .filter(([_, end]) => end > state.elapsedSeconds)
    .map(([id]) => POWERUPS.find(powerup => powerup.id === id));
  active.forEach((powerup, index) => {
    context.textAlign = "center";
    context.fillStyle = powerup.color;
    context.font = `800 ${Math.round(unit * 0.017)}px system-ui, sans-serif`;
    context.fillText(`${powerup.label}  ${Math.ceil(state.powerupEnds[powerup.id] - state.elapsedSeconds)}s`,
      width * 0.5, height * (0.12 + index * 0.034));
  });

  if (!state.calibrated) {
    context.textAlign = "center";
    context.fillStyle = "#ffe4a8";
    context.font = `700 ${Math.round(unit * 0.021)}px system-ui, sans-serif`;
    context.fillText("CALIBRATE THIS PLAYER TO UNLOCK LEAN, JUMP & DUCK", width * 0.5, height * 0.225);
  } else {
    context.textAlign = "center";
    context.fillStyle = "#ffffffb8";
    context.font = `600 ${Math.round(unit * 0.017)}px system-ui, sans-serif`;
    context.fillText("LEAN TO SWITCH  ·  CROUCH + RELEASE TO JUMP  ·  DROP LOW TO DUCK",
      width * 0.5, height * 0.225);
  }
}
