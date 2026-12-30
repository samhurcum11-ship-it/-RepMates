import type { Channel, ChannelExerciseConfig, ChannelFrequency, ExerciseKey, WorkoutRecord } from '../types';

export const FREQUENCY_LABELS: Record<ChannelFrequency, string> = {
  daily: 'Daily',
  every_2_days: 'Every 2 Days',
  weekly: 'Weekly',
  monthly: 'Monthly',
  custom: 'Custom',
};

export function formatFrequencyLabel(
  frequency: ChannelFrequency,
  customIntervalDays?: number,
): string {
  if (frequency === 'custom') {
    const days = Math.max(1, customIntervalDays || 1);
    return days === 1 ? 'Daily (Custom)' : `Every ${days} Days`;
  }
  return FREQUENCY_LABELS[frequency];
}

export interface TimezoneOption {
  value: string;
  label: string;
}

export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  { value: 'Australia/Sydney', label: 'NSW / Sydney, Canberra (AEST/AEDT)' },
  { value: 'Australia/Melbourne', label: 'VIC / Melbourne (AEST/AEDT)' },
  { value: 'Australia/Brisbane', label: 'QLD / Brisbane (AEST)' },
  { value: 'Australia/Adelaide', label: 'SA / Adelaide (ACST/ACDT)' },
  { value: 'Australia/Darwin', label: 'NT / Darwin (ACST)' },
  { value: 'Australia/Perth', label: 'WA / Perth (AWST)' },
  { value: 'Australia/Hobart', label: 'TAS / Hobart (AEST/AEDT)' },
  { value: 'Pacific/Auckland', label: 'New Zealand / Auckland' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Asia/Tokyo', label: 'Japan / Tokyo (JST)' },
  { value: 'Europe/London', label: 'UK / London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Central Europe / Paris' },
  { value: 'Europe/Berlin', label: 'Central Europe / Berlin' },
  { value: 'America/New_York', label: 'US Eastern / New York' },
  { value: 'America/Chicago', label: 'US Central / Chicago' },
  { value: 'America/Denver', label: 'US Mountain / Denver' },
  { value: 'America/Los_Angeles', label: 'US Pacific / Los Angeles' },
  { value: 'America/Toronto', label: 'Canada Eastern / Toronto' },
  { value: 'UTC', label: 'UTC' },
];

export function formatTimezoneLabel(tz: string): string {
  const match = TIMEZONE_OPTIONS.find((opt) => opt.value === tz);
  if (match) return match.label;
  return tz.replace(/_/g, ' ').replace(/\//g, ' / ');
}

export function getTimezoneOptions(extraTimezones: Array<string | undefined>): TimezoneOption[] {
  const seen = new Set<string>(TIMEZONE_OPTIONS.map((o) => o.value));
  const extras: TimezoneOption[] = [];
  for (const tz of extraTimezones) {
    if (!tz || seen.has(tz) || !isValidTimezone(tz)) continue;
    seen.add(tz);
    extras.push({ value: tz, label: formatTimezoneLabel(tz) });
  }
  return [...extras, ...TIMEZONE_OPTIONS];
}

export function formatCurrentTimeInTz(timezone: string, now: Date = new Date()): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone: safeTz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(now);
  } catch {
    return '';
  }
}

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns YYYY-MM-DD in the given IANA timezone.
 */
export function getDateKeyInTz(date: Date, timezone: string): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function addMonthsToDateKey(dateKey: string, months: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  const yy = target.getUTCFullYear();
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeDueDateFromStart(
  periodKey: string,
  frequency: ChannelFrequency,
  customIntervalDays?: number,
): string {
  if (frequency === 'daily') {
    return periodKey;
  }
  if (frequency === 'every_2_days') {
    return addDaysToDateKey(periodKey, 1);
  }
  if (frequency === 'weekly') {
    return addDaysToDateKey(periodKey, 6);
  }
  if (frequency === 'custom') {
    const days = Math.max(1, Math.min(365, Math.round(customIntervalDays || 1)));
    return addDaysToDateKey(periodKey, days - 1);
  }
  // Monthly: ends day before next month's anchor date
  return addDaysToDateKey(addMonthsToDateKey(periodKey, 1), -1);
}

export function computeInitialPeriod(
  timezone: string,
  frequency: ChannelFrequency,
  customIntervalDays?: number,
  now: Date = new Date(),
): { anchorDate: string; periodKey: string; dueDate: string } {
  const startKey = getDateKeyInTz(now, timezone);
  const dueDate = computeDueDateFromStart(startKey, frequency, customIntervalDays);
  return { anchorDate: startKey, periodKey: startKey, dueDate };
}

export function computeNextPeriod(
  prevPeriodKey: string,
  frequency: ChannelFrequency,
  customIntervalDays?: number,
): { periodKey: string; dueDate: string } {
  let nextStart: string;
  if (frequency === 'daily') {
    nextStart = addDaysToDateKey(prevPeriodKey, 1);
  } else if (frequency === 'every_2_days') {
    nextStart = addDaysToDateKey(prevPeriodKey, 2);
  } else if (frequency === 'weekly') {
    nextStart = addDaysToDateKey(prevPeriodKey, 7);
  } else if (frequency === 'custom') {
    const days = Math.max(1, Math.min(365, Math.round(customIntervalDays || 1)));
    nextStart = addDaysToDateKey(prevPeriodKey, days);
  } else {
    nextStart = addMonthsToDateKey(prevPeriodKey, 1);
  }
  return {
    periodKey: nextStart,
    dueDate: computeDueDateFromStart(nextStart, frequency, customIntervalDays),
  };
}

/**
 * Returns the UTC timestamp for the end of `dateKey` (23:59:59.999) in `timezone`.
 */
export function getEndOfDayTimestampInTz(dateKey: string, timezone: string): number {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  const nextDayKey = addDaysToDateKey(dateKey, 1);
  const [y, m, d] = nextDayKey.split('-').map(Number);

  // Iterative offset refinement handles DST transitions cleanly
  let guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(guess));

    const py = Number(parts.find((p) => p.type === 'year')?.value ?? y);
    const pm = Number(parts.find((p) => p.type === 'month')?.value ?? m);
    const pd = Number(parts.find((p) => p.type === 'day')?.value ?? d);
    let ph = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    if (ph === 24) ph = 0;
    const pmin = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const psec = Number(parts.find((p) => p.type === 'second')?.value ?? 0);

    const renderedAsUtc = Date.UTC(py, pm - 1, pd, ph, pmin, psec);
    const desiredAsUtc = Date.UTC(y, m - 1, d, 0, 0, 0);
    guess += desiredAsUtc - renderedAsUtc;
  }
  return guess - 1;
}

function formatDurationMs(diff: number): string {
  const totalSeconds = Math.max(0, Math.floor(diff / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (days >= 1) {
    return `${days}d ${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function formatTimeLeft(
  dueDateKey: string,
  timezone: string,
  nowMs: number = Date.now(),
): {
  label: string;
  isUrgent: boolean;
  isExpired: boolean;
  msLeft: number;
} {
  if (!dueDateKey) {
    return { label: 'Not started', isUrgent: false, isExpired: false, msLeft: 0 };
  }
  const endMs = getEndOfDayTimestampInTz(dueDateKey, timezone);
  const diff = endMs - nowMs;
  if (diff <= 0) {
    return { label: 'Ended', isUrgent: true, isExpired: true, msLeft: 0 };
  }
  const hoursLeft = diff / 3_600_000;
  return {
    label: `${formatDurationMs(diff)} left`,
    isUrgent: hoursLeft < 4,
    isExpired: false,
    msLeft: diff,
  };
}

/**
 * Countdown until the next period starts (1ms after currentPeriodDueDate ends in creator's timezone).
 */
export function formatNextPeriodCountdown(
  dueDateKey: string,
  timezone: string,
  nowMs: number = Date.now(),
): {
  label: string;
  nextStartDateKey: string;
  msUntilNext: number;
} {
  if (!dueDateKey) {
    return { label: 'Not started', nextStartDateKey: '', msUntilNext: 0 };
  }
  const nextStartDateKey = addDaysToDateKey(dueDateKey, 1);
  const nextStartMs = getEndOfDayTimestampInTz(dueDateKey, timezone) + 1;
  const diff = nextStartMs - nowMs;
  if (diff <= 0) {
    return { label: 'Starting now', nextStartDateKey, msUntilNext: 0 };
  }
  return {
    label: `Next period in ${formatDurationMs(diff)}`,
    nextStartDateKey,
    msUntilNext: diff,
  };
}

export function formatDateShort(dateKey: string): string {
  if (!dateKey) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export interface ChannelRolloverPatch {
  currentPeriodKey: string;
  currentPeriodDueDate: string;
  lastEvaluatedPeriodKey: string;
  exercises: ChannelExerciseConfig[];
  streak: number;
  creatorProgressPeriod: string;
  friendProgressPeriod: string;
  creatorCompletedExercises: string[];
  friendCompletedExercises: string[];
  creatorDonePeriod: string;
  friendDonePeriod: string;
  creatorRepsDone: number;
  friendRepsDone: number;
}

export function isChannelPeriodExpired(
  channel: Pick<Channel, 'currentPeriodKey' | 'currentPeriodDueDate' | 'timezone'>,
  nowMs: number = Date.now(),
): boolean {
  if (!channel.currentPeriodKey || !channel.currentPeriodDueDate) return false;
  return nowMs > getEndOfDayTimestampInTz(channel.currentPeriodDueDate, channel.timezone);
}

export function getStoredRepsForMember(channel: Channel, isCreator: boolean): number {
  const progPeriod = isCreator ? channel.creatorProgressPeriod : channel.friendProgressPeriod;
  if (progPeriod !== channel.currentPeriodKey) return 0;
  const raw = isCreator ? channel.creatorRepsDone : channel.friendRepsDone;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw);
  }
  const doneList = isCreator ? channel.creatorCompletedExercises : channel.friendCompletedExercises;
  if (doneList.length > 0) {
    return channel.exercises
      .filter((e) => doneList.includes(e.exercise))
      .reduce((sum, e) => sum + e.currentReps, 0);
  }
  return 0;
}

function getWorkoutDate(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  const obj = ts as { toDate?: () => Date; seconds?: number };
  if (typeof obj.toDate === 'function') {
    const d = obj.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof obj.seconds === 'number') {
    const d = new Date(obj.seconds * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Total reps logged in `workouts` for `exercise` inside the channel's active period window
 * (in the channel creator's timezone). Used to credit already-done reps toward newly started challenges.
 */
export function getWorkoutRepsInChannelPeriod(
  channel: Pick<Channel, 'currentPeriodKey' | 'currentPeriodDueDate' | 'timezone'>,
  exercise: ExerciseKey,
  workouts: WorkoutRecord[],
): number {
  if (!channel.currentPeriodKey || !channel.currentPeriodDueDate) return 0;
  let sum = 0;
  for (const w of workouts) {
    if (w.exercise !== exercise) continue;
    const d = getWorkoutDate(w.createdAt);
    const wDateKey = d ? getDateKeyInTz(d, channel.timezone) : w.dateKey;
    if (!wDateKey) continue;
    if (wDateKey >= channel.currentPeriodKey && wDateKey <= channel.currentPeriodDueDate) {
      sum += Math.max(0, Math.round(w.reps || 0));
    }
  }
  return sum;
}

/**
 * Evaluates whether an active channel's current period has expired in the creator's timezone.
 * If BOTH finished the period, streak stays intact and reps increase by increment (capped at maxReps).
 * If EITHER missed, streak resets to 0 and rep targets STAY THE SAME.
 */
export function evaluateChannelRollover(
  channel: Channel,
  now: Date = new Date(),
): ChannelRolloverPatch | null {
  if (channel.status !== 'active' || !channel.currentPeriodKey || !channel.currentPeriodDueDate) {
    return null;
  }
  const todayInCreatorTz = getDateKeyInTz(now, channel.timezone);
  if (todayInCreatorTz <= channel.currentPeriodDueDate) {
    return null;
  }

  const bothFinishedPrev = channel.streakCreditedPeriod === channel.currentPeriodKey;
  const nextStreak = bothFinishedPrev ? channel.streak : 0;
  const nextExercises: ChannelExerciseConfig[] = channel.exercises.map((ex) => {
    if (!bothFinishedPrev) {
      return { ...ex }; // Rep target stays the same when missed
    }
    const nextReps = ex.currentReps + ex.increment;
    return {
      ...ex,
      currentReps: Math.max(1, nextReps),
    };
  });

  // Advance to the next active period that is not already in the past
  let nextPeriod = computeNextPeriod(
    channel.currentPeriodKey,
    channel.frequency,
    channel.customIntervalDays,
  );
  let missedExtraPeriod = false;
  let guard = 0;
  while (nextPeriod.dueDate < todayInCreatorTz && guard < 366) {
    missedExtraPeriod = true;
    nextPeriod = computeNextPeriod(
      nextPeriod.periodKey,
      channel.frequency,
      channel.customIntervalDays,
    );
    guard += 1;
  }

  return {
    currentPeriodKey: nextPeriod.periodKey,
    currentPeriodDueDate: nextPeriod.dueDate,
    lastEvaluatedPeriodKey: channel.currentPeriodKey,
    exercises: nextExercises,
    streak: missedExtraPeriod ? 0 : nextStreak,
    creatorProgressPeriod: '',
    friendProgressPeriod: '',
    creatorCompletedExercises: [],
    friendCompletedExercises: [],
    creatorDonePeriod: '',
    friendDonePeriod: '',
    creatorRepsDone: 0,
    friendRepsDone: 0,
  };
}
