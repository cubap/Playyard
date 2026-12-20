const TARGET_CATS = 25;
const STARTING_LIVES = 5;
const CAT_RADIUS = 0.045;
const HAND_CONFIDENCE = 0.35;

const DIFFICULTIES = {
  easy: { fallSpeed: 0.14, spawnSeconds: 1.35, swingSpeed: 0.42 },
  normal: { fallSpeed: 0.18, spawnSeconds: 1.1, swingSpeed: 0.55 },
  hard: { fallSpeed: 0.23, spawnSeconds: 0.88, swingSpeed: 0.68 }
};

const THEMES = {
  forest: { sky: ["#9bdef4", "#d9f4ff"], hillBack: "#9bc58b", hillFront: "#82b96f", ground: "#628f55" },
  midnight: { sky: ["#223556", "#9ab5d8"], hillBack: "#697d8b", hillFront: "#4b6870", ground: "#334e54" },
  sunset: { sky: ["#e99e83", "#ffe4a8"], hillBack: "#c99272", hillFront: "#a9a368", ground: "#75844f" }
};

const FUR_COLORS = ["#fff1d2", "#e7a66e", "#bac6d8", "#d8b4e8", "#f0d47a"];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function handPoint(joint, aspectRatio) {
  if (!joint || joint.confidence < HAND_CONFIDENCE) return null;
  return { x: joint.x * aspectRatio, y: joint.y };
}

function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : clamp(
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
    0,
    1
  );
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

export function createGame({ session, options = {} }) {
  const difficulty = DIFFICULTIES[options.difficulty] ?? DIFFICULTIES.normal;
  const theme = THEMES[options.backgroundTheme] ?? THEMES.forest;
  const cats = [];
  const particles = [];
  const hands = [null, null];
  const trails = [[], []];
  let lastMotionTimestamp = null;
  let nextSpawnAt = 0.3;
  let nextCatId = 0;
  let savedCats = 0;
  let lives = STARTING_LIVES;
  let streak = 0;
  let ended = false;
  let disposed = false;

  function finish() {
    if (ended) return;
    ended = true;
    session.endGame();
  }

  function spawnCat(aspectRatio, elapsedSeconds) {
    if (cats.filter(cat => cat.state === "falling").length >= 6) return;
    cats.push({
      id: ++nextCatId,
      x: (0.12 + Math.random() * 0.76) * aspectRatio,
      y: 0.06,
      vx: 0,
      vy: difficulty.fallSpeed,
      state: "falling",
      color: FUR_COLORS[Math.floor(Math.random() * FUR_COLORS.length)],
      bornAt: elapsedSeconds,
      bounce: 0
    });
  }

  function launchCat(cat, hand, previousHand, motionDelta, elapsedSeconds) {
    cat.state = "launched";
    cat.vy = -1.15;
    cat.vx = clamp((hand.x - previousHand.x) / motionDelta * 0.08, -0.3, 0.3);
    cat.bounce = 0.35;
    cat.launchedAt = elapsedSeconds;
    particles.push({
      x: cat.x,
      y: cat.y + CAT_RADIUS,
      vx: 0,
      vy: 0.22,
      life: 0.42,
      age: 0,
      color: "#fff3c4",
      size: 5
    });
  }

  function checkSwings(motion, elapsedSeconds, aspectRatio) {
    const timestamp = Number.isFinite(motion?.timestamp)
      ? motion.timestamp
      : elapsedSeconds * 1000;
    if (timestamp === lastMotionTimestamp) return;

    const motionDelta = lastMotionTimestamp === null
      ? null
      : (timestamp - lastMotionTimestamp) / 1000;
    lastMotionTimestamp = timestamp;

    for (let index = 0; index < 2; index++) {
      const side = index === 0 ? "left" : "right";
      const current = handPoint(motion?.joints?.[`${side}Hand`], aspectRatio);
      const previous = hands[index];
      if (!current) {
        hands[index] = null;
        trails[index] = [];
        continue;
      }

      trails[index].push({ ...current, at: timestamp });
      trails[index] = trails[index].filter(point => timestamp - point.at < 180);

      if (previous && motionDelta > 0 && motionDelta <= 0.25 && !ended) {
        const upwardSpeed = (previous.y - current.y) / motionDelta;
        if (upwardSpeed >= difficulty.swingSpeed) {
          for (const cat of cats) {
            if (cat.state !== "falling") continue;
            const underCat = { x: cat.x, y: cat.y + CAT_RADIUS * 1.25 };
            const swingDistance = distanceToSegment(underCat, previous, current);
            if (swingDistance <= CAT_RADIUS * 1.2) {
              launchCat(cat, current, previous, motionDelta, elapsedSeconds);
              break;
            }
          }
        }
      }
      hands[index] = current;
    }
  }

  function updateParticles(deltaSeconds) {
    for (const particle of particles) {
      particle.age += deltaSeconds;
      particle.x += particle.vx * deltaSeconds;
      particle.y += particle.vy * deltaSeconds;
    }
    for (let index = particles.length - 1; index >= 0; index--) {
      if (particles[index].age >= particles[index].life) particles.splice(index, 1);
    }
  }

  function drawCloud(context, x, y, scale) {
    context.beginPath();
    context.ellipse(x, y, 35 * scale, 13 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x - 17 * scale, y - 5 * scale, 16 * scale, 12 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x + 2 * scale, y - 12 * scale, 19 * scale, 16 * scale, 0, 0, Math.PI * 2);
    context.ellipse(x + 20 * scale, y - 4 * scale, 15 * scale, 11 * scale, 0, 0, Math.PI * 2);
    context.fillStyle = "#ffffffb8";
    context.fill();
  }

  function drawCat(context, cat, height, elapsedSeconds) {
    const x = cat.x * height;
    const y = cat.y * height;
    const radius = CAT_RADIUS * height;
    const canopyY = y - radius * 2.6;

    context.save();
    context.strokeStyle = cat.state === "falling" ? "#fff6dc" : "#b4e6f4";
    context.lineWidth = Math.max(2, height * 0.004);
    context.beginPath();
    context.moveTo(x - radius * 1.05, canopyY + radius * 0.65);
    context.lineTo(x - radius * 0.5, y - radius * 0.35);
    context.moveTo(x + radius * 1.05, canopyY + radius * 0.65);
    context.lineTo(x + radius * 0.5, y - radius * 0.35);
    context.stroke();

    context.beginPath();
    context.moveTo(x - radius * 1.25, canopyY + radius * 0.6);
    context.quadraticCurveTo(x, canopyY - radius * 1.2, x + radius * 1.25, canopyY + radius * 0.6);
    context.quadraticCurveTo(x, canopyY + radius * 0.2, x - radius * 1.25, canopyY + radius * 0.6);
    context.fillStyle = cat.state === "falling" ? "#fff2cc" : "#b9e8f2";
    context.fill();
    context.strokeStyle = "#ffffffdc";
    context.lineWidth = Math.max(1, height * 0.002);
    context.stroke();

    context.beginPath();
    context.ellipse(x, y + radius * 0.56, radius * 0.68, radius * 0.85, 0, 0, Math.PI * 2);
    context.fillStyle = cat.color;
    context.fill();
    context.beginPath();
    context.moveTo(x - radius * 0.55, y - radius * 0.15);
    context.lineTo(x - radius * 0.52, y - radius * 0.95);
    context.lineTo(x - radius * 0.02, y - radius * 0.55);
    context.closePath();
    context.moveTo(x + radius * 0.55, y - radius * 0.15);
    context.lineTo(x + radius * 0.52, y - radius * 0.95);
    context.lineTo(x + radius * 0.02, y - radius * 0.55);
    context.closePath();
    context.fillStyle = cat.color;
    context.fill();
    context.beginPath();
    context.ellipse(x, y, radius * 0.68, radius * 0.62, 0, 0, Math.PI * 2);
    context.fillStyle = cat.color;
    context.fill();
    context.fillStyle = "#3e3542";
    context.beginPath();
    context.arc(x - radius * 0.23, y - radius * 0.03, radius * 0.075, 0, Math.PI * 2);
    context.arc(x + radius * 0.23, y - radius * 0.03, radius * 0.075, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#e98e9a";
    context.beginPath();
    context.arc(x, y + radius * 0.16, radius * 0.09, 0, Math.PI * 2);
    context.fill();

    if (cat.state === "launched") {
      context.globalAlpha = clamp(1 - (elapsedSeconds - cat.launchedAt) / 0.28, 0, 0.6);
      context.strokeStyle = "#fff4bf";
      context.lineWidth = height * 0.008;
      context.beginPath();
      context.moveTo(x - radius * 1.35, y + radius * 1.4);
      context.lineTo(x, y + radius * 2.8);
      context.lineTo(x + radius * 1.35, y + radius * 1.4);
      context.stroke();
    }
    context.restore();
  }

  return {
    update({ motion, deltaSeconds, elapsedSeconds, width, height }) {
      if (disposed || ended) return;
      const dt = clamp(deltaSeconds, 0, 0.05);
      const aspectRatio = width / height;

      for (const cat of cats) {
        cat.vy += cat.state === "falling" ? 0.025 * dt : 0.35 * dt;
        cat.y += cat.vy * dt;
        cat.x += cat.vx * dt;
        cat.bounce = Math.max(0, cat.bounce - dt);
      }
      checkSwings(motion, elapsedSeconds, aspectRatio);
      updateParticles(dt);

      for (let index = cats.length - 1; index >= 0; index--) {
        const cat = cats[index];
        if (cat.state === "launched" && cat.y < 0.04) {
          cats.splice(index, 1);
          savedCats += 1;
          streak += 1;
          session.addScore(10 * Math.min(streak, 5));
          if (savedCats >= TARGET_CATS) {
            finish();
            return;
          }
        } else if (cat.state === "falling" && cat.y > 0.98) {
          cats.splice(index, 1);
          lives -= 1;
          streak = 0;
          if (lives <= 0) {
            finish();
            return;
          }
        }
      }

      const spawnInterval = Math.max(0.62, difficulty.spawnSeconds - elapsedSeconds * 0.003);
      if (elapsedSeconds >= nextSpawnAt) {
        spawnCat(aspectRatio, elapsedSeconds);
        nextSpawnAt = elapsedSeconds + spawnInterval;
      }
    },

    render(context, { width, height, elapsedSeconds = 0 }) {
      if (disposed) return;
      const sky = context.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, theme.sky[0]);
      sky.addColorStop(1, theme.sky[1]);
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);

      drawCloud(context, width * 0.2, height * 0.18, 0.9);
      drawCloud(context, width * 0.72, height * 0.24, 0.72);
      drawCloud(context, width * 0.48, height * 0.1, 0.58);

      context.fillStyle = theme.hillBack;
      context.beginPath();
      context.moveTo(0, height * 0.76);
      context.quadraticCurveTo(width * 0.22, height * 0.59, width * 0.48, height * 0.76);
      context.quadraticCurveTo(width * 0.77, height * 0.9, width, height * 0.65);
      context.lineTo(width, height);
      context.lineTo(0, height);
      context.closePath();
      context.fill();
      context.fillStyle = theme.hillFront;
      context.beginPath();
      context.moveTo(0, height * 0.83);
      context.quadraticCurveTo(width * 0.3, height * 0.7, width * 0.58, height * 0.86);
      context.quadraticCurveTo(width * 0.83, height * 0.96, width, height * 0.8);
      context.lineTo(width, height);
      context.lineTo(0, height);
      context.closePath();
      context.fill();
      context.fillStyle = theme.ground;
      context.fillRect(0, height * 0.94, width, height * 0.06);

      for (const cat of cats) drawCat(context, cat, height, elapsedSeconds);

      for (const particle of particles) {
        context.globalAlpha = clamp(1 - particle.age / particle.life, 0, 1);
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x * height, particle.y * height, particle.size, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;

      for (const trail of trails) {
        if (trail.length < 2) continue;
        context.beginPath();
        context.moveTo(trail[0].x * height, trail[0].y * height);
        for (const point of trail.slice(1)) context.lineTo(point.x * height, point.y * height);
        context.strokeStyle = "#ffffffd9";
        context.lineWidth = height * 0.012;
        context.lineCap = "round";
        context.shadowColor = "#fff3be";
        context.shadowBlur = height * 0.025;
        context.stroke();
        context.shadowBlur = 0;
      }

      context.fillStyle = "#14222dd9";
      context.beginPath();
      context.roundRect(width * 0.035, height * 0.035, width * 0.32, height * 0.09, height * 0.025);
      context.fill();
      context.fillStyle = "#fff";
      context.font = `700 ${Math.round(height * 0.035)}px system-ui`;
      context.textAlign = "left";
      context.fillText(`CATS SAFE  ${String(savedCats).padStart(2, "0")} / ${TARGET_CATS}`, width * 0.055, height * 0.095);

      context.textAlign = "right";
      context.fillStyle = "#fff";
      context.fillText("LIVES", width * 0.95, height * 0.07);
      context.font = `${Math.round(height * 0.045)}px system-ui`;
      context.fillText("♥".repeat(Math.max(0, lives)) + "♡".repeat(STARTING_LIVES - Math.max(0, lives)), width * 0.95, height * 0.125);

      context.textAlign = "center";
      context.font = `700 ${Math.round(height * 0.025)}px system-ui`;
      context.fillStyle = "#ffffffde";
      context.fillText("SWING UP UNDER A CAT", width / 2, height * 0.965);
    },

    dispose() {
      disposed = true;
      cats.length = 0;
      particles.length = 0;
      trails[0].length = 0;
      trails[1].length = 0;
    }
  };
}
