import assert from "node:assert/strict";
import test from "node:test";
import { CrouchJumpDetector, LaneLeanDetector } from "../src/gestures.js";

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

function leanPose(timestamp, x, confidence = 1) {
  return {
    timestamp,
    joints: {
      leftHip: { x: x - 0.1, y: 0.5, confidence },
      rightHip: { x: x + 0.1, y: 0.5, confidence }
    }
  };
}

const leanCalibration = {
  joints: {
    leftHip: { x: 0.4, y: 0.5 },
    rightHip: { x: 0.6, y: 0.5 }
  }
};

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

test("lane lean requires the calibrated threshold and rearms inside the hysteresis band", () => {
  const detector = new LaneLeanDetector();
  assert.equal(detector.update(leanPose(1000, 0.57), leanCalibration).switched, false);
  const firstLean = detector.update(leanPose(1050, 0.58), leanCalibration);
  assert.equal(firstLean.direction, 1);
  assert.equal(firstLean.switched, true);
  assert.equal(detector.update(leanPose(1050, 0.58), leanCalibration).switched, false);
  assert.equal(detector.update(leanPose(1100, 0.6), leanCalibration).switched, false);
  assert.equal(detector.update(leanPose(1150, 0.53), leanCalibration).switched, false);
  assert.equal(detector.update(leanPose(1500, 0.59), leanCalibration).switched, true);
});

test("lane lean cooldown blocks a rapid re-trigger until the lean is released", () => {
  const detector = new LaneLeanDetector();
  assert.equal(detector.update(leanPose(1000, 0.59), leanCalibration).switched, true);
  detector.update(leanPose(1100, 0.5), leanCalibration);
  assert.equal(detector.update(leanPose(1200, 0.41), leanCalibration).switched, false);
  detector.update(leanPose(1450, 0.5), leanCalibration);
  assert.equal(detector.update(leanPose(1500, 0.41), leanCalibration).direction, -1);
});

test("lane lean ignores low-confidence hips and duplicate frames", () => {
  const detector = new LaneLeanDetector();
  assert.equal(detector.update(leanPose(1000, 0.6, 0.2), leanCalibration).switched, false);
  const first = detector.update(leanPose(1050, 0.6), leanCalibration);
  assert.equal(first.switched, true);
  assert.equal(detector.update(leanPose(1050, 0.6), leanCalibration).switched, false);
});
