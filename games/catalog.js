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
  }
];
