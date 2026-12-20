import { CHART, MOVES, TRACK, getMove } from "./chart.js";

const CONFIDENCE = 0.35;
const PERFECT_SIMILARITY = 0.86;
const PERFECT_POINTS = 100;
const GOOD_POINTS = 60;

const THEMES = {
  forest: { wash: "rgba(12, 28, 23, 0.58)", glow: "#a9df70", accent: "#d8ff87" },
  midnight: { wash: "rgba(12, 18, 35, 0.6)", glow: "#94b6f3", accent: "#b8d5ff" },
  sunset: { wash: "rgba(43, 22, 30, 0.58)", glow: "#ffc276", accent: "#ffe0a2" }
};

const DIFFICULTIES = {
  easy: { windowSeconds: 0.52, perfectSeconds: 0.18, thresholdOffset: -0.04 },
  normal: { windowSeconds: 0.42, perfectSeconds: 0.13, thresholdOffset: 0 },
  hard: { windowSeconds: 0.34, perfectSeconds: 0.1, thresholdOffset: 0.04 }
};

const SEGMENTS = [
  ["head", "leftShoulder"], ["head", "rightShoulder"],
  ["leftShoulder", "rightShoulder"],
  ["leftShoulder", "leftElbow"], ["leftElbow", "leftHand"],
  ["rightShoulder", "rightElbow"], ["rightElbow", "rightHand"],
  ["leftShoulder", "leftHip"], ["rightShoulder", "rightHip"],
  ["leftHip", "rightHip"], ["leftHip", "leftKnee"], ["leftKnee", "leftFoot"],
  ["rightHip", "rightKnee"], ["rightKnee", "rightFoot"]
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function usablePoint(point) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
    (!Number.isFinite(point.confidence) || point.confidence >= CONFIDENCE);
}

function getBodyGeometry(joints) {
  const leftShoulder = joints?.leftShoulder;
  const rightShoulder = joints?.rightShoulder;
  const leftHip = joints?.leftHip;
  const rightHip = joints?.rightHip;
  if ([leftShoulder, rightShoulder, leftHip, rightHip].some(point => !usablePoint(point))) {
    return null;
  }

  const shoulderSpan = Math.abs(rightShoulder.x - leftShoulder.x);
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipY = (leftHip.y + rightHip.y) / 2;
  const torsoHeight = Math.abs(hipY - shoulderY);
  if (shoulderSpan < 0.035 || torsoHeight < 0.07) return null;

  return {
    centerX: (leftShoulder.x + rightShoulder.x) / 2,
    centerY: shoulderY,
    shoulderSpan,
    torsoHeight
  };
}

function calibratedGeometry(calibration) {
  return calibration?.joints ? getBodyGeometry(calibration.joints) : null;
}

export function scorePoseSimilarity(motion, move, calibration = null) {
  const joints = motion?.joints;
  const currentGeometry = getBodyGeometry(joints);
  const referenceGeometry = calibratedGeometry(calibration) ?? currentGeometry;
  if (!currentGeometry || !referenceGeometry || !move?.targets) return null;

  let weightedError = 0;
  let totalWeight = 0;
  for (const [name, [targetX, targetY, weight = 1]] of Object.entries(move.targets)) {
    const point = joints[name];
    if (!usablePoint(point)) return null;
    const confidenceWeight = Number.isFinite(point.confidence)
      ? 0.5 + point.confidence * 0.5
      : 1;
    const landmarkWeight = weight * confidenceWeight;
    const dx = (point.x - currentGeometry.centerX) / referenceGeometry.shoulderSpan - targetX;
    const dy = (point.y - currentGeometry.centerY) / referenceGeometry.torsoHeight - targetY;
    weightedError += landmarkWeight * (dx * dx + dy * dy);
    totalWeight += landmarkWeight;
  }

  if (!totalWeight) return null;
  return Math.exp(-1.25 * Math.sqrt(weightedError / totalWeight));
}

export function gradeBeat({ offsetSeconds, similarity, threshold, windowSeconds, perfectSeconds }) {
  if (!Number.isFinite(offsetSeconds) || !Number.isFinite(similarity) ||
      Math.abs(offsetSeconds) > windowSeconds || similarity < threshold) {
    return null;
  }
  return Math.abs(offsetSeconds) <= perfectSeconds && similarity >= PERFECT_SIMILARITY
    ? "Perfect"
    : "Good";
}

export function scoreForBeat(grade, combo) {
  if (grade !== "Perfect" && grade !== "Good") return 0;
  const base = grade === "Perfect" ? PERFECT_POINTS : GOOD_POINTS;
  return base + Math.max(0, combo - 1) * 5;
}

export function finalGrade(results) {
  const weightedHits = results.reduce((sum, result) => {
    if (result.grade === "Perfect") return sum + 1;
    if (result.grade === "Good") return sum + 0.7;
    return sum;
  }, 0);
  const accuracy = results.length ? weightedHits / results.length : 0;
  return accuracy >= 0.92 ? "S" :
    accuracy >= 0.78 ? "A" :
      accuracy >= 0.62 ? "B" :
        accuracy >= 0.42 ? "C" : "D";
}

function note(context, frequency, startAt, duration, {
  type = "sine",
  volume = 0.04,
  endFrequency = null
} = {}) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  if (endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startAt + duration);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.01);
}

function scheduleOriginalTrack(context, startAt) {
  const beatSeconds = 60 / TRACK.tempoBpm;
  const roots = [146.83, 110, 98, 123.47];
  const melody = [587.33, 698.46, 880, 1046.5, 880, 698.46, 659.25, 493.88];

  for (let beat = 0; beat < TRACK.durationSeconds / beatSeconds; beat++) {
    const when = startAt + beat * beatSeconds;
    const beatInBar = beat % 4;
    const bar = Math.floor(beat / 4);
    const root = roots[Math.floor(bar / 4) % roots.length];
    const melodyFrequency = melody[(beat + Math.floor(bar / 4)) % melody.length];

    note(context, root, when, 0.32, { type: "triangle", volume: 0.035 });
    note(context, melodyFrequency, when, 0.19, { type: "square", volume: 0.012 });
    note(context, 6800, when + beatSeconds / 2, 0.035, { type: "triangle", volume: 0.006 });
    if (beatInBar === 0 || beatInBar === 2) {
      note(context, 145, when, 0.19, { endFrequency: 48, volume: 0.11 });
    } else {
      note(context, 210, when, 0.11, { type: "triangle", endFrequency: 135, volume: 0.035 });
    }
  }
}

function startAudio(settings, onReady) {
  if (settings.soundEnabled === false) return null;
  const AudioContextConstructor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (typeof AudioContextConstructor !== "function") return null;
  const context = new AudioContextConstructor();
  context.resume().then(() => onReady(context)).catch(error => {
    console.error("Let's Go Dancey audio could not start.", error);
  });
  return context;
}

function playFeedback(context, grade) {
  if (!context || context.state !== "running") return;
  const now = context.currentTime + 0.025;
  if (grade === "Perfect") {
    note(context, 987.77, now, 0.16, { type: "triangle", volume: 0.045 });
    note(context, 1318.51, now + 0.055, 0.2, { type: "triangle", volume: 0.035 });
  } else {
    note(context, 659.25, now, 0.19, { type: "triangle", volume: 0.035 });
  }
}

function expectedSkeleton(move) {
  const points = {
    head: [0, -0.3],
    leftShoulder: [-0.5, 0],
    rightShoulder: [0.5, 0],
    leftElbow: [-1.05, 0.6],
    rightElbow: [1.05, 0.6],
    leftHand: [-1.5, 1.3],
    rightHand: [1.5, 1.3],
    leftHip: [-0.55, 1],
    rightHip: [0.55, 1],
    leftKnee: [-0.6, 2.1],
    rightKnee: [0.6, 2.1],
    leftFoot: [-0.65, 3.2],
    rightFoot: [0.65, 3.2]
  };
  for (const [name, [x, y]] of Object.entries(move.targets)) points[name] = [x, y];
  return points;
}

function drawPoseIcon(context, move, centerX, centerY, height, color, faded = false) {
  const points = expectedSkeleton(move);
  const scale = height * 0.072;
  const toCanvas = ([x, y]) => ({ x: centerX + x * scale, y: centerY + y * scale });
  context.save();
  context.globalAlpha = faded ? 0.58 : 1;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = Math.max(2, height * 0.006);
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const [fromName, toName] of SEGMENTS) {
    const from = toCanvas(points[fromName]);
    const to = toCanvas(points[toName]);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  const head = toCanvas(points.head);
  context.beginPath();
  context.arc(head.x, head.y - scale * 0.12, scale * 0.18, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function bestPose(motion, calibration) {
  let best = null;
  for (const move of MOVES) {
    const similarity = scorePoseSimilarity(motion, move, calibration);
    if (similarity !== null && (!best || similarity > best.similarity)) {
      best = { moveId: move.id, similarity };
    }
  }
  return best;
}

function anatomicalMotion(motion, handedness) {
  if (handedness !== "left" || !motion?.joints) return motion;
  const joints = { ...motion.joints };
  [joints.leftHand, joints.rightHand] = [joints.rightHand, joints.leftHand];
  return { ...motion, joints };
}

export function createGame({ player, session, settings = {}, options = {} }) {
  const difficulty = DIFFICULTIES[options.difficulty] ?? DIFFICULTIES.normal;
  const theme = THEMES[options.backgroundTheme] ??
    THEMES[settings.backgroundTheme] ?? THEMES.forest;
  const calibration = player?.calibration;
  const results = [];
  let nextEventIndex = 0;
  let combo = 0;
  let bestCombo = 0;
  let latestResult = null;
  let disposed = false;
  let audioContext = null;

  audioContext = startAudio(settings, context => {
    if (!disposed) scheduleOriginalTrack(context, context.currentTime + 0.12);
  });

  function resolveEvent(event, grade, elapsedSeconds) {
    event.grade = grade;
    event.resolvedAt = elapsedSeconds;
    results.push(event);
    if (grade === "Miss") {
      combo = 0;
      latestResult = { grade, moveId: event.moveId, at: elapsedSeconds };
      return;
    }

    combo += 1;
    bestCombo = Math.max(bestCombo, combo);
    session.addScore(scoreForBeat(grade, combo));
    latestResult = { grade, moveId: event.moveId, at: elapsedSeconds };
    playFeedback(audioContext, grade);
  }

  function updateChart(motion, elapsedSeconds) {
    while (nextEventIndex < CHART.length) {
      const event = CHART[nextEventIndex];
      if (elapsedSeconds > event.atSeconds + difficulty.windowSeconds) {
        resolveEvent(event, "Miss", elapsedSeconds);
        nextEventIndex += 1;
        continue;
      }
      if (elapsedSeconds < event.atSeconds - difficulty.windowSeconds) break;

      const pose = bestPose(motion, calibration);
      const move = getMove(event.moveId);
      const grade = pose?.moveId === event.moveId
        ? gradeBeat({
            offsetSeconds: elapsedSeconds - event.atSeconds,
            similarity: pose.similarity,
            threshold: clamp(move.threshold + difficulty.thresholdOffset, 0.5, 0.9),
            windowSeconds: difficulty.windowSeconds,
            perfectSeconds: difficulty.perfectSeconds
          })
        : null;
      if (grade) {
        resolveEvent(event, grade, elapsedSeconds);
        nextEventIndex += 1;
      }
      break;
    }
  }

  return {
    update({ motion, elapsedSeconds }) {
      if (disposed) return;
      updateChart(anatomicalMotion(motion, player?.handedness), elapsedSeconds);
    },

    render(context, { width, height, elapsedSeconds = 0, timeRemaining = 0 }) {
      if (disposed) return;
      const unit = Math.min(width, height);
      const songFinished = elapsedSeconds >= TRACK.durationSeconds;
      const currentEvent = CHART.slice(nextEventIndex).find(event =>
        event.atSeconds - elapsedSeconds <= 3.2
      );
      context.fillStyle = theme.wash;
      context.fillRect(0, 0, width, height);

      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#fff6dc";
      context.font = `900 ${Math.round(unit * 0.047)}px system-ui, sans-serif`;
      context.fillText(TRACK.title.toUpperCase(), width * 0.5, height * 0.075);
      context.fillStyle = "#ffffffb8";
      context.font = `600 ${Math.round(unit * 0.018)}px system-ui, sans-serif`;
      context.fillText("LET'S GO DANCEY  ·  120 BPM", width * 0.5, height * 0.12);
      context.textAlign = "right";
      context.fillStyle = theme.accent;
      context.font = `800 ${Math.round(unit * 0.023)}px system-ui, sans-serif`;
      context.fillText(`COMBO  x${combo}`, width * 0.94, height * 0.075);
      context.fillStyle = "#ffffffc9";
      context.font = `650 ${Math.round(unit * 0.019)}px system-ui, sans-serif`;
      context.fillText(`${Math.ceil(timeRemaining)}s`, width * 0.94, height * 0.12);

      const boardLeft = width * 0.3;
      const boardRight = width * 0.7;
      const boardTop = height * 0.24;
      const hitY = height * 0.78;
      const boardHeight = hitY - boardTop;
      context.fillStyle = "#ffffff0d";
      context.fillRect(boardLeft, boardTop, boardRight - boardLeft, boardHeight);
      context.strokeStyle = `${theme.glow}65`;
      context.lineWidth = Math.max(2, unit * 0.004);
      context.beginPath();
      context.moveTo(boardLeft, hitY);
      context.lineTo(boardRight, hitY);
      context.stroke();
      context.fillStyle = "#ffffff9c";
      context.font = `700 ${Math.round(unit * 0.015)}px system-ui, sans-serif`;
      context.fillText("HIT ON THE LINE", width * 0.5, hitY + height * 0.05);

      for (let index = Math.max(0, nextEventIndex - 2); index < CHART.length; index++) {
        const event = CHART[index];
        const secondsUntil = event.atSeconds - elapsedSeconds;
        if (secondsUntil < -1.35 || secondsUntil > 3.2) continue;
        const move = getMove(event.moveId);
        const y = hitY - (secondsUntil / 3.2) * boardHeight;
        const upcoming = index === nextEventIndex;
        const color = upcoming ? theme.accent : "#c7d2cb";
        context.fillStyle = upcoming ? "#ffffff1f" : "#ffffff0c";
        context.beginPath();
        context.roundRect(width * 0.34, y - height * 0.062, width * 0.32, height * 0.124, unit * 0.012);
        context.fill();
        drawPoseIcon(context, move, width * 0.43, y, height, color, !upcoming);
        context.textAlign = "left";
        context.fillStyle = color;
        context.font = `800 ${Math.round(unit * 0.021)}px system-ui, sans-serif`;
        context.fillText(move.label, width * 0.49, y - height * 0.012);
        context.fillStyle = "#ffffffc4";
        context.font = `600 ${Math.round(unit * 0.014)}px system-ui, sans-serif`;
        context.fillText(move.cue, width * 0.49, y + height * 0.027);
      }

      context.textAlign = "center";
      context.fillStyle = latestResult?.grade === "Miss" ? "#ff9f91" : theme.accent;
      context.font = `900 ${Math.round(unit * 0.03)}px system-ui, sans-serif`;
      if (latestResult && elapsedSeconds - latestResult.at < 0.85) {
        context.fillText(latestResult.grade.toUpperCase(), width * 0.5, height * 0.9);
      } else if (currentEvent) {
        const move = getMove(currentEvent.moveId);
        context.fillStyle = "#ffffffb8";
        context.font = `650 ${Math.round(unit * 0.017)}px system-ui, sans-serif`;
        context.fillText(move.cue, width * 0.5, height * 0.9);
      } else if (!calibration?.joints) {
        context.fillStyle = "#ffe4a8";
        context.font = `700 ${Math.round(unit * 0.017)}px system-ui, sans-serif`;
        context.fillText("CALIBRATE FOR A MORE PERSONAL FIT", width * 0.5, height * 0.9);
      }

      if (songFinished) {
        const grade = finalGrade(results);
        context.fillStyle = "rgba(7, 13, 19, 0.82)";
        context.fillRect(width * 0.2, height * 0.29, width * 0.6, height * 0.4);
        context.fillStyle = "#fff6dc";
        context.font = `900 ${Math.round(unit * 0.033)}px system-ui, sans-serif`;
        context.fillText("SONG COMPLETE", width * 0.5, height * 0.37);
        context.fillStyle = theme.accent;
        context.font = `900 ${Math.round(unit * 0.11)}px system-ui, sans-serif`;
        context.fillText(grade, width * 0.5, height * 0.51);
        context.fillStyle = "#ffffffd6";
        context.font = `700 ${Math.round(unit * 0.022)}px system-ui, sans-serif`;
        context.fillText(`${results.filter(result => result.grade === "Perfect").length} PERFECT  ·  ${results.filter(result => result.grade === "Good").length} GOOD  ·  ${results.filter(result => result.grade === "Miss").length} MISS`, width * 0.5, height * 0.61);
        context.fillText(`BEST COMBO  x${bestCombo}`, width * 0.5, height * 0.66);
      }

    },

    dispose() {
      disposed = true;
      if (audioContext) {
        audioContext.close().catch(error => {
          console.error("Let's Go Dancey audio context could not close.", error);
        });
        audioContext = null;
      }
    }
  };
}
