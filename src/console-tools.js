const CALIBRATION_JOINTS = [
  "head",
  "leftShoulder",
  "rightShoulder",
  "leftElbow",
  "rightElbow",
  "leftHand",
  "rightHand",
  "leftHip",
  "rightHip",
  "leftKnee",
  "rightKnee",
  "leftFoot",
  "rightFoot"
];

export function getFramingStatus(motion, framing) {
  if (!motion) {
    return { ready: false, message: "Start the camera and stand in view." };
  }

  const missing = framing.joints.filter(name => {
    const joint = motion.joints?.[name];
    return !joint || joint.confidence < 0.45;
  });
  if (missing.length) {
    return {
      ready: false,
      message: `Move back until your ${framing.label} are visible.`
    };
  }

  const joints = framing.joints.map(name => motion.joints[name]);
  const xs = joints.map(joint => joint.x);
  const ys = joints.map(joint => joint.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);

  if (width > 0.92 || height > 0.94) {
    return { ready: false, message: "You are too close. Step back a little." };
  }
  if (height < (framing.minHeight ?? (framing.fullBody ? 0.24 : 0.16))) {
    return { ready: false, message: "You are too far away. Step closer." };
  }
  if (motion.joints.head && motion.joints.head.y > 0.22) {
    return { ready: false, message: "Move up in the frame so your head is visible." };
  }
  return { ready: true, message: "Framing looks good." };
}

export class CalibrationSession {
  constructor(durationMs = 2500) {
    this.durationMs = durationMs;
    this.startedAt = null;
    this.previous = null;
    this.samples = [];
  }

  update(motion) {
    const timestamp = motion?.timestamp;
    const joints = motion?.joints;
    const completePose = joints && CALIBRATION_JOINTS.every(name =>
      joints[name] && joints[name].confidence >= 0.5
    );

    if (!completePose) {
      this.reset();
      return { complete: false, progress: 0, message: "Show your full body to the camera." };
    }

    if (!Number.isFinite(timestamp)) {
      this.reset();
      return { complete: false, progress: 0, message: "Waiting for a stable camera frame." };
    }

    const hasMoved = this.previous && (
      timestamp - this.previous.timestamp > 500 ||
      CALIBRATION_JOINTS.some(name =>
        Math.hypot(
            joints[name].x - this.previous.joints[name].x,
            joints[name].y - this.previous.joints[name].y
        ) > 0.08
      )
    );
    const hasDrifted = this.samples.length > 0 && CALIBRATION_JOINTS.some(name =>
      Math.hypot(
        joints[name].x - this.samples[0][name].x,
        joints[name].y - this.samples[0][name].y
      ) > 0.06
    );
    if (hasMoved || hasDrifted) {
      this.reset();
    }

    this.startedAt ??= timestamp;
    this.previous = { timestamp, joints };
    this.samples.push(joints);
    const elapsed = timestamp - this.startedAt;
    if (elapsed < this.durationMs) {
      return {
        complete: false,
        progress: Math.max(0, Math.min(1, elapsed / this.durationMs)),
        message: "Hold still while we measure your neutral pose."
      };
    }

    const baseline = Object.fromEntries(CALIBRATION_JOINTS.map(name => {
      const points = this.samples.map(sample => sample[name]);
      return [name, {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length
      }];
    }));
    return { complete: true, progress: 1, baseline, message: "Calibration saved." };
  }

  reset() {
    this.startedAt = null;
    this.previous = null;
    this.samples = [];
  }
}

export class DwellNavigator {
  constructor(dwellMs = 1000) {
    this.dwellMs = dwellMs;
    this.target = null;
    this.elapsedMs = 0;
    this.activatedTarget = null;
  }

  update(target, deltaSeconds) {
    if (!target) {
      this.target = null;
      this.elapsedMs = 0;
      this.activatedTarget = null;
      return { progress: 0, activate: false };
    }
    if (target !== this.target) {
      this.target = target;
      this.elapsedMs = 0;
    } else {
      this.elapsedMs += Math.max(0, deltaSeconds) * 1000;
    }

    const activate = this.elapsedMs >= this.dwellMs && this.activatedTarget !== target;
    if (activate) this.activatedTarget = target;
    return {
      progress: Math.min(1, this.elapsedMs / this.dwellMs),
      activate
    };
  }
}
