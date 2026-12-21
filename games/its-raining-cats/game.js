import { drawArticulatedCat, drawParachuteCanopy, getUnifiedInkWidth } from "./catArt.js";

const TARGET_CATS = 25;
const STARTING_LIVES = 5;
const CAT_RADIUS = 0.045;
const HAND_CONFIDENCE = 0.35;
const PARACHUTE_OPEN_SECONDS = 0.38;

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

// Vendored art (from its-raining-cats.netlify.app): breed pool and chute palette.
const CAT_BREEDS = [
  "daisy", "clover", "honeybee", "pippin", "tabby", "tuxedo",
  "calico", "mochi", "boba", "berry", "pancake", "peaches"
];
const CHUTE_SPRITES = [
  "parachute-coral", "parachute-sky", "parachute-rainbow", "parachute-cotton-candy",
  "parachute-mint-chip", "parachute-lavender", "parachute-sunset", "parachute-berry-jam",
  "parachute-lemonade", "parachute-ocean", "parachute-forest", "parachute-sakura",
  "parachute-creamsicle", "parachute-royal", "parachute-midnight", "parachute-bubblegum",
  "parachute-gold"
];
const BACKGROUND_FILES = {
  forest: "bg-grassland.jpg",
  midnight: "bg-cosmic.jpg",
  sunset: "bg-beach.jpg"
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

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
  const themeKey = THEMES[options.backgroundTheme] ? options.backgroundTheme : "forest";
  const theme = THEMES[themeKey];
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

  // Photo backdrop, loaded lazily and only where a browser Image exists.
  let bgImage = null;
  let bgTried = false;
  function ensureBackground() {
    if (bgTried) return;
    bgTried = true;
    if (typeof Image === "undefined") return;
    const file = BACKGROUND_FILES[themeKey];
    if (!file) return;
    const image = new Image();
    image.onload = () => { bgImage = image; };
    image.src = new URL(`./assets/${file}`, import.meta.url).href;
  }
  ensureBackground();

  function drawBackgroundImage(context, width, height) {
    if (!bgImage || !bgImage.complete || !bgImage.naturalWidth || !bgImage.naturalHeight) return false;
    const scale = Math.max(width / bgImage.naturalWidth, height / bgImage.naturalHeight);
    const dw = bgImage.naturalWidth * scale;
    const dh = bgImage.naturalHeight * scale;
    context.drawImage(bgImage, (width - dw) / 2, height - dh, dw, dh);
    return true;
  }

  function finish() {
    if (ended) return;
    ended = true;
    session.endGame();
  }

  function spawnCat(aspectRatio, elapsedSeconds) {
    if (cats.filter(cat => cat.state === "falling").length >= 6) return;
    const spinDir = Math.random() < 0.5 ? -1 : 1;
    cats.push({
      id: ++nextCatId,
      x: (0.12 + Math.random() * 0.76) * aspectRatio,
      y: 0.06,
      vx: 0,
      vy: difficulty.fallSpeed,
      state: "falling",
      breed: CAT_BREEDS[Math.floor(Math.random() * CAT_BREEDS.length)],
      chuteSprite: null,
      angle: (Math.random() - 0.5) * 0.6,
      angularVel: spinDir * (1.2 + Math.random() * 1.8),
      flailPhase: Math.random() * Math.PI * 2,
      yaw: 0,
      rightingProgress: 0,
      chuteOpenT: 0,
      chuteOpenAnim: 0,
      canopySquash: 0,
      chuteSwayPhase: Math.random() * Math.PI * 2,
      chuteSwing: 0,
      bornAt: elapsedSeconds
    });
  }

  function spawnPopBurst(cat) {
    const colors = ["#FFF4A3", "#FFFFFF", "#FF9BB3"];
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
      const speed = 0.22 + Math.random() * 0.3;
      particles.push({
        x: cat.x,
        y: cat.y - CAT_RADIUS * 0.4,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.1,
        life: 0.5 + Math.random() * 0.2,
        age: 0,
        color: colors[i % colors.length],
        size: 3.5 + Math.random() * 3
      });
    }
  }

  // A successful swing pops the cat's chute: the rescue is scored here, and the
  // cat then floats up and off the top of the screen.
  function popParachute(cat, elapsedSeconds, swingVx) {
    if (cat.state !== "falling") return;
    cat.state = "parachuting";
    cat.chuteSprite = CHUTE_SPRITES[Math.floor(Math.random() * CHUTE_SPRITES.length)];
    cat.chuteOpenT = 0;
    cat.chuteOpenAnim = 0;
    cat.canopySquash = 0.4;
    cat.rightingProgress = 1;
    cat.vy = -0.28;
    cat.vx = clamp(swingVx * 0.06, -0.25, 0.25);
    cat.chuteSwing = 0;
    cat.launchedAt = elapsedSeconds;
    savedCats += 1;
    streak += 1;
    session.addScore(10 * Math.min(streak, 5));
    spawnPopBurst(cat);
    if (savedCats >= TARGET_CATS) finish();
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
              popParachute(cat, elapsedSeconds, (current.x - previous.x) / motionDelta);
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

  function drawVectorScenery(context, width, height) {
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
  }

  function drawParachute(context, cat, height) {
    const x = cat.x * height;
    const y = cat.y * height;
    const radius = CAT_RADIUS * height;
    const openScale = Math.max(0.02, cat.chuteOpenAnim);
    const inkW = getUnifiedInkWidth(radius);

    const swayOffset = Math.sin(cat.chuteSwing) * radius * 0.45;
    const canopyX = x + swayOffset;
    const canopyY = y - radius * 1.48 * Math.max(0.4, openScale);

    // Suspension lines from the canopy rim down to the cat's harness.
    context.save();
    context.strokeStyle = "#3B2118";
    context.lineWidth = Math.max(1.6, inkW * 0.85);
    context.lineCap = "round";
    const canopyHalfW = radius * 1.12 * openScale;
    const rimY = canopyY + radius * 0.3 * openScale;
    const attachY = y - radius * 0.05;
    for (const frac of [-0.82, -0.34, 0.34, 0.82]) {
      context.beginPath();
      context.moveTo(canopyX + canopyHalfW * frac, rimY);
      context.lineTo(x + radius * 0.42 * Math.sign(frac), attachY);
      context.stroke();
    }

    // Canopy, popped open with a springy billow.
    context.translate(canopyX, canopyY);
    context.rotate(cat.chuteSwing * 0.45);
    const squash = cat.canopySquash;
    context.scale(
      Math.max(0.02, openScale * (1 + squash * 0.3)),
      Math.max(0.02, openScale * (1 - squash * 0.3))
    );
    drawParachuteCanopy(context, { spriteKey: cat.chuteSprite, radius, inkW });
    context.restore();
  }

  function drawCat(context, cat, height, elapsedSeconds) {
    const x = cat.x * height;
    const y = cat.y * height;
    const radius = CAT_RADIUS * height;

    if (cat.state === "parachuting") drawParachute(context, cat, height);

    context.save();
    context.translate(x, y);
    context.rotate(cat.angle);
    if (cat.state === "parachuting") {
      drawArticulatedCat(context, {
        breedId: cat.breed,
        radius,
        mode: "parachuting",
        yaw: cat.yaw,
        nowSec: elapsedSeconds,
        catSeed: cat.id
      });
    } else {
      drawArticulatedCat(context, {
        breedId: cat.breed,
        radius,
        mode: "falling",
        flailPhase: cat.flailPhase,
        rightingProgress: cat.rightingProgress,
        yaw: cat.yaw,
        nowSec: elapsedSeconds,
        catSeed: cat.id
      });
    }
    context.restore();
  }

  return {
    update({ motion, deltaSeconds, elapsedSeconds, width, height }) {
      if (disposed || ended) return;
      const dt = clamp(deltaSeconds, 0, 0.05);
      const aspectRatio = width / height;

      for (const cat of cats) {
        if (cat.state === "falling") {
          cat.vy += 0.025 * dt;
          cat.y += cat.vy * dt;
          cat.x += cat.vx * dt;
          cat.angle += cat.angularVel * dt;
          cat.flailPhase += dt * (10 + Math.min(12, cat.vy * 40));
          cat.yaw = Math.sin(cat.flailPhase * 0.3 + cat.id * 1.7) * 0.35;
        } else {
          // Parachuting: canopy springs open, then the cat floats up to safety.
          cat.chuteOpenT = Math.min(1, cat.chuteOpenT + dt / PARACHUTE_OPEN_SECONDS);
          cat.chuteOpenAnim = easeOutBack(cat.chuteOpenT);
          cat.vy += (-0.55 - cat.vy) * Math.min(1, dt * 2.8);
          cat.chuteSwayPhase += dt * 2.2;
          const swayVx = Math.sin(cat.chuteSwayPhase) * 0.05;
          cat.vx += (swayVx - cat.vx) * Math.min(1, dt * 1.9);
          cat.x += cat.vx * dt;
          cat.y += cat.vy * dt;
          const desiredSwing = clamp(-cat.vx * 7, -0.42, 0.42);
          cat.chuteSwing += (desiredSwing - cat.chuteSwing) * Math.min(1, dt * 7);
          cat.angle = cat.angle * Math.pow(0.05, dt * 5) + cat.chuteSwing * 0.35;
          cat.canopySquash = Math.max(0, cat.canopySquash - dt * 3);
          cat.yaw += (clamp(cat.vx * 6, -0.7, 0.7) - cat.yaw) * Math.min(1, dt * 4.5);
        }
      }
      checkSwings(motion, elapsedSeconds, aspectRatio);
      updateParticles(dt);

      for (let index = cats.length - 1; index >= 0; index--) {
        const cat = cats[index];
        if (cat.state === "parachuting") {
          if (cat.y < 0.04) cats.splice(index, 1); // escaped; scored at the pop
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

      if (!drawBackgroundImage(context, width, height)) {
        drawVectorScenery(context, width, height);
      }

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
      context.fillText("SWING UNDER A CAT TO POP ITS CHUTE", width / 2, height * 0.965);
    },

    dispose() {
      disposed = true;
      cats.length = 0;
      particles.length = 0;
      trails[0].length = 0;
      trails[1].length = 0;
      bgImage = null;
    }
  };
}