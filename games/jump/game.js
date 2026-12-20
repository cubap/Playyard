import { CrouchJumpDetector } from "../../src/gestures.js";

const CONFIDENCE = 0.35;
const ITEM_RADIUS = 0.045;
const JUMP_SECONDS = 0.95;
const POWERUP_SECONDS = 8;

const DIFFICULTIES = {
  easy: { speed: 0.88, density: 1.15 },
  normal: { speed: 1, density: 1 },
  hard: { speed: 1.12, density: 0.88 }
};

const THEMES = {
  forest: { sky: ["#203c31", "#101812"], glow: "#a9df70", ground: "#41693b" },
  midnight: { sky: ["#253453", "#0c101b"], glow: "#94b6f3", ground: "#344b48" },
  sunset: { sky: ["#684136", "#170f18"], glow: "#ffc276", ground: "#67513a" }
};

const POWERUPS = {
  spring: { label: "SPRING BOOTS", icon: "S", color: "#f6ca62", seconds: POWERUP_SECONDS },
  wide: { label: "WIDE GRAB", icon: "W", color: "#8ed9ce", seconds: POWERUP_SECONDS },
  slow: { label: "SLOW MOTION", icon: "T", color: "#90a8ff", seconds: 6 },
  magnet: { label: "MAGNET", icon: "M", color: "#f196c9", seconds: 6 }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function averageY(joints, names) {
  const points = names.map(name => joints?.[name]);
  if (points.some(point => !point || point.confidence < CONFIDENCE)) return null;
  return points.reduce((sum, point) => sum + point.y, 0) / points.length;
}

function gamePoint(joint, aspectRatio, verticalOffset = 0) {
  if (!joint || joint.confidence < CONFIDENCE) return null;
  return { x: joint.x * aspectRatio, y: joint.y - verticalOffset };
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createGame({ player, session, settings = {}, options = {} }) {
  const difficulty = DIFFICULTIES[options.difficulty] ?? DIFFICULTIES.normal;
  const theme = THEMES[options.backgroundTheme] ?? THEMES.forest;
  const jumpDetector = new CrouchJumpDetector();
  const items = [];
  const powerupEnds = {};
  const calibration = player?.calibration;
  let nextSpawnAt = 0.55;
  let jumpStartedAt = null;
  let jumpHeight = 0.25;
  let itemId = 0;
  let combo = 0;
  let baneHits = 0;
  let disposed = false;
  let ended = false;
  let latestMotion = null;

  function isPoweredUp(type, elapsedSeconds) {
    return (powerupEnds[type] ?? 0) > elapsedSeconds;
  }

  function getJumpOffset(elapsedSeconds) {
    if (jumpStartedAt === null) return 0;
    const progress = (elapsedSeconds - jumpStartedAt) / JUMP_SECONDS;
    if (progress < 0 || progress >= 1) return 0;
    return jumpHeight * Math.sin(progress * Math.PI);
  }

  function spawnItem(aspectRatio, elapsedSeconds, waveIndex) {
    const roll = Math.random();
    let kind = "common";
    let powerup = null;
    if (roll < 0.11) {
      kind = "powerup";
      const names = Object.keys(POWERUPS);
      powerup = names[Math.floor(Math.random() * names.length)];
    } else if (roll < 0.24) {
      kind = "bane";
    } else if (roll < 0.4) {
      kind = "gold";
    }

    const direction = waveIndex % 2 === 0 ? 1 : -1;
    const startX = direction > 0 ? -0.14 * aspectRatio : 1.14 * aspectRatio;
    const baseY = kind === "gold" ? 0.66 : 0.72;
    items.push({
      id: ++itemId,
      kind,
      powerup,
      direction,
      x: startX,
      startX,
      baseY: baseY + (Math.random() - 0.5) * 0.035,
      arcHeight: kind === "gold" ? 0.2 : 0.13 + Math.random() * 0.035,
      speed: (0.82 + elapsedSeconds * 0.006) * difficulty.speed,
      radius: ITEM_RADIUS,
      createdAt: elapsedSeconds,
      waveIndex
    });
  }

  function currentGrabPoints(aspectRatio, verticalOffset) {
    const joints = latestMotion?.joints;
    return ["head", "leftHand", "rightHand"]
      .map(name => gamePoint(joints?.[name], aspectRatio, verticalOffset))
      .filter(Boolean);
  }

  function catchItem(item, elapsedSeconds) {
    if (item.kind === "bane") {
      baneHits += 1;
      combo = 0;
      session.addScore(-5);
      if (baneHits >= 3) {
        ended = true;
        session.endGame();
      }
      return;
    }

    if (item.kind === "powerup") {
      powerupEnds[item.powerup] = elapsedSeconds + POWERUPS[item.powerup].seconds;
      return;
    }

    combo += 1;
    session.addScore((item.kind === "gold" ? 5 : 1) * combo);
  }

  function updateItems(deltaSeconds, elapsedSeconds, aspectRatio, jumpOffset) {
    const slowFactor = isPoweredUp("slow", elapsedSeconds) ? 0.55 : 1;
    const magnetActive = isPoweredUp("magnet", elapsedSeconds);
    const grabPoints = currentGrabPoints(aspectRatio, jumpOffset);
    const grabScale = isPoweredUp("wide", elapsedSeconds) ? 1.7 : 1;
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index];
      item.x += item.direction * item.speed * deltaSeconds * slowFactor;
      const progress = clamp(
        Math.abs(item.x - item.startX) / (aspectRatio * 1.28),
        0,
        1
      );
      item.y = item.baseY - Math.sin(progress * Math.PI) * item.arcHeight;

      const canAttract = item.kind !== "bane" && magnetActive && grabPoints.length;
      if (canAttract) {
        const target = grabPoints.reduce((nearest, point) =>
          distanceBetween(item, point) < distanceBetween(item, nearest) ? point : nearest
        );
        const attraction = Math.min(1, deltaSeconds * 0.7);
        item.x += (target.x - item.x) * attraction;
        item.y += (target.y - item.y) * attraction;
      }

      const airborne = jumpStartedAt !== null &&
        elapsedSeconds - jumpStartedAt < JUMP_SECONDS;
      const grabRadius = (0.075 + item.radius) * grabScale;
      const hit = airborne && grabPoints.some(point =>
        distanceBetween(item, point) <= grabRadius
      );
      if (hit) {
        catchItem(item, elapsedSeconds);
        items.splice(index, 1);
        if (ended) return;
        continue;
      }

      const offscreen = item.direction > 0
        ? item.x > aspectRatio + 0.16 * aspectRatio
        : item.x < -0.16 * aspectRatio;
      if (offscreen) {
        if (item.kind === "common" || item.kind === "gold") combo = 0;
        items.splice(index, 1);
      }
    }
  }

  return {
    update({ motion, deltaSeconds, elapsedSeconds, width, height }) {
      if (disposed || ended) return;
      const dt = clamp(deltaSeconds, 0, 0.05);
      const aspectRatio = width / height;
      latestMotion = motion;

      if (calibration?.joints) {
        const gesture = jumpDetector.update(motion, calibration);
        if (gesture.jump && getJumpOffset(elapsedSeconds) === 0) {
          jumpStartedAt = elapsedSeconds;
          jumpHeight = isPoweredUp("spring", elapsedSeconds) ? 0.34 : 0.25;
        }
      } else {
        jumpDetector.reset();
      }

      if (elapsedSeconds >= nextSpawnAt) {
        spawnItem(aspectRatio, elapsedSeconds, itemId);
        const interval = Math.max(0.55, 1.45 - elapsedSeconds * 0.012);
        nextSpawnAt = elapsedSeconds + interval * difficulty.density;
      }

      updateItems(dt, elapsedSeconds, aspectRatio, getJumpOffset(elapsedSeconds));
    },

    render(context, { width, height, elapsedSeconds = 0, timeRemaining = 0 }) {
      if (disposed) return;
      const aspectRatio = width / height;
      const verticalOffset = getJumpOffset(elapsedSeconds);
      const sky = context.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, theme.sky[0]);
      sky.addColorStop(1, theme.sky[1]);
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);

      context.fillStyle = "#ffffff0b";
      for (let x = 25; x < width; x += 54) context.fillRect(x, 0, 1, height);
      context.fillStyle = theme.ground;
      context.fillRect(0, height * 0.83, width, height * 0.17);
      context.fillStyle = "#ffffff25";
      context.fillRect(0, height * 0.83, width, height * 0.008);
      context.fillStyle = "#ffffff12";
      for (let x = -width; x < width * 2; x += width * 0.16) {
        const drift = (elapsedSeconds * 70) % (width * 0.16);
        context.fillRect(x - drift, height * 0.885, width * 0.075, height * 0.012);
      }

      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#fff4d4";
      context.font = `800 ${Math.round(height * 0.044)}px system-ui, sans-serif`;
      context.fillText("JUMP!", width * 0.5, height * 0.105);
      context.fillStyle = "#ffffffc9";
      context.font = `600 ${Math.round(height * 0.021)}px system-ui, sans-serif`;
      context.fillText("CROUCH → RELEASE TO JUMP · REACH WITH HANDS OR HEAD", width * 0.5, height * 0.16);

      context.textAlign = "left";
      context.fillStyle = "#fff1c4";
      context.font = `700 ${Math.round(height * 0.028)}px system-ui, sans-serif`;
      context.fillText(`COMBO  x${combo}`, width * 0.055, height * 0.235);
      context.fillStyle = baneHits ? "#ff9b82" : "#ffffffcc";
      context.fillText(`BANE ${baneHits}/3`, width * 0.055, height * 0.285);
      context.textAlign = "right";
      context.fillStyle = "#fff1c4";
      context.fillText(`${Math.ceil(timeRemaining)}s`, width * 0.945, height * 0.235);
      if (!calibration?.joints) {
        context.textAlign = "center";
        context.fillStyle = "#ffe4a8";
        context.font = `700 ${Math.round(height * 0.023)}px system-ui, sans-serif`;
        context.fillText("Calibrate this player in the console to unlock jumping", width * 0.5, height * 0.24);
      }

      drawCharacter(context, latestMotion, width, height, aspectRatio, verticalOffset, settings);
      for (const item of items) drawItem(context, item, height, elapsedSeconds);
      drawPowerups(context, powerupEnds, elapsedSeconds, height);
    },

    dispose() {
      disposed = true;
      items.length = 0;
      latestMotion = null;
    }
  };
}

function drawItem(context, item, height, elapsedSeconds) {
  const x = item.x * height;
  const y = item.y * height;
  const radius = item.radius * height;
  context.save();
  context.translate(x, y);
  context.shadowColor = item.kind === "bane" ? "#ff715b" : "#fff3b0";
  context.shadowBlur = height * 0.025;
  if (item.kind === "bane") {
    context.fillStyle = "#27303b";
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#ff806b";
    context.lineWidth = Math.max(2, height * 0.006);
    context.stroke();
    context.fillStyle = "#f4d5b8";
    context.fillRect(-radius * 0.13, -radius * 1.1, radius * 0.26, radius * 0.44);
    context.fillStyle = "#ffdb80";
    context.beginPath();
    context.arc(0, -radius * 1.25, radius * 0.18 * (0.8 + Math.sin(elapsedSeconds * 12) * 0.2), 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#fff1c4";
    context.font = `900 ${Math.round(radius * 1.1)}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("!", 0, 0);
  } else if (item.kind === "powerup") {
    const powerup = POWERUPS[item.powerup];
    context.fillStyle = powerup.color;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#17201b";
    context.font = `900 ${Math.round(radius * 1.05)}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(powerup.icon, 0, 1);
  } else {
    context.fillStyle = item.kind === "gold" ? "#ffcf57" : "#ff8e69";
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#fff2be";
    context.beginPath();
    context.arc(-radius * 0.25, -radius * 0.27, radius * 0.19, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = item.kind === "gold" ? "#895321" : "#773a3a";
    context.font = `900 ${Math.round(radius * 1.05)}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(item.kind === "gold" ? "★" : "+", 0, 1);
  }
  context.restore();
}

function drawCharacter(context, motion, width, height, aspectRatio, verticalOffset, settings) {
  if (!settings.avatarEnabled || !motion?.joints) return;
  const joints = motion.joints;
  const segments = [
    ["head", "leftShoulder"], ["head", "rightShoulder"],
    ["leftShoulder", "rightShoulder"], ["leftShoulder", "leftElbow"],
    ["leftElbow", "leftHand"], ["rightShoulder", "rightElbow"],
    ["rightElbow", "rightHand"], ["leftShoulder", "leftHip"],
    ["rightShoulder", "rightHip"], ["leftHip", "rightHip"],
    ["leftHip", "leftKnee"], ["leftKnee", "leftFoot"],
    ["rightHip", "rightKnee"], ["rightKnee", "rightFoot"]
  ];
  context.save();
  context.strokeStyle = settings.avatarColor ?? "#d1ff80";
  context.fillStyle = context.strokeStyle;
  context.lineWidth = Math.max(3, height * 0.012);
  context.lineCap = "round";
  context.shadowColor = context.strokeStyle;
  context.shadowBlur = height * 0.02;
  for (const [fromName, toName] of segments) {
    const from = gamePoint(joints[fromName], aspectRatio, verticalOffset);
    const to = gamePoint(joints[toName], aspectRatio, verticalOffset);
    if (!from || !to) continue;
    context.beginPath();
    context.moveTo(from.x * height, from.y * height);
    context.lineTo(to.x * height, to.y * height);
    context.stroke();
  }
  const head = gamePoint(joints.head, aspectRatio, verticalOffset);
  if (head) {
    context.beginPath();
    context.arc(head.x * height, head.y * height, height * 0.034, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawPowerups(context, powerupEnds, elapsedSeconds, height) {
  const active = Object.entries(powerupEnds)
    .filter(([_, end]) => end > elapsedSeconds)
    .map(([name, end]) => ({ name, end, ...POWERUPS[name] }));
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `700 ${Math.round(height * 0.018)}px system-ui, sans-serif`;
  active.forEach((powerup, index) => {
    const x = height * (0.5 + (index - (active.length - 1) / 2) * 0.22);
    context.fillStyle = `${powerup.color}dd`;
    context.fillRect(x - height * 0.095, height * 0.32, height * 0.19, height * 0.046);
    context.fillStyle = "#17201b";
    context.fillText(`${powerup.icon} ${Math.ceil(powerup.end - elapsedSeconds)}s`, x, height * 0.343);
  });
}
