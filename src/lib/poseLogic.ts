import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { EXERCISES } from './exercises';
import type { ExerciseKey } from '../types';

export interface VisibilityCheckResult {
  ready: boolean;
  ratio: number;
  missingCount: number;
  message: string;
}

export interface RepTrackerState {
  phase: 'idle' | 'ready_up' | 'down' | 'ready_hang' | 'pulled';
  count: number;
  cue: string;
  angle: number;
  lastRepTimeMs: number;
  lastBadRepTimeMs: number;
  depthReached: boolean;
  attemptedMove: boolean;
  minAttemptAngle: number;
  maxAttemptRiseY: number;
  formBroken: boolean;
}

export function createInitialRepState(): RepTrackerState {
  return {
    phase: 'idle',
    count: 0,
    cue: 'Get in starting position',
    angle: 0,
    lastRepTimeMs: 0,
    lastBadRepTimeMs: 0,
    depthReached: false,
    attemptedMove: false,
    minAttemptAngle: 180,
    maxAttemptRiseY: 1,
    formBroken: false,
  };
}

/**
 * Angle at vertex B formed by points A - B - C, in degrees (0..180).
 */
export function calculateAngle(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  c: NormalizedLandmark,
): number {
  const abX = a.x - b.x;
  const abY = a.y - b.y;
  const cbX = c.x - b.x;
  const cbY = c.y - b.y;
  const dot = abX * cbX + abY * cbY;
  const magAB = Math.hypot(abX, abY);
  const magCB = Math.hypot(cbX, cbY);
  if (magAB === 0 || magCB === 0) return 180;
  const cos = Math.max(-1, Math.min(1, dot / (magAB * magCB)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function isLandmarkGood(lm: NormalizedLandmark | undefined, minVis = 0.35): boolean {
  if (!lm) return false;
  const vis = lm.visibility ?? 1;
  return vis >= minVis && lm.x >= 0.01 && lm.x <= 0.99 && lm.y >= 0.01 && lm.y <= 0.99;
}

/**
 * Checks whether the body parts required for this exercise are clearly visible in frame.
 * For bilateral side-view exercises (push-ups, squats, sit-ups, dips), allows either left OR right side.
 */
export function checkBodyVisibility(
  landmarks: NormalizedLandmark[] | undefined,
  exercise: ExerciseKey,
): VisibilityCheckResult {
  if (!landmarks || landmarks.length < 29) {
    return { ready: false, ratio: 0, missingCount: 1, message: 'Step into the outline so your body enters frame.' };
  }

  const pickBestSideCount = (leftIds: number[], rightIds: number[]) => {
    const lCount = leftIds.filter((i) => isLandmarkGood(landmarks[i])).length;
    const rCount = rightIds.filter((i) => isLandmarkGood(landmarks[i])).length;
    return Math.max(lCount, rCount);
  };

  if (exercise === 'push_ups') {
    const best = pickBestSideCount([11, 13, 15, 23, 27], [12, 14, 16, 24, 28]);
    const ready = best >= 3;
    return {
      ready,
      ratio: Math.min(1, best / 4),
      missingCount: Math.max(0, 3 - best),
      message: ready ? 'Body locked — starting countdown' : 'Show shoulder, elbow, wrist, and hip.',
    };
  }

  if (exercise === 'dips') {
    const best = pickBestSideCount([11, 13, 15, 23], [12, 14, 16, 24]);
    const ready = best >= 3;
    return {
      ready,
      ratio: Math.min(1, best / 3),
      missingCount: Math.max(0, 3 - best),
      message: ready ? 'Body locked — starting countdown' : 'Show shoulders, elbows, and wrists.',
    };
  }

  if (exercise === 'squats' || exercise === 'sit_ups') {
    const best = pickBestSideCount([11, 23, 25, 27], [12, 24, 26, 28]);
    const ready = best >= 3;
    return {
      ready,
      ratio: Math.min(1, best / 3),
      missingCount: Math.max(0, 3 - best),
      message: ready ? 'Body locked — starting countdown' : 'Step back to show shoulder, hip, and knee.',
    };
  }

  if (exercise === 'pull_ups' || exercise === 'chin_ups') {
    const req = [0, 11, 12, 13, 14, 15, 16];
    const good = req.filter((i) => isLandmarkGood(landmarks[i])).length;
    const ready = good >= 4;
    return {
      ready,
      ratio: Math.min(1, good / 5),
      missingCount: Math.max(0, 4 - good),
      message: ready ? 'Bar view locked — starting countdown' : 'Frame head, shoulders, and arms.',
    };
  }

  if (exercise === 'lunges') {
    const req = [11, 23, 24, 25, 26, 27, 28];
    const good = req.filter((i) => isLandmarkGood(landmarks[i])).length;
    const ready = good >= 4;
    return {
      ready,
      ratio: Math.min(1, good / 5),
      missingCount: Math.max(0, 4 - good),
      message: ready ? 'Legs locked — starting countdown' : 'Step back so hips and knees are visible.',
    };
  }

  // Burpees: full body roughly in frame
  const req = EXERCISES[exercise].requiredLandmarks;
  const good = req.filter((i) => isLandmarkGood(landmarks[i])).length;
  const needed = Math.max(4, req.length - 3);
  const ready = good >= needed;
  return {
    ready,
    ratio: Math.min(1, good / needed),
    missingCount: Math.max(0, needed - good),
    message: ready ? 'Body locked — starting countdown' : 'Step back so most of your body is in frame.',
  };
}

function bestSideAngle(
  landmarks: NormalizedLandmark[],
  leftTriple: [number, number, number],
  rightTriple: [number, number, number],
): number {
  const lScore = leftTriple.reduce((acc, i) => acc + (landmarks[i]?.visibility ?? 0), 0);
  const rScore = rightTriple.reduce((acc, i) => acc + (landmarks[i]?.visibility ?? 0), 0);
  const [a, b, c] = lScore >= rScore ? leftTriple : rightTriple;
  return calculateAngle(landmarks[a], landmarks[b], landmarks[c]);
}

const MIN_REP_MS = 500;
const MIN_BAD_REP_COOLDOWN_MS = 1800;

export interface RepUpdateResult {
  state: RepTrackerState;
  repCounted: boolean;
  badRepReason: string | null;
}

/**
 * Evaluates a single frame and updates the strict full-rep state machine.
 * Detects incomplete / improper reps and emits `badRepReason` WITHOUT incrementing count.
 */
export function updateRepTracker(
  prev: RepTrackerState,
  landmarks: NormalizedLandmark[],
  exercise: ExerciseKey,
  nowMs: number,
): RepUpdateResult {
  const s: RepTrackerState = { ...prev };
  let repCounted = false;
  let badRepReason: string | null = null;

  const canCountNow = () => nowMs - s.lastRepTimeMs >= MIN_REP_MS;
  const emitBadRep = (reason: string) => {
    if (nowMs - s.lastBadRepTimeMs >= MIN_BAD_REP_COOLDOWN_MS) {
      badRepReason = reason;
      s.lastBadRepTimeMs = nowMs;
      s.cue = reason;
    }
    s.attemptedMove = false;
    s.depthReached = false;
    s.minAttemptAngle = 180;
    s.maxAttemptRiseY = 1;
    s.formBroken = false;
  };

  if (exercise === 'push_ups' || exercise === 'dips') {
    const elbowAngle = bestSideAngle(landmarks, [11, 13, 15], [12, 14, 16]);
    s.angle = Math.round(elbowAngle);

    if (exercise === 'push_ups') {
      const bodyStraight = bestSideAngle(landmarks, [11, 23, 27], [12, 24, 28]);
      if (bodyStraight < 115) {
        if (s.attemptedMove || s.phase === 'down') {
          s.formBroken = true;
        }
        s.cue = 'Keep your body straight';
      }
    }

    if (elbowAngle < 125 && s.phase === 'ready_up') {
      s.attemptedMove = true;
      s.minAttemptAngle = Math.min(s.minAttemptAngle, elbowAngle);
    }

    if (elbowAngle >= 142) {
      if (s.phase === 'down' && canCountNow()) {
        if (s.formBroken && exercise === 'push_ups') {
          emitBadRep('Keep your body straight');
          s.phase = 'ready_up';
        } else {
          s.count += 1;
          s.lastRepTimeMs = nowMs;
          s.phase = 'ready_up';
          s.depthReached = false;
          s.attemptedMove = false;
          s.minAttemptAngle = 180;
          s.formBroken = false;
          s.cue = 'Full rep! Go again.';
          repCounted = true;
        }
      } else if (s.phase === 'ready_up' && s.attemptedMove && s.minAttemptAngle > 108) {
        // User started lowering and pushed back up well short of depth
        emitBadRep(exercise === 'push_ups' ? 'Go a bit lower' : 'Bend elbows a bit more');
      } else {
        s.phase = 'ready_up';
        if (!s.formBroken) {
          s.cue = exercise === 'push_ups' ? 'Lower chest toward floor' : 'Lower into the dip';
        }
      }
    } else if (elbowAngle <= 108 && (s.phase === 'ready_up' || s.phase === 'down')) {
      s.phase = 'down';
      s.depthReached = true;
      s.attemptedMove = true;
      s.minAttemptAngle = Math.min(s.minAttemptAngle, elbowAngle);
      s.cue = 'Press back up';
    } else if (s.phase === 'ready_up' && elbowAngle < 126) {
      s.cue = 'Go lower';
    } else if (s.phase === 'down' && elbowAngle > 118) {
      s.cue = 'Extend arms at the top';
    }
    return { state: s, repCounted, badRepReason };
  }

  if (exercise === 'pull_ups' || exercise === 'chin_ups') {
    const lElbow = calculateAngle(landmarks[11], landmarks[13], landmarks[15]);
    const rElbow = calculateAngle(landmarks[12], landmarks[14], landmarks[16]);
    const avgElbow = (lElbow + rElbow) / 2;
    s.angle = Math.round(avgElbow);

    const wristY = (landmarks[15].y + landmarks[16].y) / 2;
    const noseY = landmarks[0].y;
    const chinAboveBar = noseY <= wristY + 0.055;
    const headWellBelowBar = noseY >= wristY + 0.06;

    if (s.phase === 'ready_hang' && avgElbow < 118) {
      s.attemptedMove = true;
      s.minAttemptAngle = Math.min(s.minAttemptAngle, avgElbow);
      s.maxAttemptRiseY = Math.min(s.maxAttemptRiseY, noseY);
    }

    if (avgElbow >= 138 && headWellBelowBar) {
      if (s.phase === 'pulled' && canCountNow()) {
        s.count += 1;
        s.lastRepTimeMs = nowMs;
        s.phase = 'ready_hang';
        s.depthReached = false;
        s.attemptedMove = false;
        s.minAttemptAngle = 180;
        s.cue = 'Full rep! Pull again.';
        repCounted = true;
      } else if (s.phase === 'ready_hang' && s.attemptedMove) {
        emitBadRep('Pull a bit higher');
      } else {
        s.phase = 'ready_hang';
        s.cue = 'Pull chin up to the bar';
      }
    } else if (chinAboveBar && avgElbow <= 102 && (s.phase === 'ready_hang' || s.phase === 'pulled')) {
      s.phase = 'pulled';
      s.depthReached = true;
      s.attemptedMove = true;
      s.cue = 'Lower back down';
    } else if (s.phase === 'ready_hang' && !chinAboveBar && avgElbow < 115) {
      s.cue = 'Pull higher';
    } else if (s.phase === 'pulled' && avgElbow > 112) {
      s.cue = 'Lower all the way down';
    } else if (s.phase === 'idle') {
      s.cue = 'Start from dead hang';
    }
    return { state: s, repCounted, badRepReason };
  }

  if (exercise === 'squats') {
    const kneeAngle = bestSideAngle(landmarks, [23, 25, 27], [24, 26, 28]);
    s.angle = Math.round(kneeAngle);

    if (s.phase === 'ready_up' && kneeAngle < 128) {
      s.attemptedMove = true;
      s.minAttemptAngle = Math.min(s.minAttemptAngle, kneeAngle);
    }

    if (kneeAngle >= 148) {
      if (s.phase === 'down' && canCountNow()) {
        s.count += 1;
        s.lastRepTimeMs = nowMs;
        s.phase = 'ready_up';
        s.depthReached = false;
        s.attemptedMove = false;
        s.minAttemptAngle = 180;
        s.cue = 'Full squat! Drop again.';
        repCounted = true;
      } else if (s.phase === 'ready_up' && s.attemptedMove && s.minAttemptAngle > 112) {
        emitBadRep('Squat a bit lower');
      } else {
        s.phase = 'ready_up';
        s.cue = 'Drop hips down';
      }
    } else if (kneeAngle <= 112 && (s.phase === 'ready_up' || s.phase === 'down')) {
      s.phase = 'down';
      s.depthReached = true;
      s.attemptedMove = true;
      s.cue = 'Drive up tall';
    } else if (s.phase === 'ready_up' && kneeAngle < 130) {
      s.cue = 'Go lower';
    } else if (s.phase === 'down' && kneeAngle > 125) {
      s.cue = 'Stand up';
    }
    return { state: s, repCounted, badRepReason };
  }

  if (exercise === 'lunges') {
    const lKnee = calculateAngle(landmarks[23], landmarks[25], landmarks[27]);
    const rKnee = calculateAngle(landmarks[24], landmarks[26], landmarks[28]);
    const minKnee = Math.min(lKnee, rKnee);
    s.angle = Math.round(minKnee);

    if (s.phase === 'ready_up' && minKnee < 126) {
      s.attemptedMove = true;
      s.minAttemptAngle = Math.min(s.minAttemptAngle, minKnee);
    }

    if (lKnee >= 145 && rKnee >= 145) {
      if (s.phase === 'down' && canCountNow()) {
        s.count += 1;
        s.lastRepTimeMs = nowMs;
        s.phase = 'ready_up';
        s.depthReached = false;
        s.attemptedMove = false;
        s.minAttemptAngle = 180;
        s.cue = 'Clean lunge! Switch legs.';
        repCounted = true;
      } else if (s.phase === 'ready_up' && s.attemptedMove && s.minAttemptAngle > 112) {
        emitBadRep('Drop back knee lower');
      } else {
        s.phase = 'ready_up';
        s.cue = 'Step and drop into lunge';
      }
    } else if (minKnee <= 112 && (s.phase === 'ready_up' || s.phase === 'down')) {
      s.phase = 'down';
      s.depthReached = true;
      s.attemptedMove = true;
      s.cue = 'Push back to standing';
    } else if (s.phase === 'ready_up' && minKnee < 128) {
      s.cue = 'Go lower';
    }
    return { state: s, repCounted, badRepReason };
  }

  if (exercise === 'sit_ups') {
    const hipAngle = bestSideAngle(landmarks, [11, 23, 25], [12, 24, 26]);
    s.angle = Math.round(hipAngle);

    if (s.phase === 'ready_up' && hipAngle < 100) {
      s.attemptedMove = true;
      s.minAttemptAngle = Math.min(s.minAttemptAngle, hipAngle);
    }

    if (hipAngle >= 112) {
      if (s.phase === 'down' && canCountNow()) {
        s.count += 1;
        s.lastRepTimeMs = nowMs;
        s.phase = 'ready_up';
        s.depthReached = false;
        s.attemptedMove = false;
        s.minAttemptAngle = 180;
        s.cue = 'Full sit up! Curl up again.';
        repCounted = true;
      } else if (s.phase === 'ready_up' && s.attemptedMove && s.minAttemptAngle > 90) {
        emitBadRep('Sit up a bit higher');
      } else {
        s.phase = 'ready_up';
        s.cue = 'Curl torso up';
      }
    } else if (hipAngle <= 90 && (s.phase === 'ready_up' || s.phase === 'down')) {
      s.phase = 'down';
      s.depthReached = true;
      s.attemptedMove = true;
      s.cue = 'Lower back to the floor';
    } else if (s.phase === 'ready_up' && hipAngle < 102) {
      s.cue = 'Curl higher';
    }
    return { state: s, repCounted, badRepReason };
  }

  // Burpees: upright standing <-> low plank/floor <-> upright standing
  const shoulderY = (landmarks[11].y + landmarks[12].y) / 2;
  const hipY = (landmarks[23].y + landmarks[24].y) / 2;
  const ankleY = (landmarks[27].y + landmarks[28].y) / 2;
  const torsoHeight = Math.abs(hipY - shoulderY);
  const fullHeight = Math.max(0.01, Math.abs(ankleY - shoulderY));
  const uprightRatio = torsoHeight / fullHeight;
  const hipAngle = bestSideAngle(landmarks, [11, 23, 25], [12, 24, 26]);
  s.angle = Math.round(uprightRatio * 100);

  const isStandingTall = shoulderY < hipY - 0.1 && hipY < ankleY - 0.12 && hipAngle >= 132;
  const isFloorPlank = Math.abs(shoulderY - hipY) < 0.2 && shoulderY > 0.38;

  if (s.phase === 'ready_up' && hipAngle < 110) {
    s.attemptedMove = true;
  }

  if (isStandingTall) {
    if (s.phase === 'down' && canCountNow()) {
      s.count += 1;
      s.lastRepTimeMs = nowMs;
      s.phase = 'ready_up';
      s.depthReached = false;
      s.attemptedMove = false;
      s.cue = 'Full burpee! Drop again.';
      repCounted = true;
    } else if (s.phase === 'ready_up' && s.attemptedMove) {
      emitBadRep('Drop lower into plank');
    } else {
      s.phase = 'ready_up';
      s.cue = 'Drop down to plank';
    }
  } else if (isFloorPlank && (s.phase === 'ready_up' || s.phase === 'down')) {
    s.phase = 'down';
    s.depthReached = true;
    s.attemptedMove = true;
    s.cue = 'Snap up and stand tall';
  } else if (s.phase === 'idle') {
    s.cue = 'Stand tall to start';
  }

  return { state: s, repCounted, badRepReason };
}

export const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

export function drawPoseSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  width: number,
  height: number,
  mirrored: boolean,
  isReady: boolean,
  repFlash: boolean,
  badFlash = false,
): void {
  const px = (x: number) => (mirrored ? (1 - x) * width : x * width);
  const py = (y: number) => y * height;

  const lineColor = badFlash ? '#FF3B30' : repFlash ? '#C8F135' : isReady ? '#C8F135' : '#FF5A1F';
  ctx.save();
  ctx.lineWidth = repFlash || badFlash ? 5 : 3.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = lineColor;
  ctx.globalAlpha = 0.9;

  for (const [aIdx, bIdx] of POSE_CONNECTIONS) {
    const a = landmarks[aIdx];
    const b = landmarks[bIdx];
    if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;
    ctx.beginPath();
    ctx.moveTo(px(a.x), py(a.y));
    ctx.lineTo(px(b.x), py(b.y));
    ctx.stroke();
  }

  for (const idx of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const lm = landmarks[idx];
    if (!lm || (lm.visibility ?? 1) < 0.35) continue;
    ctx.beginPath();
    ctx.arc(px(lm.x), py(lm.y), idx === 0 ? 6 : 5, 0, Math.PI * 2);
    ctx.fillStyle = badFlash ? '#FF3B30' : repFlash ? '#C8F135' : '#F4F6F8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#090A0C';
    ctx.stroke();
  }
  ctx.restore();
}
