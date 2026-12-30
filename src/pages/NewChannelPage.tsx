import { ArrowLeft, Check, Clock, Loader2, Users } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { CameraGuideDiagram } from '../components/CameraGuideVisual';
import { useApp } from '../context/AppContext';
import { EXERCISE_LIST } from '../lib/exercises';
import {
  formatCurrentTimeInTz,
  formatFrequencyLabel,
  formatTimezoneLabel,
  FREQUENCY_LABELS,
  getBrowserTimezone,
  getTimezoneOptions,
} from '../lib/periods';
import type { ChannelFrequency, ExerciseKey } from '../types';

interface NewChannelPageProps {
  defaultFriendUid?: string;
  onBack: () => void;
  onCreated: () => void;
  onGoToFriends: () => void;
}

const DEFAULT_START_REPS: Record<ExerciseKey, number> = {
  push_ups: 15,
  pull_ups: 5,
  chin_ups: 5,
  squats: 20,
  sit_ups: 20,
  lunges: 12,
  dips: 8,
  burpees: 8,
};

const DEFAULT_INC_REPS: Record<ExerciseKey, number> = {
  push_ups: 2,
  pull_ups: 1,
  chin_ups: 1,
  squats: 2,
  sit_ups: 2,
  lunges: 2,
  dips: 1,
  burpees: 1,
};

export function NewChannelPage({
  defaultFriendUid,
  onBack,
  onCreated,
  onGoToFriends,
}: NewChannelPageProps) {
  const { acceptedFriends, createChannel, profile } = useApp();

  const [friendUid, setFriendUid] = useState(defaultFriendUid || acceptedFriends[0]?.uid || '');
  const [exercise, setExercise] = useState<ExerciseKey>('push_ups');
  const [name, setName] = useState('');
  const [startReps, setStartReps] = useState(DEFAULT_START_REPS.push_ups);
  const [increment, setIncrement] = useState(DEFAULT_INC_REPS.push_ups);
  const [frequency, setFrequency] = useState<ChannelFrequency>('daily');
  const [customDays, setCustomDays] = useState(3);
  const [timezone, setTimezone] = useState(() => profile?.timezone || getBrowserTimezone());
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const tzOptions = getTimezoneOptions([timezone, profile?.timezone, getBrowserTimezone()]);
  const currentTimeInSelectedTz = formatCurrentTimeInTz(timezone);

  const effectiveFriendUid = acceptedFriends.some((f) => f.uid === friendUid)
    ? friendUid
    : defaultFriendUid && acceptedFriends.some((f) => f.uid === defaultFriendUid)
      ? defaultFriendUid
      : acceptedFriends[0]?.uid || '';
  const selectedFriend = acceptedFriends.find((f) => f.uid === effectiveFriendUid);
  const selectedExerciseSpec = EXERCISE_LIST.find((e) => e.key === exercise)!;

  const handleSelectExercise = (key: ExerciseKey) => {
    setExercise(key);
    setStartReps(DEFAULT_START_REPS[key]);
    setIncrement(DEFAULT_INC_REPS[key]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedFriend) {
      setError('Choose a friend to challenge first.');
      return;
    }

    const firstWord = selectedFriend.displayName.trim().split(/\s+/)[0] || 'Friend';
    const cleanName = name.trim() || `${selectedExerciseSpec.label} with ${firstWord}`;
    const safeStart = Number.isFinite(startReps) ? startReps : DEFAULT_START_REPS[exercise];
    const safeInc = Number.isFinite(increment) ? increment : 0;
    const safeCustomDays = Math.max(
      1,
      Math.min(365, Math.round(Number.isFinite(customDays) && customDays > 0 ? customDays : 1)),
    );

    if (frequency === 'custom' && (!Number.isFinite(customDays) || customDays < 1 || customDays > 365)) {
      setError('Enter a custom repeat interval between 1 and 365 days.');
      return;
    }

    setSubmitting(true);
    try {
      await createChannel({
        name: cleanName.slice(0, 60),
        friend: {
          uid: selectedFriend.uid,
          displayName: selectedFriend.displayName,
          photoURL: selectedFriend.photoURL,
        },
        exercise: {
          exercise,
          startReps: Math.max(1, Math.min(500, Math.round(safeStart))),
          increment: Math.max(0, Math.min(200, Math.round(safeInc))),
          maxReps: 0,
        },
        frequency,
        customIntervalDays: frequency === 'custom' ? safeCustomDays : undefined,
        timezone,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create challenge.');
    } finally {
      setSubmitting(false);
    }
  };

  const scheduleSummary =
    frequency === 'daily'
      ? '1 day per period'
      : frequency === 'every_2_days'
        ? '2 days per period'
        : frequency === 'weekly'
          ? '7 days per period'
          : frequency === 'monthly'
            ? '1 month per period'
            : `${Math.max(1, Math.round(customDays || 1))} ${Math.round(customDays || 1) === 1 ? 'day' : 'days'} per period`;

  return (
    <div className="space-y-6 pb-10 max-w-4xl mx-auto">
      <header className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8F98A6] hover:text-[#F4F6F8] cursor-pointer min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Add
        </button>
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
            New Challenge
          </h1>
          <p className="text-sm text-[#8F98A6] mt-1.5">
            One exercise per challenge. Both players have until 12:00 AM midnight in {formatTimezoneLabel(timezone)}.
          </p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Choose Friend */}
        <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-wide">1. Choose Friend</h2>
            {acceptedFriends.length > 0 && (
              <span className="text-xs text-[#8F98A6] font-mono tabular-nums">
                {acceptedFriends.length} available
              </span>
            )}
          </div>

          {acceptedFriends.length === 0 ? (
            <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-6 text-center space-y-3">
              <Users className="w-8 h-8 text-[#FF5A1F] mx-auto" />
              <p className="text-sm font-semibold text-[#F4F6F8]">No accepted friends yet</p>
              <p className="text-xs text-[#8F98A6] max-w-sm mx-auto">
                Add a friend using their friend code first. Once they accept, you can pick them right here.
              </p>
              <button
                type="button"
                onClick={onGoToFriends}
                className="min-h-[44px] px-5 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm cursor-pointer"
              >
                Go to Friends
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {acceptedFriends.map((f) => {
                const selected = effectiveFriendUid === f.uid;
                return (
                  <button
                    key={f.uid}
                    type="button"
                    onClick={() => setFriendUid(f.uid)}
                    className={`min-h-[60px] px-4 py-2.5 rounded-2xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#F4F6F8]'
                        : 'bg-[#090A0C] border-[#252A33] text-[#F4F6F8] hover:border-[#3A414E]'
                    }`}
                  >
                    <Avatar src={f.photoURL} name={f.displayName} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">{f.displayName}</p>
                      <p className="text-xs font-mono text-[#8F98A6]">{f.friendCode}</p>
                    </div>
                    {selected && <Check className="w-5 h-5 text-[#FF5A1F] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Choose ONE Exercise */}
        <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-wide">2. Choose One Exercise</h2>
            <span className="text-xs text-[#8F98A6]">To track another exercise, make a new challenge.</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {EXERCISE_LIST.map((ex) => {
              const active = exercise === ex.key;
              return (
                <button
                  key={ex.key}
                  type="button"
                  onClick={() => handleSelectExercise(ex.key)}
                  className={`min-h-[58px] p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C8F135]/15 border-[#C8F135] text-[#F4F6F8]'
                      : 'bg-[#090A0C] border-[#252A33] text-[#8F98A6] hover:text-[#F4F6F8] hover:border-[#3A414E]'
                  }`}
                >
                  <span className="text-sm font-bold text-[#F4F6F8]">{ex.label}</span>
                  <span className={`text-[11px] ${active ? 'text-[#C8F135]' : 'text-[#8F98A6]'}`}>
                    {ex.cameraViewLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Preview camera setup diagram for the chosen exercise */}
          <CameraGuideDiagram exercise={exercise} />
        </section>

        {/* 3. Reps, Name & Schedule */}
        <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-5">
          <h2 className="font-display text-2xl font-bold tracking-wide">3. Reps & Schedule</h2>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#8F98A6]">
              Challenge Name <span className="font-normal">(Optional)</span>
            </span>
            <input
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                selectedFriend
                  ? `${selectedExerciseSpec.label} with ${selectedFriend.displayName.split(' ')[0]}`
                  : `Daily ${selectedExerciseSpec.label}`
              }
              className="w-full min-h-[48px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-4 text-sm text-[#F4F6F8] placeholder:text-[#8F98A6]/55"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#8F98A6]">Start Reps</span>
              <input
                type="number"
                min={1}
                max={500}
                value={startReps}
                onChange={(e) => setStartReps(Number(e.target.value))}
                className="w-full min-h-[48px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-3 font-mono text-base font-bold tabular-nums"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#8F98A6]">+ Add Each Time</span>
              <input
                type="number"
                min={0}
                max={200}
                value={increment}
                onChange={(e) => setIncrement(Number(e.target.value))}
                className="w-full min-h-[48px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-3 font-mono text-base font-bold tabular-nums"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#8F98A6]">How Often</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(['daily', 'every_2_days', 'weekly', 'monthly', 'custom'] as ChannelFrequency[]).map((freq) => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setFrequency(freq)}
                  className={`min-h-[46px] px-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    frequency === freq
                      ? 'bg-[#F4F6F8] border-[#F4F6F8] text-[#090A0C]'
                      : 'bg-[#090A0C] border-[#252A33] text-[#8F98A6] hover:text-[#F4F6F8]'
                  }`}
                >
                  {FREQUENCY_LABELS[freq]}
                </button>
              ))}
            </div>

            {frequency === 'custom' && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-sm text-[#C7CDD6]">Every</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(Number(e.target.value))}
                  aria-label="Custom interval in days"
                  className="w-24 min-h-[46px] bg-[#090A0C] border border-[#FF5A1F] focus:outline-none rounded-xl px-3 font-mono text-base font-bold text-center tabular-nums"
                />
                <span className="text-sm text-[#C7CDD6]">
                  {Math.round(customDays || 1) === 1 ? 'day' : 'days'}
                </span>
              </div>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#8F98A6] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#FF7A3D]" />
              Midnight Cutoff Time Zone (12:00 AM)
            </span>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-[48px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-4 text-sm text-[#F4F6F8] cursor-pointer"
            >
              {tzOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#8F98A6]">
              {currentTimeInSelectedTz
                ? `Time there right now: ${currentTimeInSelectedTz}. `
                : ''}
              Both players have until 12:00 AM midnight in this time zone.
            </p>
          </label>

          <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-4 text-xs text-[#8F98A6] leading-relaxed">
            <p className="text-[#F4F6F8] font-semibold mb-1">
              {formatFrequencyLabel(frequency, customDays)} · {scheduleSummary} · Until 12:00 AM midnight
            </p>
            <p>
              Periods begin on the day your friend accepts and reset at 12:00 AM midnight in {formatTimezoneLabel(timezone)}. Finish early and the challenge stays locked until the next period starts. Both must finish before midnight to keep and grow the streak.
            </p>
          </div>
        </section>

        {error && (
          <div className="bg-[#FF5A1F]/12 border border-[#FF5A1F]/50 rounded-2xl px-4 py-3 text-sm font-semibold text-[#FF7A3D]">
            {error}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex-1 min-h-[52px] rounded-2xl bg-[#191D24] border border-[#252A33] text-[#F4F6F8] font-semibold cursor-pointer hover:bg-[#252A33]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || acceptedFriends.length === 0}
            className="flex-[2] min-h-[52px] rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] disabled:opacity-45 text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Send Challenge Invite
          </button>
        </div>
      </form>
    </div>
  );
}
