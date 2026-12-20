const HIP_JOINTS = ["leftHip", "rightHip"];
const MIN_CONFIDENCE = 0.45;

function midpointY(joints) {
  const hips = HIP_JOINTS.map(name => joints?.[name]);
  if (hips.some(hip => !hip || hip.confidence < MIN_CONFIDENCE)) return null;
  return (hips[0].y + hips[1].y) / 2;
}

export class CrouchJumpDetector {
  constructor({
    crouchDepth = 0.055,
    releaseDepth = 0.025,
    minCrouchMs = 80,
    minUpwardVelocity = 0.12,
    cooldownMs = 450
  } = {}) {
    this.crouchDepth = crouchDepth;
    this.releaseDepth = releaseDepth;
    this.minCrouchMs = minCrouchMs;
    this.minUpwardVelocity = minUpwardVelocity;
    this.cooldownMs = cooldownMs;
    this.reset();
  }

  update(motion, calibration) {
    const timestamp = motion?.timestamp;
    const hipY = midpointY(motion?.joints);
    const baselineHipY = midpointY(calibration?.joints);
    if (!Number.isFinite(timestamp) || hipY === null || baselineHipY === null) {
      this.reset();
      return { jump: false, depth: 0 };
    }
    if (this.lastTimestamp === timestamp) return { jump: false, depth: this.depth };
    if (this.lastTimestamp !== null &&
        (timestamp < this.lastTimestamp || timestamp - this.lastTimestamp > 500)) {
      this.reset();
    }

    const elapsedMs = this.lastTimestamp === null ? 0 : timestamp - this.lastTimestamp;
    const upwardVelocity = elapsedMs > 0 ? (this.lastHipY - hipY) / (elapsedMs / 1000) : 0;
    const depth = hipY - baselineHipY;
    let jump = false;

    if (this.phase === "ready" && depth >= this.crouchDepth) {
      this.phase = "crouched";
      this.crouchedAt = timestamp;
      this.maxDepth = depth;
    } else if (this.phase === "crouched") {
      this.maxDepth = Math.max(this.maxDepth, depth);
      const heldLongEnough = timestamp - this.crouchedAt >= this.minCrouchMs;
      const released = this.maxDepth - depth >= this.releaseDepth;
      if (heldLongEnough && released && upwardVelocity >= this.minUpwardVelocity) {
        jump = true;
        this.phase = "cooldown";
        this.jumpedAt = timestamp;
      } else if (depth < this.crouchDepth * 0.45) {
        this.phase = "ready";
        this.crouchedAt = null;
        this.maxDepth = 0;
      }
    } else if (this.phase === "cooldown" &&
        timestamp - this.jumpedAt >= this.cooldownMs &&
        depth < this.crouchDepth * 0.45) {
      this.phase = "ready";
      this.crouchedAt = null;
      this.maxDepth = 0;
    }

    this.lastTimestamp = timestamp;
    this.lastHipY = hipY;
    this.depth = depth;
    return { jump, depth, upwardVelocity };
  }

  reset() {
    this.phase = "ready";
    this.lastTimestamp = null;
    this.lastHipY = null;
    this.depth = 0;
    this.crouchedAt = null;
    this.maxDepth = 0;
    this.jumpedAt = null;
  }
}
