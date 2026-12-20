export class GameHost {
  constructor({ onProgress = () => {}, onComplete = () => {}, onError = error => { throw error; } } = {}) {
    this.onProgress = onProgress;
    this.onComplete = onComplete;
    this.onError = onError;
    this.definition = null;
    this.module = null;
    this.instance = null;
    this.running = false;
    this.player = null;
    this.score = 0;
    this.elapsedSeconds = 0;
    this.lastTimeRemaining = null;
    this.renderFailed = false;
  }

  async load(definition) {
    this.unload();
    if (!Number.isFinite(definition.durationSeconds) || definition.durationSeconds <= 0) {
      throw new Error("Games must declare a positive session duration.");
    }

    const gameModule = await definition.load();
    if (typeof gameModule.createGame !== "function") {
      throw new Error(`${definition.name} must export createGame().`);
    }
    this.definition = definition;
    this.module = gameModule;
  }

  start(player, { settings = {}, options = {} } = {}) {
    if (!this.definition || !this.module) throw new Error("Load a game before starting a session.");
    this.instance?.dispose?.();
    this.player = player;
    this.score = 0;
    this.elapsedSeconds = 0;
    this.lastTimeRemaining = this.definition.durationSeconds;
    this.renderFailed = false;
    this.instance = this.module.createGame({
      player,
      settings,
      options,
      session: {
        addScore: points => this.addScore(points),
        endGame: () => this.finish()
      }
    });
    if (typeof this.instance?.update !== "function" || typeof this.instance?.render !== "function") {
      throw new Error(`${this.definition.name} must return update() and render() from createGame().`);
    }

    this.running = true;
    this.onProgress({ score: this.score, timeRemaining: this.lastTimeRemaining });
  }

  update(motion, deltaSeconds, viewport) {
    if (!this.running) return;
    const frameDeltaSeconds = Math.max(0, deltaSeconds);
    this.elapsedSeconds = Math.min(
      this.definition.durationSeconds,
      this.elapsedSeconds + frameDeltaSeconds
    );
    const timeRemaining = Math.max(0, this.definition.durationSeconds - this.elapsedSeconds);

    try {
      this.instance.update({
        motion: this.mapHandedness(motion),
        deltaSeconds: Math.min(frameDeltaSeconds, 0.05),
        elapsedSeconds: this.elapsedSeconds,
        timeRemaining,
        ...viewport
      });
    } catch (error) {
      this.running = false;
      this.onError(error);
      return;
    }

    if (!this.running) return;
    if (Math.ceil(timeRemaining) !== Math.ceil(this.lastTimeRemaining)) {
      this.lastTimeRemaining = timeRemaining;
      this.onProgress({ score: this.score, timeRemaining });
    }
    if (timeRemaining === 0) this.finish();
  }

  mapHandedness(motion) {
    if (!motion || this.player?.handedness !== "left") return motion;
    const joints = { ...motion.joints };
    [joints.leftHand, joints.rightHand] = [joints.rightHand, joints.leftHand];
    return { ...motion, joints };
  }

  render(context, viewport) {
    if (!this.instance || !this.definition || this.renderFailed) return;
    try {
      this.instance.render(context, {
        ...viewport,
        elapsedSeconds: this.elapsedSeconds,
        timeRemaining: Math.max(0, this.definition.durationSeconds - this.elapsedSeconds)
      });
    } catch (error) {
      this.running = false;
      this.renderFailed = true;
      this.onError(error);
    }
  }

  unload() {
    this.running = false;
    this.instance?.dispose?.();
    this.instance = null;
    this.module = null;
    this.definition = null;
    this.player = null;
    this.renderFailed = false;
  }

  addScore(points) {
    if (!this.running) return;
    if (!Number.isFinite(points)) throw new Error("Games must report numeric score changes.");
    this.score = Math.max(0, this.score + points);
    this.onProgress({
      score: this.score,
      timeRemaining: Math.max(0, this.definition.durationSeconds - this.elapsedSeconds)
    });
  }

  finish() {
    if (!this.running) return;
    this.running = false;
    this.onProgress({ score: this.score, timeRemaining: 0 });
    this.onComplete({
      player: this.player,
      gameId: this.definition.id,
      gameName: this.definition.name,
      score: this.score,
      durationSeconds: this.elapsedSeconds
    });
  }
}
