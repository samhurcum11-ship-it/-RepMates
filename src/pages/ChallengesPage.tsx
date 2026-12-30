import { Camera, Check, Clock, Flame, Lock, Play, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { getExerciseLabel } from '../lib/exercises';
import {
  formatDateShort,
  formatFrequencyLabel,
  formatNextPeriodCountdown,
  formatTimeLeft,
  formatTimezoneLabel,
  getStoredRepsForMember,
  isChannelPeriodExpired,
} from '../lib/periods';
import type { ExerciseKey, SharedSetTarget } from '../types';

interface ChallengesPageProps {
  onStartWorkout: (exercise: ExerciseKey, targets: SharedSetTarget[], fromStreak?: boolean) => void;
  onOpenNewChannel: () => void;
}

export function ChallengesPage({ onStartWorkout, onOpenNewChannel }: ChallengesPageProps) {
  const {
    channels,
    activeChannels,
    incomingChannels,
    outgoingPendingChannels,
    firebaseUser,
    respondToChannel,
    deleteChannel,
    togglePauseChannel,
    restoreChannel,
  } = useApp();
  const uid = firebaseUser?.uid ?? '';
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showPicker, setShowPicker] = useState(false);

  // Live countdown tick (every second when locked or under an hour, crisp updates!)
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pausedChannels = useMemo(
    () => channels.filter((c) => c.status === 'paused'),
    [channels],
  );

  const archivedChannels = useMemo(
    () => channels.filter((c) => c.status === 'archived'),
    [channels],
  );

  const enriched = useMemo(() => {
    return activeChannels.map((ch) => {
      const isCreator = ch.creatorId === uid;
      const friendName = isCreator ? ch.friendName : ch.creatorName;
      const friendPhoto = isCreator ? ch.friendPhoto : ch.creatorPhoto;
      const friendId = isCreator ? ch.friendId : ch.creatorId;

      const myProgPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
      const friendProgPeriod = isCreator ? ch.friendProgressPeriod : ch.creatorProgressPeriod;

      const myCompletedExercises =
        myProgPeriod === ch.currentPeriodKey
          ? isCreator
            ? ch.creatorCompletedExercises
            : ch.friendCompletedExercises
          : [];
      const friendCompletedExercises =
        friendProgPeriod === ch.currentPeriodKey
          ? isCreator
            ? ch.friendCompletedExercises
            : ch.creatorCompletedExercises
          : [];

      const totalTargetReps = ch.exercises.reduce((sum, e) => sum + e.currentReps, 0);
      const myDoneAll = ch.exercises.every((e) => myCompletedExercises.includes(e.exercise));
      const friendDoneAll = ch.exercises.every((e) => friendCompletedExercises.includes(e.exercise));
      const myDoneReps = myDoneAll
        ? totalTargetReps
        : Math.min(totalTargetReps, getStoredRepsForMember(ch, isCreator));
      const friendDoneReps = friendDoneAll
        ? totalTargetReps
        : Math.min(totalTargetReps, getStoredRepsForMember(ch, !isCreator));

      const repsLeft = Math.max(0, totalTargetReps - myDoneReps);
      const bothDone = myDoneAll && friendDoneAll;
      const isExpired = isChannelPeriodExpired(ch, nowMs);
      const timeLeft = formatTimeLeft(ch.currentPeriodDueDate, ch.timezone, nowMs);
      const nextPeriod = formatNextPeriodCountdown(ch.currentPeriodDueDate, ch.timezone, nowMs);

      return {
        channel: ch,
        friendId,
        friendName,
        friendPhoto,
        myCompletedExercises,
        friendCompletedExercises,
        totalTargetReps,
        myDoneReps,
        friendDoneReps,
        repsLeft,
        myDoneAll,
        friendDoneAll,
        bothDone,
        isExpired,
        timeLeft,
        nextPeriod,
      };
    });
  }, [activeChannels, uid, nowMs]);

  const sharedGroups = useMemo(() => {
    const map = new Map<ExerciseKey, SharedSetTarget[]>();
    for (const item of enriched) {
      const ch = item.channel;
      if (!ch.currentPeriodKey || item.isExpired) continue;
      for (const ex of ch.exercises) {
        if (item.myCompletedExercises.includes(ex.exercise)) continue;
        const alreadyDone = Math.min(ex.currentReps, item.myDoneReps);
        const remaining = Math.max(0, ex.currentReps - alreadyDone);
        if (remaining === 0) continue;
        const arr = map.get(ex.exercise) ?? [];
        arr.push({
          channelId: ch.id,
          channelName: ch.name,
          friendId: item.friendId,
          friendName: item.friendName,
          friendPhoto: item.friendPhoto,
          targetReps: remaining,
          totalTargetReps: ex.currentReps,
          alreadyDoneReps: alreadyDone,
          currentStreak: ch.streak,
          periodKey: ch.currentPeriodKey,
        });
        map.set(ex.exercise, arr);
      }
    }
    return Array.from(map.entries()).map(([exercise, targets]) => ({
      exercise,
      targets: targets.sort((a, b) => a.targetReps - b.targetReps),
    }));
  }, [enriched]);

  const hasAnyChallenges =
    enriched.length > 0 ||
    incomingChannels.length > 0 ||
    outgoingPendingChannels.length > 0 ||
    pausedChannels.length > 0 ||
    archivedChannels.length > 0;

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
            Streak
          </h1>
          <p className="text-sm text-[#8F98A6] mt-1.5">
            Your challenges, pending invites, and live streak progress.
          </p>
        </div>

        {sharedGroups.length > 0 && (
          <button
            type="button"
            onClick={() => setShowPicker(true)}
            className="min-h-[48px] px-5 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            Do Challenges
          </button>
        )}
      </header>

      {/* Incoming challenge invites (not started yet — ready to accept & start) */}
      {incomingChannels.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#FF7A3D]">
            Invites to Accept ({incomingChannels.length})
          </h2>
          <div className="space-y-3">
            {incomingChannels.map((ch) => (
              <div
                key={ch.id}
                className="bg-[#12151A] border border-[#FF5A1F]/45 rounded-3xl p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <Avatar src={ch.creatorPhoto} name={ch.creatorName} size="lg" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-2xl font-bold leading-none truncate">{ch.name}</h3>
                    <p className="text-xs text-[#8F98A6] mt-1">
                      From {ch.creatorName} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)} · Until 12:00 AM midnight ({formatTimezoneLabel(ch.timezone)})
                    </p>
                  </div>
                </div>
                <div className="text-xs text-[#C7CDD6] space-y-1">
                  {ch.exercises.map((e) => (
                    <p key={e.exercise}>
                      {getExerciseLabel(e.exercise)}: start {e.startReps} reps, +{e.increment} each period
                    </p>
                  ))}
                  <p className="text-[#8F98A6]">Not started yet — tap Accept &amp; Start to begin your streak.</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => respondToChannel(ch, false)}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#F4F6F8] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#252A33]"
                  >
                    <X className="w-4 h-4" />
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => respondToChannel(ch, true)}
                    className="flex-[2] min-h-[44px] rounded-xl bg-[#C8F135] text-[#090A0C] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Accept &amp; Start
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sent challenges waiting on friend to accept (not started yet) */}
      {outgoingPendingChannels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#C8F135]">
              Waiting on Friend ({outgoingPendingChannels.length})
            </h2>
            <span className="text-xs font-mono text-[#8F98A6]">Not started yet</span>
          </div>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#C8F135]/35 rounded-3xl overflow-hidden">
            {outgoingPendingChannels.map((ch) => {
              const ex = ch.exercises[0];
              return (
                <div key={ch.id} className="p-4 flex items-center gap-3">
                  <Avatar src={ch.friendPhoto} name={ch.friendName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{ch.name}</p>
                    <p className="text-xs text-[#8F98A6] truncate">
                      Sent to {ch.friendName} · {ex ? `${getExerciseLabel(ex.exercise)} (${ex.startReps} reps)` : 'Challenge'} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteChannel(ch.id)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#191D24] border border-[#252A33] text-xs font-semibold text-[#8F98A6] hover:text-white cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Paused challenges */}
      {pausedChannels.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#8F98A6]">
            Paused ({pausedChannels.length})
          </h2>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-3xl overflow-hidden">
            {pausedChannels.map((ch) => {
              const isCreator = ch.creatorId === uid;
              const friendName = isCreator ? ch.friendName : ch.creatorName;
              const friendPhoto = isCreator ? ch.friendPhoto : ch.creatorPhoto;
              return (
                <div key={ch.id} className="p-4 flex items-center gap-3">
                  <Avatar src={friendPhoto} name={friendName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{ch.name}</p>
                    <p className="text-xs text-[#8F98A6] truncate">
                      With {friendName} · {getExerciseLabel(ch.exercises[0]?.exercise ?? 'push_ups')} · Streak {ch.streak}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePauseChannel(ch)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#191D24] border border-[#252A33] hover:border-[#C8F135] text-[#F4F6F8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty state only when there are NO active, incoming, pending, or paused challenges */}
      {!hasAnyChallenges && (
        <div className="bg-[#12151A] border border-[#252A33] rounded-3xl p-10 text-center space-y-4">
          <p className="font-display text-3xl font-bold tracking-wide">No Streaks Yet</p>
          <p className="text-sm text-[#8F98A6] max-w-md mx-auto">
            Create a challenge with an accepted friend. Pending and active challenges will show up right here.
          </p>
          <button
            type="button"
            onClick={onOpenNewChannel}
            className="min-h-[48px] px-6 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Challenge
          </button>
        </div>
      )}

      {/* Active streaks */}
      {enriched.length > 0 && (
        <section className="space-y-4">
          {(incomingChannels.length > 0 || outgoingPendingChannels.length > 0 || pausedChannels.length > 0) && (
            <h2 className="font-display text-2xl font-bold tracking-wide">Active Streaks</h2>
          )}
          <div className="space-y-4">
            {enriched.map((item) => {
              const ch = item.channel;
              const myPct = Math.round((item.myDoneReps / Math.max(1, item.totalTargetReps)) * 100);
              const friendPct = Math.round((item.friendDoneReps / Math.max(1, item.totalTargetReps)) * 100);

              return (
                <article
                  key={ch.id}
                  className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-5"
                >
                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={item.friendPhoto} name={item.friendName} size="lg" />
                      <div className="min-w-0">
                        <h3 className="font-display text-3xl font-extrabold tracking-wide leading-none truncate">
                          {ch.name}
                        </h3>
                        <p className="text-xs text-[#8F98A6] mt-1">
                          With {item.friendName} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)} · Until 12:00 AM ({formatTimezoneLabel(ch.timezone)})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-5 shrink-0">
                      <div className="text-right">
                        <p className="text-xs text-[#8F98A6] flex items-center justify-end gap-1">
                          {item.myDoneAll ? <Lock className="w-3.5 h-3.5 text-[#C8F135]" /> : <Clock className="w-3.5 h-3.5" />}
                          {item.myDoneAll ? 'Unlocks in' : 'Time left'}
                        </p>
                        <p
                          className={`font-mono text-sm font-bold tabular-nums mt-0.5 ${
                            item.myDoneAll
                              ? 'text-[#C8F135]'
                              : item.timeLeft.isUrgent
                                ? 'text-[#FF7A3D]'
                                : 'text-[#F4F6F8]'
                          }`}
                        >
                          {item.myDoneAll ? item.nextPeriod.label : item.timeLeft.label}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 font-display text-4xl font-extrabold tabular-nums">
                        <Flame className={`w-7 h-7 ${ch.streak > 0 ? 'text-[#FF5A1F]' : 'text-[#3A414E]'}`} />
                        <span className={ch.streak > 0 ? 'text-[#FF7A3D]' : 'text-[#8F98A6]'}>{ch.streak}</span>
                      </div>
                    </div>
                  </div>

                  {/* Locked banner when both finished early */}
                  {item.myDoneAll && (
                    <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#C8F135] inline-flex items-center gap-1.5">
                        <Lock className="w-4 h-4 shrink-0" />
                        {item.bothDone
                          ? 'Both finished — locked until the next period starts.'
                          : `You finished! Waiting on ${item.friendName} to keep the streak.`}
                      </span>
                      <span className="font-mono text-[#8F98A6] tabular-nums">
                        Starts {formatDateShort(item.nextPeriod.nextStartDateKey)}
                      </span>
                    </div>
                  )}

                  {/* My vs Friend progress bars */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[#F4F6F8]">
                          You {item.myDoneAll ? '· Done' : `· ${item.repsLeft} reps left`}
                        </span>
                        <span className="font-mono tabular-nums text-[#C8F135]">
                          {item.myDoneReps}/{item.totalTargetReps}
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#090A0C] border border-[#252A33] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#C8F135] transition-all duration-300"
                          style={{ width: `${myPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[#F4F6F8]">
                          {item.friendName} {item.friendDoneAll ? '· Done' : `· ${Math.max(0, item.totalTargetReps - item.friendDoneReps)} reps left`}
                        </span>
                        <span className="font-mono tabular-nums text-[#FF7A3D]">
                          {item.friendDoneReps}/{item.totalTargetReps}
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#090A0C] border border-[#252A33] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#FF5A1F] transition-all duration-300"
                          style={{ width: `${friendPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Exercise row */}
                  <div className="divide-y divide-[#252A33] border-t border-[#252A33]">
                    {ch.exercises.map((ex) => {
                      const myDone = item.myCompletedExercises.includes(ex.exercise);
                      const friendDone = item.friendCompletedExercises.includes(ex.exercise);
                      return (
                        <div key={ex.exercise} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F4F6F8]">
                              {getExerciseLabel(ex.exercise)}{' '}
                              <span className="font-mono text-[#8F98A6] tabular-nums">
                                · {ex.currentReps} reps
                              </span>
                            </p>
                            <p className="text-xs text-[#8F98A6]">
                              You: {myDone ? 'Done' : `${item.myDoneReps}/${ex.currentReps} (${Math.max(0, ex.currentReps - item.myDoneReps)} left)`} · {item.friendName}: {friendDone ? 'Done' : `${item.friendDoneReps}/${ex.currentReps}`}
                            </p>
                          </div>
                          {myDone ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#C8F135] shrink-0">
                              <Lock className="w-3.5 h-3.5" />
                              Locked
                            </span>
                          ) : item.isExpired ? (
                            <span className="text-xs font-bold text-[#FF7A3D] shrink-0">
                              Time up
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const shared = sharedGroups.find((g) => g.exercise === ex.exercise);
                                onStartWorkout(ex.exercise, shared ? shared.targets : [], true);
                              }}
                              className="min-h-[40px] px-4 rounded-xl bg-[#191D24] border border-[#252A33] hover:border-[#FF5A1F] text-[#F4F6F8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              Go
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Archived challenges — quick restore back into active Streaks */}
      {archivedChannels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#8F98A6]">
              Archived ({archivedChannels.length})
            </h2>
            <span className="text-xs text-[#8F98A6]">Hidden from active streaks</span>
          </div>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-3xl overflow-hidden">
            {archivedChannels.map((ch) => {
              const isCreator = ch.creatorId === uid;
              const friendName = isCreator ? ch.friendName : ch.creatorName;
              const friendPhoto = isCreator ? ch.friendPhoto : ch.creatorPhoto;
              return (
                <div key={ch.id} className="p-4 flex items-center gap-3">
                  <Avatar src={friendPhoto} name={friendName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{ch.name}</p>
                    <p className="text-xs text-[#8F98A6] truncate">
                      With {friendName} · {getExerciseLabel(ch.exercises[0]?.exercise ?? 'push_ups')} · Best streak {ch.bestStreak}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => restoreChannel(ch)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#191D24] border border-[#C8F135]/45 text-[#C8F135] hover:bg-[#C8F135] hover:text-[#090A0C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Do Challenges Exercise Picker Modal — shows ONLY exercises with due challenges */}
      {showPicker && (
        <div
          className="fixed inset-0 z-50 bg-[#090A0C]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowPicker(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="do-challenges-title"
        >
          <div
            className="w-full max-w-md bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="do-challenges-title"
                  className="font-display text-3xl font-extrabold tracking-wide leading-none"
                >
                  Do Challenges
                </h2>
                <p className="text-xs text-[#8F98A6] mt-1">
                  Choose an exercise to start your due challenge{sharedGroups.length === 1 ? '' : 's'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                aria-label="Close challenge picker"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {sharedGroups.map((group) => {
                const topReps = group.targets[group.targets.length - 1]?.targetReps ?? 0;
                return (
                  <button
                    key={group.exercise}
                    type="button"
                    onClick={() => {
                      setShowPicker(false);
                      onStartWorkout(group.exercise, group.targets, true);
                    }}
                    className="w-full text-left bg-[#090A0C] border border-[#252A33] hover:border-[#FF5A1F] rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-2xl font-bold leading-none text-[#F4F6F8]">
                        {getExerciseLabel(group.exercise)}
                      </p>
                      <p className="text-xs text-[#8F98A6] mt-1.5 truncate">
                        {group.targets
                          .map((t) =>
                            (t.alreadyDoneReps ?? 0) > 0
                              ? `${t.friendName} (${t.targetReps} left)`
                              : `${t.friendName} (${t.targetReps} reps)`,
                          )
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="font-mono text-sm font-bold text-[#C8F135] tabular-nums block">
                        {topReps} left
                      </span>
                      <span className="text-[11px] font-semibold text-[#FF7A3D] inline-flex items-center gap-1">
                        <Camera className="w-3 h-3" />
                        Start
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
