import assert from "node:assert/strict";
import test from "node:test";
import { CrouchJumpDetector } from "../src/gestures.js";

const calibration = {
  joints: {
    leftHip: { x: 0.4, y: 0.5 },
    rightHip: { x: 0.6, y: 0.5 }
  }
};

function pose(timestamp, y, confidence = 1) {
  return {
    timestamp,
    joints: {
      leftHip: { x: 0.4, y, confidence },
      rightHip: { x: 0.6, y, confidence }
    }
  };
}

test("crouch and a quick release below the calibrated baseline triggers one jump", () => {
  const detector = new CrouchJumpDetector();
  assert.equal(detector.update(pose(1000, 0.5), calibration).jump, false);
  assert.equal(detector.update(pose(1100, 0.57), calibration).jump, false);
  assert.equal(detector.update(pose(1200, 0.51), calibration).jump, true);
  assert.equal(detector.update(pose(1300, 0.5), calibration).jump, false);
});

test("small bends, slow releases, and low-confidence hips do not trigger", () => {
  const detector = new CrouchJumpDetector();
  detector.update(pose(1000, 0.5), calibration);
  assert.equal(detector.update(pose(1100, 0.53), calibration).jump, false);
  detector.update(pose(1200, 0.57), calibration);
  assert.equal(detector.update(pose(1500, 0.535), calibration).jump, false);
  assert.equal(detector.update(pose(1600, 0.57, 0.2), calibration).jump, false);
  assert.equal(detector.update(pose(1700, 0.51), calibration).jump, false);
});

test("missing calibration or a long tracking gap resets the gesture", () => {
  const detector = new CrouchJumpDetector();
  assert.equal(detector.update(pose(1000, 0.57), null).jump, false);
  detector.update(pose(1100, 0.5), calibration);
  detector.update(pose(1200, 0.57), calibration);
  assert.equal(detector.update(pose(1800, 0.51), calibration).jump, false);
});
