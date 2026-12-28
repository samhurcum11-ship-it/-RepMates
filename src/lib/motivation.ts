import type { UserProfile } from '../types';

export interface BadgeDef {
  id: string;
  label: string;
  description: string;
  requirementLabel: string;
}

export const BADGE_DEFS: BadgeDef[] = [
  {
    id: 'first_set',
    label: 'First Rep Logged',
    description: 'Finished your very first tracked workout set.',
    requirementLabel: '1 workout',
  },
  {
    id: 'five_sets',
    label: 'Showing Up',
    description: 'Completed 5 tracked workout sessions.',
    requirementLabel: '5 workouts',
  },
  {
    id: 'twenty_five_sets',
    label: 'Iron Habit',
    description: 'Completed 25 tracked workout sessions.',
    requirementLabel: '25 workouts',
  },
  {
    id: 'hundred_reps',
    label: 'Century Club',
    description: 'Logged 100 total counted full reps.',
    requirementLabel: '100 total reps',
  },
  {
    id: 'thousand_reps',
    label: 'Relentless',
    description: 'Logged 1,000 total counted full reps.',
    requirementLabel: '1,000 total reps',
  },
  {
    id: 'streak_3',
    label: 'Spark Lit',
    description: 'Reached a 3-period dual streak with a friend.',
    requirementLabel: '3 streak',
  },
  {
    id: 'streak_7',
    label: 'Locked In',
    description: 'Reached a 7-period dual streak with a friend.',
    requirementLabel: '7 streak',
  },
  {
    id: 'streak_14',
    label: 'Two Weeks Deep',
    description: 'Reached a 14-period dual streak with a friend.',
    requirementLabel: '14 streak',
  },
  {
    id: 'streak_30',
    label: 'Unbreakable Pact',
    description: 'Reached a 30-period dual streak with a friend.',
    requirementLabel: '30 streak',
  },
  {
    id: 'first_pb',
    label: 'New Ceiling',
    description: 'Set a personal best rep count in an exercise.',
    requirementLabel: '1 personal best',
  },
];

export function evaluateNewBadges(
  profile: Pick<UserProfile, 'badges' | 'totalWorkouts' | 'totalReps' | 'bestStreak'>,
  isPersonalBest: boolean,
): string[] {
  const existing = new Set(profile.badges ?? []);
  const unlocked: string[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !existing.has(id)) {
      unlocked.push(id);
    }
  };

  check('first_set', profile.totalWorkouts >= 1);
  check('five_sets', profile.totalWorkouts >= 5);
  check('twenty_five_sets', profile.totalWorkouts >= 25);
  check('hundred_reps', profile.totalReps >= 100);
  check('thousand_reps', profile.totalReps >= 1000);
  check('streak_3', profile.bestStreak >= 3);
  check('streak_7', profile.bestStreak >= 7);
  check('streak_14', profile.bestStreak >= 14);
  check('streak_30', profile.bestStreak >= 30);
  check('first_pb', isPersonalBest);

  return unlocked;
}

export function getBadgeById(id: string): BadgeDef | undefined {
  return BADGE_DEFS.find((b) => b.id === id);
}

const DAILY_LINES = [
  'Show up before doubt wakes up.',
  'Every full rep is a promise kept.',
  'One set now protects the streak tonight.',
  'Your friend is counting on your video.',
  'Clean depth. Full lockout. No shortcuts.',
  'Small targets climbed daily build serious strength.',
];

const WIN_LINES = [
  'Every rep counted. Send the proof.',
  'Locked in. Your streak flame just grew stronger.',
  'No half reps, no excuses. Job done.',
  'Clean work. Logged in your activity feed.',
];

export function getDailyMotivation(seed = new Date().getDate()): string {
  return DAILY_LINES[seed % DAILY_LINES.length];
}

export function getCompletionMessage(
  isPersonalBest: boolean,
  streakExtendedCount: number,
  seed = Date.now(),
): string {
  if (streakExtendedCount > 0) {
    return `Both friends finished! ${streakExtendedCount === 1 ? 'Your challenge streak' : `${streakExtendedCount} challenge streaks`} just climbed.`;
  }
  if (isPersonalBest) {
    return 'New personal best! You just moved your ceiling higher.';
  }
  return WIN_LINES[Math.abs(seed) % WIN_LINES.length];
}
