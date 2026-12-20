import { FilesetResolver, PoseLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/vision_bundle.mjs";

const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const JOINTS = {
  head: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftHand: 15,
  rightHand: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftFoot: 27,
  rightFoot: 28
};

function mapPose(landmarks, timestamp) {
  if (!landmarks) return { timestamp, joints: {} };

  const joints = Object.fromEntries(Object.entries(JOINTS).map(([name, index]) => {
    const point = landmarks[index];
    return [name, point ? {
      x: Math.max(0, Math.min(1, 1 - point.x)),
      y: Math.max(0, Math.min(1, point.y)),
      confidence: Math.max(0, Math.min(1, point.visibility ?? 1))
    } : null];
  }));
  return { timestamp, joints };
}

export class MotionTracker {
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.landmarker = null;
    this.onFrame = null;
    this.running = false;
    this.lastVideoTime = -1;
    this.requestId = null;
  }

  async start(onFrame, deviceId = "") {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access requires a secure browser context such as localhost or HTTPS.");
    }

    this.onFrame = onFrame;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
      this.video.srcObject = this.stream;
      await this.video.play();

      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      const options = {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
        runningMode: "VIDEO",
        numPoses: 1
      };
      try {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, options);
      } catch (gpuError) {
        console.warn("GPU pose tracking unavailable; retrying on CPU.", gpuError);
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: "CPU" }
        });
      }

      this.running = true;
      this.detectFrame();
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  async changeCamera(deviceId) {
    if (!this.running) throw new Error("Start the camera before switching devices.");
    const nextStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
        width: { ideal: 1280 },
        height: { ideal: 720 }
      }
    });
    const previousStream = this.stream;
    try {
      this.video.srcObject = nextStream;
      await this.video.play();
      this.stream = nextStream;
      previousStream?.getTracks().forEach(track => track.stop());
      this.lastVideoTime = -1;
    } catch (error) {
      nextStream.getTracks().forEach(track => track.stop());
      this.video.srcObject = previousStream;
      throw error;
    }
  }

  stop() {
    this.running = false;
    if (this.requestId !== null) cancelAnimationFrame(this.requestId);
    this.requestId = null;
    this.landmarker?.close();
    this.landmarker = null;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.onFrame = null;
    this.lastVideoTime = -1;
  }

  drawCamera(context, width, height) {
    if (this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return false;
    context.save();
    context.translate(width, 0);
    context.scale(-1, 1);
    context.drawImage(this.video, 0, 0, width, height);
    context.restore();
    context.fillStyle = "#0710083b";
    context.fillRect(0, 0, width, height);
    return true;
  }

  detectFrame = () => {
    if (!this.running) return;

    if (this.landmarker &&
        this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        this.video.currentTime !== this.lastVideoTime) {
      const timestamp = performance.now();
      const result = this.landmarker.detectForVideo(this.video, timestamp);
      this.onFrame?.(mapPose(result.landmarks?.[0] ?? null, timestamp));
      this.lastVideoTime = this.video.currentTime;
    }

    this.requestId = requestAnimationFrame(this.detectFrame);
  };
}
