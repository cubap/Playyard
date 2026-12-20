function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared
  ));
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function toGamePoint(joint, aspectRatio) {
  if (!joint || joint.confidence < 0.35) return null;
  return { x: joint.x * aspectRatio, y: joint.y };
}

export function createGame({ session, options = {} }) {
  let fruits = [];
  let trails = [[], []];
  let previousHands = [null, null];
  let lastMotionTimestamp = -1;
  let spawnElapsed = 0;
  let fruitId = 0;
  const difficulty = {
    easy: { spawnInterval: 0.9, speedScale: 0.85 },
    normal: { spawnInterval: 0.72, speedScale: 1 },
    hard: { spawnInterval: 0.56, speedScale: 1.2 }
  }[options.difficulty] ?? { spawnInterval: 0.72, speedScale: 1 };

  function launchFruit(aspectRatio) {
    fruits.push({
      id: ++fruitId,
      x: (0.18 + Math.random() * 0.64) * aspectRatio,
      y: 1.08,
      radius: 0.052,
      vx: (Math.random() > 0.5 ? 1 : -1) * (0.12 + Math.random() * 0.1),
      vy: -(0.9 + Math.random() * 0.24) * difficulty.speedScale,
      color: ["#ff715b", "#ffd05a", "#a9df70", "#c77cf1"][Math.floor(Math.random() * 4)],
      slicedAt: null
    });
  }

  function updateHands(motion, aspectRatio, elapsedSeconds) {
    if (!motion || motion.timestamp === lastMotionTimestamp) return;
    lastMotionTimestamp = motion.timestamp;

    for (let hand = 0; hand < 2; hand++) {
      const joint = motion.joints[hand === 0 ? "leftHand" : "rightHand"];
      const current = toGamePoint(joint, aspectRatio);
      if (!current) {
        previousHands[hand] = null;
        continue;
      }

      trails[hand].push({ ...current, at: motion.timestamp });
      trails[hand] = trails[hand].filter(point => motion.timestamp - point.at < 190);
      const previous = previousHands[hand];
      if (previous) {
        for (const fruit of fruits) {
          if (fruit.slicedAt === null &&
              distanceToSegment(fruit, previous, current) < fruit.radius + 0.025) {
            fruit.slicedAt = elapsedSeconds;
            session.addScore(10);
          }
        }
      }
      previousHands[hand] = current;
    }
  }

  return {
    update({ motion, deltaSeconds, elapsedSeconds, width, height }) {
      const dt = Math.min(deltaSeconds, 0.05);
      const aspectRatio = width / height;
      updateHands(motion, aspectRatio, elapsedSeconds);
      spawnElapsed += dt;
      if (spawnElapsed >= difficulty.spawnInterval) {
        launchFruit(aspectRatio);
        spawnElapsed = 0;
      }

      for (const fruit of fruits) {
        fruit.x += fruit.vx * dt;
        fruit.y += fruit.vy * dt;
        fruit.vy += 1.5 * dt;
      }
      fruits = fruits.filter(fruit =>
        (fruit.slicedAt === null || elapsedSeconds - fruit.slicedAt < 0.18) &&
        fruit.y < 1.2
      );
    },

    render(context, { width, height }) {
      for (const fruit of fruits) {
        const x = fruit.x * height;
        const y = fruit.y * height;
        const radius = fruit.radius * height;
        if (fruit.slicedAt !== null) {
          context.strokeStyle = "#f4ffd8";
          context.lineWidth = 8;
          context.beginPath();
          context.moveTo(x - radius, y - radius * 0.75);
          context.lineTo(x + radius, y + radius * 0.75);
          context.stroke();
          continue;
        }

        context.save();
        context.translate(x, y);
        context.rotate(fruit.vx * 0.35);
        context.beginPath();
        context.ellipse(0, 0, radius * 0.8, radius, 0, 0, Math.PI * 2);
        context.fillStyle = fruit.color;
        context.fill();
        context.beginPath();
        context.ellipse(-radius * 0.2, -radius * 0.15, radius * 0.18, radius * 0.4, -0.4, 0, Math.PI * 2);
        context.fillStyle = "#ffffff66";
        context.fill();
        context.beginPath();
        context.ellipse(1, -radius - 6, 8, 4, -0.4, 0, Math.PI * 2);
        context.fillStyle = "#9cdf67";
        context.fill();
        context.restore();
      }

      for (const trail of trails) {
        if (trail.length < 2) continue;
        context.beginPath();
        context.moveTo(trail[0].x * height, trail[0].y * height);
        for (const point of trail.slice(1)) context.lineTo(point.x * height, point.y * height);
        context.strokeStyle = "#ffffffd9";
        context.lineWidth = 8;
        context.lineCap = "round";
        context.shadowColor = "#c6f36b";
        context.shadowBlur = 17;
        context.stroke();
        context.shadowBlur = 0;
      }
    },

    dispose() {
      fruits = [];
      trails = [[], []];
      previousHands = [null, null];
    }
  };
}
