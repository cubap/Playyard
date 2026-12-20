import assert from "node:assert/strict";
import test from "node:test";
import { CalibrationSession, DwellNavigator, getFramingStatus } from "../src/console-tools.js";

const joints = {
  head: "head",
  leftShoulder: "leftShoulder",
  rightShoulder: "rightShoulder",
  leftElbow: "leftElbow",
  rightElbow: "rightElbow",
  leftHand: "leftHand",
  rightHand: "rightHand",
  leftHip: "leftHip",
  rightHip: "rightHip",
  leftKnee: "leftKnee",
  rightKnee: "rightKnee",
  leftFoot: "leftFoot",
  rightFoot: "rightFoot"
};

function fullBodyMotion(timestamp, xOffset = 0) {
  return {
    timestamp,
    joints: Object.fromEntries(Object.keys(joints).map((name, index) => [
      name,
      {
        x: 0.35 + (index % 4) * 0.08 + xOffset,
        y: 0.1 + Math.floor(index / 4) * 0.2,
        confidence: 1
      }
    ]))
  };
}

test("framing requirements report missing joints and accept a visible player", () => {
  const framing = { label: "shoulders and hands", joints: ["leftShoulder", "rightShoulder", "leftHand", "rightHand"] };
  assert.equal(getFramingStatus(null, framing).ready, false);
  const motion = fullBodyMotion(0);
  assert.equal(getFramingStatus(motion, framing).ready, true);
  assert.match(getFramingStatus({ ...motion, joints: {} }, framing).message, /shoulders and hands/);
});

test("calibration averages a stable full-body pose across 2.5 seconds", () => {
  const session = new CalibrationSession(2500);
  assert.equal(session.update(fullBodyMotion(1000)).complete, false);
  let result;
  for (let timestamp = 1100; timestamp <= 3600; timestamp += 100) {
    result = session.update(fullBodyMotion(timestamp));
  }

  assert.equal(result.complete, true);
  assert.ok(Math.abs(result.baseline.head.x - fullBodyMotion(1000).joints.head.x) < 1e-12);
  assert.equal(Object.keys(result.baseline).length, 13);
});

test("calibration restarts its timer after movement", () => {
  const session = new CalibrationSession(2500);
  session.update(fullBodyMotion(1000));
  session.update(fullBodyMotion(1500, 0.1));
  const restarted = session.update(fullBodyMotion(2000, 0.1));
  assert.equal(restarted.complete, false);
  assert.equal(restarted.progress, 0.2);
});

test("calibration rejects slow drift across the measurement window", () => {
  const session = new CalibrationSession(2500);
  let result;
  for (let frame = 0; frame <= 15; frame++) {
    result = session.update(fullBodyMotion(1000 + frame * 100, frame * 0.01));
  }
  assert.equal(result.complete, false);
  assert.ok(result.progress < 0.5);
});

test("dwell navigation activates once per target and resets after leaving", () => {
  const navigator = new DwellNavigator(1000);
  const target = {};

  assert.equal(navigator.update(target, 0.5).activate, false);
  assert.equal(navigator.update(target, 0.5).activate, false);
  assert.equal(navigator.update(target, 0.5).activate, true);
  assert.equal(navigator.update(target, 0.5).activate, false);
  navigator.update(null, 0);
  assert.equal(navigator.update(target, 0.5).activate, false);
  assert.equal(navigator.update(target, 0.5).activate, false);
  assert.equal(navigator.update(target, 0.5).activate, true);
});
