export type ExerciseKey =
  | 'push_ups'
  | 'pull_ups'
  | 'chin_ups'
  | 'squats'
  | 'sit_ups'
  | 'lunges'
  | 'dips'
  | 'burpees';

export type ChannelFrequency = 'daily' | 'every_2_days' | 'weekly' | 'monthly' | 'custom';

export type ChannelStatus = 'pending' | 'active' | 'declined' | 'paused' | 'archived';

export type FriendshipStatus = 'pending' | 'accepted' | 'declined';

export type AppPage =
  | 'home'
  | 'challenges'
  | 'channels'
  | 'new-channel'
  | 'collage'
  | 'friends'
  | 'profile';

export const EXERCISE_KEYS: ExerciseKey[] = [
  'push_ups',
  'pull_ups',
  'chin_ups',
  'squats',
  'sit_ups',
  'lunges',
  'dips',
  'burpees',
];

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const FRIEND_CODE_REGEX = /^[A-Z0-9]{8}$/;

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  friendCode: string;
  timezone: string;
  personalBests: Partial<Record<ExerciseKey, number>>;
  badges: string[];
  totalWorkouts: number;
  totalReps: number;
  bestStreak: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendCodeDoc {
  uid: string;
  displayName: string;
  photoURL: string;
  createdAt?: unknown;
}

export interface Friendship {
  id: string;
  userIds: string[];
  requesterId: string;
  recipientId: string;
  requesterName: string;
  requesterPhoto: string;
  requesterCode: string;
  recipientName: string;
  recipientPhoto: string;
  recipientCode: string;
  status: FriendshipStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChannelExerciseConfig {
  exercise: ExerciseKey;
  startReps: number;
  currentReps: number;
  increment: number;
  maxReps: number; // 0 = no maximum
}

export interface Channel {
  id: string;
  name: string;
  creatorId: string;
  friendId: string;
  participantIds: string[];
  creatorName: string;
  creatorPhoto: string;
  friendName: string;
  friendPhoto: string;
  timezone: string;
  frequency: ChannelFrequency;
  customIntervalDays?: number;
  restDays: number[]; // legacy empty array kept for existing docs
  exercises: ChannelExerciseConfig[];
  status: ChannelStatus;
  streak: number;
  bestStreak: number;
  anchorDate: string;
  currentPeriodKey: string;
  currentPeriodDueDate: string;
  lastEvaluatedPeriodKey: string;
  streakCreditedPeriod: string;
  creatorProgressPeriod: string;
  friendProgressPeriod: string;
  creatorCompletedExercises: ExerciseKey[];
  friendCompletedExercises: ExerciseKey[];
  creatorDonePeriod: string;
  friendDonePeriod: string;
  creatorRepsDone?: number;
  friendRepsDone?: number;
  totalCompletedPeriods: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChannelLog {
  id: string;
  channelId: string;
  userId: string;
  userName: string;
  exercise: ExerciseKey;
  repsCompleted: number;
  targetReps: number;
  periodKey: string;
  durationSec: number;
  recorded: boolean;
  createdAt?: unknown;
}

export interface CollagePhoto {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhoto: string;
  visibleTo: string[];
  exercise: ExerciseKey;
  reps: number;
  durationSec: number;
  channelNames: string[];
  photoDataUrl: string;
  dateKey: string;
  createdAt?: unknown;
}

export interface ActivityItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhoto: string;
  visibleTo: string[];
  exercise: ExerciseKey;
  reps: number;
  durationSec: number;
  channelNames: string[];
  isPersonalBest: boolean;
  dateKey: string;
  createdAt?: unknown;
}

export interface WorkoutRecord {
  id: string;
  userId: string;
  exercise: ExerciseKey;
  reps: number;
  durationSec: number;
  completedChannelIds: string[];
  isPersonalBest: boolean;
  dateKey: string;
  createdAt?: unknown;
}

export interface SharedSetTarget {
  channelId: string;
  channelName: string;
  friendId: string;
  friendName: string;
  friendPhoto: string;
  targetReps: number;
  totalTargetReps?: number;
  alreadyDoneReps?: number;
  currentStreak: number;
  periodKey: string;
}

export interface CompletedChannelClip {
  channelId: string;
  channelName: string;
  friendId: string;
  friendName: string;
  friendPhoto: string;
  targetReps: number;
  reachedAtSec: number;
  blob: Blob | null;
  mimeType: string;
  fileName: string;
  streakAfter: number;
  bothCompleted: boolean;
}

export interface WorkoutSummaryResult {
  exercise: ExerciseKey;
  totalReps: number;
  durationSec: number;
  isPersonalBest: boolean;
  previousBest: number;
  newBadges: string[];
  completedClips: CompletedChannelClip[];
  fullVideoBlob: Blob | null;
  fullVideoMimeType: string;
  encouragement: string;
}
