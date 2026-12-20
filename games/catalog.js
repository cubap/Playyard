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
  }
];
