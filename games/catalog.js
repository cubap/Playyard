export const games = [
  {
    id: "fruit-slash",
    name: "Fruit Slash",
    description: "Swipe either hand through the fruit to score points.",
    durationSeconds: 45,
    framing: {
      label: "shoulders, elbows, and hands",
      joints: [
        "leftShoulder", "rightShoulder",
        "leftElbow", "rightElbow",
        "leftHand", "rightHand"
      ],
      fullBody: false,
      minHeight: 0.16
    },
    load: () => import("./fruit-slash/game.js")
  },
  {
    id: "whack-a-mole",
    name: "Whack-a-Mole",
    description: "Swing either hand down to whack the mole before it ducks.",
    durationSeconds: 60,
    durationOptions: [45, 60],
    framing: {
      label: "shoulders, elbows, and hands",
      joints: [
        "leftShoulder", "rightShoulder",
        "leftElbow", "rightElbow",
        "leftHand", "rightHand"
      ],
      fullBody: false,
      minHeight: 0.16
    },
    load: () => import("./whack-a-mole/game.js")
  },
  {
    id: "jump",
    name: "Jump!",
    description: "Crouch and release to leap, then reach for goodies while you dodge the bombs.",
    durationSeconds: 60,
    durationOptions: [60],
    framing: {
      label: "your full body, head to feet",
      joints: [
        "head",
        "leftShoulder", "rightShoulder",
        "leftElbow", "rightElbow",
        "leftHand", "rightHand",
        "leftHip", "rightHip",
        "leftKnee", "rightKnee",
        "leftFoot", "rightFoot"
      ],
      fullBody: true,
      minHeight: 0.24
    },
    load: () => import("./jump/game.js")
  },
  {
    id: "ring-run",
    name: "Ring Run",
    description: "Lean between tracks, jump or duck past obstacles, and collect rings.",
    durationSeconds: 75,
    durationOptions: [60, 75, 90],
    framing: {
      label: "your full body, head to feet",
      joints: [
        "head",
        "leftShoulder", "rightShoulder",
        "leftElbow", "rightElbow",
        "leftHand", "rightHand",
        "leftHip", "rightHip",
        "leftKnee", "rightKnee",
        "leftFoot", "rightFoot"
      ],
      fullBody: true,
      minHeight: 0.24
    },
    load: () => import("./ring-run/game.js")
  },
  {
    id: "lets-go-dancey",
    name: "Let's Go Dancey",
    description: "Match the dance poses as they reach the beat line and build a combo.",
    durationSeconds: 75,
    durationOptions: [75],
    framing: {
      label: "your full body, head to feet",
      joints: [
        "head",
        "leftShoulder", "rightShoulder",
        "leftElbow", "rightElbow",
        "leftHand", "rightHand",
        "leftHip", "rightHip",
        "leftKnee", "rightKnee",
        "leftFoot", "rightFoot"
      ],
      fullBody: true,
      minHeight: 0.24
    },
    load: () => import("./lets-go-dancey/game.js")
  },
  {
    id: "its-raining-cats",
    name: "It's Raining Cats",
    description: "Swing upward beneath falling cats to launch them safely into the sky.",
    durationSeconds: 60,
    durationOptions: [45, 60, 90],
    framing: {
      label: "shoulders, elbows, and hands",
      joints: [
        "leftShoulder", "rightShoulder",
        "leftElbow", "rightElbow",
        "leftHand", "rightHand"
      ],
      fullBody: false,
      minHeight: 0.16
    },
    load: () => import("./its-raining-cats/game.js")
  }
];
