const HOLES = [
  { x: 0.2, y: 0.47 },
  { x: 0.5, y: 0.47 },
  { x: 0.8, y: 0.47 },
  { x: 0.2, y: 0.75 },
  { x: 0.5, y: 0.75 },
  { x: 0.8, y: 0.75 }
];
const HIT_RADIUS = 0.115;
const SWING_THRESHOLD = 0.48;
const HAND_CONFIDENCE = 0.35;

const DIFFICULTIES = {
  easy: { holdSeconds: 1.45, spawnDelay: 0.32 },
  normal: { holdSeconds: 1.15, spawnDelay: 0.24 },
  hard: { holdSeconds: 0.92, spawnDelay: 0.18 }
};

const THEMES = {
  forest: { sky: "#15291f", glow: "#597a45", grass: "#41693b" },
  midnight: { sky: "#121c30", glow: "#4c6588", grass: "#344b48" },
  sunset: { sky: "#3d242d", glow: "#b86b43", grass: "#67513a" }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toPoint(joint, aspectRatio) {
  if (!joint || joint.confidence < HAND_CONFIDENCE) return null;
  return { x: joint.x * aspectRatio, y: joint.y };
}

function malletHead(hand, elbow) {
  if (!elbow) return { ...hand };
  const dx = hand.x - elbow.x;
  const dy = hand.y - elbow.y;
  const length = Math.hypot(dx, dy) || 1;
  return {
    x: hand.x + dx / length * 0.09,
    y: hand.y + dy / length * 0.09
  };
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
  const hitCooldowns = Array(HOLES.length).fill(0);
  const mallets = [null, null];
  const particles = [];
  let activeMole = null;
  let lastHole = -1;
  let lastMotionTimestamp = null;
  let nextSpawnAt = 0;
  let hitCount = 0;
  let combo = 0;
  let disposed = false;

  function spawnMole(elapsedSeconds) {
    let candidates = HOLES.map((_, index) =>
      index !== lastHole && elapsedSeconds >= hitCooldowns[index] ? index : -1
    ).filter(index => index >= 0);
    if (!candidates.length) {
      candidates = HOLES.map((_, index) =>
        elapsedSeconds >= hitCooldowns[index] ? index : -1
      ).filter(index => index >= 0);
    }
    if (!candidates.length) {
      nextSpawnAt = elapsedSeconds + 0.05;
      return;
    }

    const holeIndex = candidates[Math.floor(Math.random() * candidates.length)];
    const holdSeconds = Math.max(0.52, difficulty.holdSeconds - hitCount * 0.035);
    activeMole = {
      holeIndex,
      appearsAt: elapsedSeconds,
      deadline: elapsedSeconds + holdSeconds,
      result: null,
      resultAt: null,
      retreatAt: null
    };
    lastHole = holeIndex;
  }

  function burst(point) {
    const colors = ["#f3d37a", "#f7f2ce", "#eb8461", "#9bd16c"];
    for (let index = 0; index < 18; index++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.18 + Math.random() * 0.55;
      particles.push({
        x: point.x,
        y: point.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.25,
        life: 0.45 + Math.random() * 0.35,
        age: 0,
        size: 2 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: angle
      });
    }
  }

  function scoreHit(handIndex, elapsedSeconds, aspectRatio) {
    if (!activeMole || activeMole.result !== null) return;
    const hole = HOLES[activeMole.holeIndex];
    activeMole.result = "hit";
    activeMole.resultAt = elapsedSeconds;
    activeMole.retreatAt = elapsedSeconds + 0.42;
    hitCooldowns[activeMole.holeIndex] = elapsedSeconds + 0.55;
    hitCount += 1;
    combo += 1;
    session.addScore(10 * combo);
    mallets[handIndex].strikeAt = elapsedSeconds;
    burst({ x: hole.x * aspectRatio, y: hole.y - 0.08 });
  }

  function updateHands(motion, elapsedSeconds, aspectRatio) {
    const timestamp = Number.isFinite(motion?.timestamp)
      ? motion.timestamp
      : elapsedSeconds * 1000;
    if (timestamp === lastMotionTimestamp) return;

    const motionDelta = lastMotionTimestamp === null
      ? null
      : (timestamp - lastMotionTimestamp) / 1000;
    lastMotionTimestamp = timestamp;

    for (let index = 0; index < 2; index++) {
      const prefix = index === 0 ? "left" : "right";
      const hand = toPoint(motion?.joints?.[`${prefix}Hand`], aspectRatio);
      const elbow = toPoint(motion?.joints?.[`${prefix}Elbow`], aspectRatio);
      const previous = mallets[index];
      if (!hand) {
        mallets[index] = null;
        continue;
      }

      const current = { hand, elbow, head: malletHead(hand, elbow), strikeAt: previous?.strikeAt ?? null };
      if (previous && elbow && previous.elbow && motionDelta > 0 && motionDelta <= 0.25 &&
          activeMole && activeMole.result === null && elapsedSeconds < activeMole.deadline) {
        const downwardVelocity = (hand.y - previous.hand.y) / motionDelta;
        const hole = HOLES[activeMole.holeIndex];
        const target = { x: hole.x * aspectRatio, y: hole.y - 0.08 };
        const previousHead = malletHead(previous.hand, previous.elbow);
        if (downwardVelocity >= SWING_THRESHOLD &&
            distanceToSegment(target, previousHead, current.head) <= HIT_RADIUS) {
          mallets[index] = current;
          scoreHit(index, elapsedSeconds, aspectRatio);
          continue;
        }
      }
      mallets[index] = current;
    }
  }

  function updateParticles(deltaSeconds) {
    for (const particle of particles) {
      particle.age += deltaSeconds;
      particle.x += particle.vx * deltaSeconds;
      particle.y += particle.vy * deltaSeconds;
      particle.vy += 0.8 * deltaSeconds;
    }
    for (let index = particles.length - 1; index >= 0; index--) {
      if (particles[index].age >= particles[index].life) particles.splice(index, 1);
    }
  }

  return {
    update({ motion, deltaSeconds, elapsedSeconds, width, height }) {
      if (disposed) return;
      const dt = clamp(deltaSeconds, 0, 0.05);
      const aspectRatio = width / height;
      updateHands(motion, elapsedSeconds, aspectRatio);
      updateParticles(dt);

      if (activeMole && activeMole.result === null && elapsedSeconds >= activeMole.deadline) {
        activeMole.result = "miss";
        activeMole.resultAt = elapsedSeconds;
        activeMole.retreatAt = elapsedSeconds + 0.38;
        combo = 0;
      }
      if (activeMole && activeMole.retreatAt !== null &&
          elapsedSeconds >= activeMole.retreatAt) {
        activeMole = null;
        nextSpawnAt = elapsedSeconds + difficulty.spawnDelay;
      }
      if (!activeMole && elapsedSeconds >= nextSpawnAt) spawnMole(elapsedSeconds);
    },

    render(context, { width, height, elapsedSeconds = 0, timeRemaining = 0 }) {
      if (disposed) return;
      const aspectRatio = width / height;
      context.fillStyle = theme.sky;
      context.fillRect(0, 0, width, height);

      const skyGradient = context.createLinearGradient(0, 0, 0, height);
      skyGradient.addColorStop(0, theme.glow);
      skyGradient.addColorStop(0.42, theme.sky);
      skyGradient.addColorStop(1, "#101812");
      context.fillStyle = skyGradient;
      context.fillRect(0, 0, width, height);

      context.fillStyle = "#ffffff0b";
      for (let x = 25; x < width; x += 44) context.fillRect(x, 0, 1, height);
      context.fillStyle = theme.grass;
      context.fillRect(0, height * 0.34, width, height * 0.66);
      context.fillStyle = "#ffffff12";
      context.fillRect(0, height * 0.34, width, height * 0.012);

      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#fff4d4";
      context.font = `700 ${Math.round(height * 0.042)}px system-ui, sans-serif`;
      context.fillText("WHACK-A-MOLE", width * 0.5, height * 0.105);
      context.fillStyle = "#ffffffb8";
      context.font = `500 ${Math.round(height * 0.022)}px system-ui, sans-serif`;
      context.fillText("Swing down with either hand · hovering won't score", width * 0.5, height * 0.16);

      context.textAlign = "left";
      context.fillStyle = "#f4e3b4";
      context.font = `700 ${Math.round(height * 0.028)}px system-ui, sans-serif`;
      context.fillText(`COMBO  x${combo}`, width * 0.055, height * 0.245);
      context.textAlign = "right";
      context.fillText(`${Math.ceil(timeRemaining)}s`, width * 0.945, height * 0.245);

      for (let index = 0; index < HOLES.length; index++) {
        const hole = HOLES[index];
        const x = hole.x * width;
        const y = hole.y * height;
        context.beginPath();
        context.ellipse(x, y, width * 0.092, height * 0.052, 0, 0, Math.PI * 2);
        context.fillStyle = "#15120e";
        context.fill();
        context.lineWidth = Math.max(2, height * 0.006);
        context.strokeStyle = "#9d7046";
        context.stroke();
        context.beginPath();
        context.ellipse(x, y + height * 0.013, width * 0.071, height * 0.031, 0, 0, Math.PI);
        context.fillStyle = "#0c0b09";
        context.fill();

        if (activeMole?.holeIndex === index) {
          drawMole(context, x, y, height, activeMole, elapsedSeconds);
        }
      }

      for (const particle of particles) {
        const opacity = 1 - particle.age / particle.life;
        context.save();
        context.globalAlpha = opacity;
        context.translate(particle.x * height, particle.y * height);
        context.rotate(particle.rotation + particle.age * 4);
        context.fillStyle = particle.color;
        context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 1.5);
        context.restore();
      }

      mallets.forEach((mallet, index) => {
        if (mallet) drawMallet(context, mallet, index, height, elapsedSeconds);
      });
    },

    dispose() {
      disposed = true;
      particles.length = 0;
      mallets.fill(null);
      activeMole = null;
    }
  };
}

function drawMole(context, x, holeY, height, mole, elapsedSeconds) {
  const rise = clamp((elapsedSeconds - mole.appearsAt) / 0.16, 0, 1);
  const retreat = mole.retreatAt === null
    ? 1
    : 1 - clamp((elapsedSeconds - mole.resultAt) / (mole.result === "hit" ? 0.42 : 0.38), 0, 1);
  const squash = mole.result === "hit"
    ? Math.sin(clamp((elapsedSeconds - mole.resultAt) / 0.16, 0, 1) * Math.PI)
    : 0;
  const scaleY = 1 - squash * 0.42;
  const centerY = (holeY + height * 0.006 - height * 0.135 * rise * retreat);

  context.save();
  context.translate(x, centerY + height * 0.08 * (1 - rise * retreat));
  context.scale(1 + squash * 0.12, scaleY);
  context.beginPath();
  context.ellipse(0, 0, height * 0.081, height * 0.095, 0, Math.PI, Math.PI * 2);
  context.fillStyle = "#8b6044";
  context.fill();
  context.beginPath();
  context.ellipse(-height * 0.052, -height * 0.071, height * 0.026, height * 0.031, -0.2, 0, Math.PI * 2);
  context.ellipse(height * 0.052, -height * 0.071, height * 0.026, height * 0.031, 0.2, 0, Math.PI * 2);
  context.fillStyle = "#a87956";
  context.fill();
  context.beginPath();
  context.ellipse(-height * 0.027, -height * 0.016, height * 0.009, height * 0.013, 0, 0, Math.PI * 2);
  context.ellipse(height * 0.027, -height * 0.016, height * 0.009, height * 0.013, 0, 0, Math.PI * 2);
  context.fillStyle = "#1c1917";
  context.fill();
  context.beginPath();
  context.ellipse(0, height * 0.012, height * 0.017, height * 0.012, 0, 0, Math.PI * 2);
  context.fillStyle = "#e99479";
  context.fill();
  context.restore();

  if (mole.result === null) {
    const remaining = clamp((mole.deadline - elapsedSeconds) / (mole.deadline - mole.appearsAt), 0, 1);
    context.beginPath();
    context.arc(x, holeY - height * 0.07, height * 0.105, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remaining);
    context.lineWidth = Math.max(3, height * 0.009);
    context.strokeStyle = remaining < 0.3 ? "#ff9b67" : "#f6e5ad";
    context.stroke();
  }
}

function drawMallet(context, mallet, index, height, elapsedSeconds) {
  const hand = mallet.hand;
  const elbow = mallet.elbow;
  const angle = elbow ? Math.atan2(hand.y - elbow.y, hand.x - elbow.x) : 0;
  const recoilProgress = mallet.strikeAt === null
    ? 1
    : clamp((elapsedSeconds - mallet.strikeAt) / 0.3, 0, 1);
  const recoil = Math.sin(recoilProgress * Math.PI) * (index === 0 ? -0.48 : 0.48);
  const x = hand.x * height;
  const y = hand.y * height;

  context.save();
  context.translate(x, y);
  context.rotate(angle + recoil);
  context.lineCap = "round";
  context.strokeStyle = "#40291d";
  context.lineWidth = height * 0.018;
  context.beginPath();
  context.moveTo(-height * 0.025, 0);
  context.lineTo(height * 0.104, 0);
  context.stroke();
  context.fillStyle = index === 0 ? "#f5d276" : "#f2a17a";
  context.fillRect(height * 0.071, -height * 0.032, height * 0.066, height * 0.064);
  context.strokeStyle = "#fff1c4";
  context.lineWidth = height * 0.006;
  context.strokeRect(height * 0.071, -height * 0.032, height * 0.066, height * 0.064);
  context.restore();
}
