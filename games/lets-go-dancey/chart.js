export const TRACK = {
  title: "Pixel Parade",
  tempoBpm: 120,
  durationSeconds: 72
};

export const MOVES = [
  {
    id: "arms-up",
    label: "ARMS UP",
    cue: "Reach both hands high",
    threshold: 0.65,
    targets: {
      leftShoulder: [-0.5, 0, 0.5],
      rightShoulder: [0.5, 0, 0.5],
      leftElbow: [-0.8, -0.4, 1],
      rightElbow: [0.8, -0.4, 1],
      leftHand: [-0.55, -1.2, 1.2],
      rightHand: [0.55, -1.2, 1.2]
    }
  },
  {
    id: "t-pose",
    label: "T-POSE",
    cue: "Stretch both arms wide",
    threshold: 0.65,
    targets: {
      leftShoulder: [-0.5, 0, 0.5],
      rightShoulder: [0.5, 0, 0.5],
      leftElbow: [-1.25, -0.08, 1],
      rightElbow: [1.25, -0.08, 1],
      leftHand: [-2.2, -0.08, 1.2],
      rightHand: [2.2, -0.08, 1.2]
    }
  },
  {
    id: "left-bend",
    label: "BEND LEFT",
    cue: "Lean left, arc your right arm over",
    threshold: 0.61,
    targets: {
      leftShoulder: [-0.5, 0.2, 0.8],
      rightShoulder: [0.5, -0.2, 0.8],
      leftElbow: [-1, 0.45, 0.7],
      rightElbow: [0.55, -0.55, 0.8],
      leftHand: [-0.7, 1.05, 0.8],
      rightHand: [-0.2, -1.05, 1]
    }
  },
  {
    id: "right-bend",
    label: "BEND RIGHT",
    cue: "Lean right, arc your left arm over",
    threshold: 0.61,
    targets: {
      leftShoulder: [-0.5, -0.2, 0.8],
      rightShoulder: [0.5, 0.2, 0.8],
      leftElbow: [-0.55, -0.55, 0.8],
      rightElbow: [1, 0.45, 0.7],
      leftHand: [0.2, -1.05, 1],
      rightHand: [0.7, 1.05, 0.8]
    }
  },
  {
    id: "left-knee-up",
    label: "LEFT KNEE",
    cue: "Lift your left knee",
    threshold: 0.64,
    targets: {
      leftShoulder: [-0.5, 0, 0.5],
      rightShoulder: [0.5, 0, 0.5],
      leftHand: [-1.5, 1.3, 0.45],
      rightHand: [1.5, 1.3, 0.45],
      leftKnee: [-0.55, 0.48, 1.2],
      rightKnee: [0.65, 2.1, 0.8],
      leftFoot: [-0.75, 1.2, 0.55],
      rightFoot: [0.7, 3.2, 0.45]
    }
  },
  {
    id: "right-knee-up",
    label: "RIGHT KNEE",
    cue: "Lift your right knee",
    threshold: 0.64,
    targets: {
      leftShoulder: [-0.5, 0, 0.5],
      rightShoulder: [0.5, 0, 0.5],
      leftHand: [-1.5, 1.3, 0.45],
      rightHand: [1.5, 1.3, 0.45],
      leftKnee: [-0.65, 2.1, 0.8],
      rightKnee: [0.55, 0.48, 1.2],
      leftFoot: [-0.7, 3.2, 0.45],
      rightFoot: [0.75, 1.2, 0.55]
    }
  },
  {
    id: "hands-on-hips",
    label: "HANDS ON HIPS",
    cue: "Plant both hands on your hips",
    threshold: 0.64,
    targets: {
      leftShoulder: [-0.5, 0, 0.5],
      rightShoulder: [0.5, 0, 0.5],
      leftElbow: [-1.15, 0.58, 0.7],
      rightElbow: [1.15, 0.58, 0.7],
      leftHand: [-0.62, 1.02, 1],
      rightHand: [0.62, 1.02, 1]
    }
  },
  {
    id: "salute",
    label: "SALUTE",
    cue: "Salute with your right hand",
    threshold: 0.63,
    targets: {
      leftShoulder: [-0.5, 0, 0.5],
      rightShoulder: [0.5, 0, 0.5],
      leftElbow: [-1.05, 0.55, 0.6],
      rightElbow: [1.05, -0.12, 0.8],
      leftHand: [-1.5, 1.25, 0.5],
      rightHand: [0.38, -0.34, 1.2]
    }
  }
];

const MOVE_PATTERN = [
  "arms-up",
  "t-pose",
  "left-bend",
  "hands-on-hips",
  "right-knee-up",
  "salute",
  "right-bend",
  "left-knee-up"
];
const MOVE_BY_ID = new Map(MOVES.map(move => [move.id, move]));

export const CHART = Array.from({ length: 35 }, (_, index) => ({
  id: `pixel-parade-${index + 1}`,
  moveId: MOVE_PATTERN[index % MOVE_PATTERN.length],
  beat: (index + 1) * 4,
  atSeconds: (index + 1) * 2
}));

export function getMove(moveId) {
  return MOVE_BY_ID.get(moveId) ?? null;
}
