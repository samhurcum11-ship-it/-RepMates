import type { ExerciseKey } from '../types';

export type CameraViewType = 'side' | 'front' | 'angle45';

export interface ExerciseSpec {
  key: ExerciseKey;
  label: string;
  shortLabel: string;
  visibilityHint: string;
  bodyPartsLabel: string;
  // MediaPipe Pose landmark indices required for reliable full-rep tracking
  requiredLandmarks: number[];
  // Key instructions shown during setup & calibration
  formCue: string;
  cameraPlacement: string;
  cameraDistance: string;
  cameraHeight: string;
  cameraView: CameraViewType;
  cameraViewLabel: string;
  downLabel: string;
  upLabel: string;
}

/**
 * MediaPipe BlazePose 33-landmark indices reference:
 * 0: nose
 * 11/12: left/right shoulder
 * 13/14: left/right elbow
 * 15/16: left/right wrist
 * 23/24: left/right hip
 * 25/26: left/right knee
 * 27/28: left/right ankle
 */
export const EXERCISES: Record<ExerciseKey, ExerciseSpec> = {
  push_ups: {
    key: 'push_ups',
    label: 'Push Ups',
    shortLabel: 'Push Ups',
    visibilityHint: 'Show shoulders, elbows, wrists, hips, and ankles from the side.',
    bodyPartsLabel: 'Upper body, hips & ankles',
    requiredLandmarks: [11, 13, 15, 23, 27],
    formCue: 'Keep body straight. Lower chest past 90° elbow bend, then lock out.',
    cameraPlacement: 'Side view, propped on the floor, 6–8 ft away',
    cameraDistance: '6–8 ft away',
    cameraHeight: 'Floor level',
    cameraView: 'side',
    cameraViewLabel: 'Side view',
    downLabel: 'Chest down',
    upLabel: 'Full lockout',
  },
  pull_ups: {
    key: 'pull_ups',
    label: 'Pull Ups',
    shortLabel: 'Pull Ups',
    visibilityHint: 'Show head, shoulders, elbows, wrists, and hips clearly.',
    bodyPartsLabel: 'Head, arms & torso',
    requiredLandmarks: [0, 11, 12, 13, 14, 15, 16, 23, 24],
    formCue: 'Dead hang to start. Pull chin clearly above wrist level, then lower to full hang.',
    cameraPlacement: 'Front view, chest height, 7–10 ft away',
    cameraDistance: '7–10 ft away',
    cameraHeight: 'Chest height',
    cameraView: 'front',
    cameraViewLabel: 'Front view',
    downLabel: 'Dead hang',
    upLabel: 'Chin over bar',
  },
  chin_ups: {
    key: 'chin_ups',
    label: 'Chin Ups',
    shortLabel: 'Chin Ups',
    visibilityHint: 'Show head, shoulders, elbows, wrists, and hips clearly.',
    bodyPartsLabel: 'Head, arms & torso',
    requiredLandmarks: [0, 11, 12, 13, 14, 15, 16, 23, 24],
    formCue: 'Full arm extension at bottom. Pull chin past bar height, control down.',
    cameraPlacement: 'Front view, chest height, 7–10 ft away',
    cameraDistance: '7–10 ft away',
    cameraHeight: 'Chest height',
    cameraView: 'front',
    cameraViewLabel: 'Front view',
    downLabel: 'Full hang',
    upLabel: 'Chin over bar',
  },
  squats: {
    key: 'squats',
    label: 'Squats',
    shortLabel: 'Squats',
    visibilityHint: 'Show shoulders, hips, knees, and ankles in frame.',
    bodyPartsLabel: 'Full body (hips to ankles)',
    requiredLandmarks: [11, 23, 25, 27],
    formCue: 'Drop hips below parallel (knee angle < 95°), then stand tall.',
    cameraPlacement: '45° front-side view, hip height, 7–9 ft away',
    cameraDistance: '7–9 ft away',
    cameraHeight: 'Hip height',
    cameraView: 'angle45',
    cameraViewLabel: '45° side view',
    downLabel: 'Below parallel',
    upLabel: 'Stand tall',
  },
  sit_ups: {
    key: 'sit_ups',
    label: 'Sit Ups',
    shortLabel: 'Sit Ups',
    visibilityHint: 'Show shoulder, hip, knee, and ankle from the side.',
    bodyPartsLabel: 'Torso, hips & legs',
    requiredLandmarks: [11, 23, 25, 27],
    formCue: 'Lay back flat, curl torso up past 75° hip angle, lower back down.',
    cameraPlacement: 'Side view, floor level, 5–7 ft away',
    cameraDistance: '5–7 ft away',
    cameraHeight: 'Floor level',
    cameraView: 'side',
    cameraViewLabel: 'Side view',
    downLabel: 'Back down',
    upLabel: 'Sit up full',
  },
  lunges: {
    key: 'lunges',
    label: 'Lunges',
    shortLabel: 'Lunges',
    visibilityHint: 'Show shoulders, hips, both knees, and ankles.',
    bodyPartsLabel: 'Full body (both legs)',
    requiredLandmarks: [11, 23, 24, 25, 26, 27, 28],
    formCue: 'Drop back knee low (front knee < 95°), then drive back to standing.',
    cameraPlacement: 'Side or 45° view, hip height, 7–9 ft away',
    cameraDistance: '7–9 ft away',
    cameraHeight: 'Hip height',
    cameraView: 'angle45',
    cameraViewLabel: '45° side view',
    downLabel: 'Knee low',
    upLabel: 'Stand tall',
  },
  dips: {
    key: 'dips',
    label: 'Dips',
    shortLabel: 'Dips',
    visibilityHint: 'Show shoulders, elbows, wrists, and hips clearly.',
    bodyPartsLabel: 'Arms, shoulders & hips',
    requiredLandmarks: [11, 13, 15, 23],
    formCue: 'Lower until elbow hits 90° bend, press to full lockout.',
    cameraPlacement: 'Side view, waist height, 6–8 ft away',
    cameraDistance: '6–8 ft away',
    cameraHeight: 'Waist height',
    cameraView: 'side',
    cameraViewLabel: 'Side view',
    downLabel: '90° bend',
    upLabel: 'Lock out',
  },
  burpees: {
    key: 'burpees',
    label: 'Burpees',
    shortLabel: 'Burpees',
    visibilityHint: 'Show your entire body from head to feet standing and on floor.',
    bodyPartsLabel: 'Full body head to toe',
    requiredLandmarks: [0, 11, 23, 25, 27],
    formCue: 'Drop down to plank/chest near floor, snap back up, stand tall.',
    cameraPlacement: '45° wide view, waist height, 9–11 ft away',
    cameraDistance: '9–11 ft away',
    cameraHeight: 'Waist height',
    cameraView: 'angle45',
    cameraViewLabel: 'Wide 45° view',
    downLabel: 'Floor plank',
    upLabel: 'Full stand',
  },
};

export const EXERCISE_LIST: ExerciseSpec[] = Object.values(EXERCISES);

export function getExerciseLabel(key: ExerciseKey): string {
  return EXERCISES[key]?.label ?? key;
}

export function slugifyFilename(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'workout';
}
