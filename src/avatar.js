const CONNECTIONS = [
  ["leftShoulder", "rightShoulder"],
  ["leftShoulder", "leftElbow"],
  ["leftElbow", "leftHand"],
  ["rightShoulder", "rightElbow"],
  ["rightElbow", "rightHand"],
  ["leftShoulder", "leftHip"],
  ["rightShoulder", "rightHip"],
  ["leftHip", "rightHip"],
  ["leftHip", "leftKnee"],
  ["leftKnee", "leftFoot"],
  ["rightHip", "rightKnee"],
  ["rightKnee", "rightFoot"]
];

export function drawAvatar(context, motion, width, height, { color = "#d1ff80" } = {}) {
  if (!motion) return;
  const pointFor = name => {
    const joint = motion.joints[name];
    return joint && joint.confidence > 0.3
      ? { x: joint.x * width, y: joint.y * height }
      : null;
  };

  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = color;
  context.lineWidth = 9;
  for (const [from, to] of CONNECTIONS) {
    const start = pointFor(from);
    const end = pointFor(to);
    if (!start || !end) continue;
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  }

  for (const name of ["leftShoulder", "rightShoulder", "leftElbow", "rightElbow", "leftHand", "rightHand", "leftHip", "rightHip", "leftKnee", "rightKnee", "leftFoot", "rightFoot"]) {
    const point = pointFor(name);
    if (!point) continue;
    context.beginPath();
    context.arc(point.x, point.y, name.endsWith("Hand") ? 12 : 7, 0, Math.PI * 2);
    context.fillStyle = name.endsWith("Hand") ? "#fff" : color;
    context.fill();
  }
}
