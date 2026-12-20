export const games = [
  {
    id: "fruit-slash",
    name: "Fruit Slash",
    description: "Swipe either hand through the fruit to score points.",
    durationSeconds: 45,
    load: () => import("./fruit-slash/game.js")
  }
];
