import { Camera, Clock, Flame, Lock, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { getExerciseLabel } from '../lib/exercises';
import {
  formatDateShort,
  formatFrequencyLabel,
  formatNextPeriodCountdown,
  formatTimeLeft,
} from '../lib/periods';
import type { ExerciseKey, SharedSetTarget } from '../types';

interface ChallengesPageProps {
  onStartWorkout: (exercise: ExerciseKey, targets: SharedSetTarget[]) => void;
  onOpenNewChannel: () => void;
}

export function ChallengesPage({ onStartWorkout, onOpenNewChannel }: ChallengesPageProps) {
  const { activeChannels, firebaseUser } = useApp();
  const uid = firebaseUser?.uid ?? '';
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Live countdown tick (every second when locked or under an hour, crisp updates!)
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
      const myDoneReps = ch.exercises
        .filter((e) => myCompletedExercises.includes(e.exercise))
        .reduce((sum, e) => sum + e.currentReps, 0);
      const friendDoneReps = ch.exercises
        .filter((e) => friendCompletedExercises.includes(e.exercise))
        .reduce((sum, e) => sum + e.currentReps, 0);

      const repsLeft = Math.max(0, totalTargetReps - myDoneReps);
      const myDoneAll = ch.exercises.every((e) => myCompletedExercises.includes(e.exercise));
      const friendDoneAll = ch.exercises.every((e) => friendCompletedExercises.includes(e.exercise));
      const bothDone = myDoneAll && friendDoneAll;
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
        timeLeft,
        nextPeriod,
      };
    });
  }, [activeChannels, uid, nowMs]);

  const sharedGroups = useMemo(() => {
    const map = new Map<ExerciseKey, SharedSetTarget[]>();
    for (const item of enriched) {
      const ch = item.channel;
      if (!ch.currentPeriodKey) continue;
      for (const ex of ch.exercises) {
        if (item.myCompletedExercises.includes(ex.exercise)) continue;
        const arr = map.get(ex.exercise) ?? [];
        arr.push({
          channelId: ch.id,
          channelName: ch.name,
          friendId: item.friendId,
          friendName: item.friendName,
          friendPhoto: item.friendPhoto,
          targetReps: ex.currentReps,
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

  return (
    <div className="space-y-6 pb-8">
      <header>
        <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
          Streak
        </h1>
        <p className="text-sm text-[#8F98A6] mt-1.5">
          Your active streaks with friends, countdowns, and live progress.
        </p>
      </header>

      {/* Your streaks */}
      {enriched.length === 0 ? (
        <div className="bg-[#12151A] border border-[#252A33] rounded-3xl p-10 text-center space-y-4">
          <p className="font-display text-3xl font-bold tracking-wide">No Streaks Yet</p>
          <p className="text-sm text-[#8F98A6] max-w-md mx-auto">
            Create a challenge with an accepted friend. Once they accept, your streak shows up right here.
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
      ) : (
        <section className="space-y-4">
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
                          With {item.friendName} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)} · {ch.timezone}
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
                              You: {myDone ? 'Done' : 'Remaining'} · {item.friendName}: {friendDone ? 'Done' : 'Waiting'}
                            </p>
                          </div>
                          {myDone ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#C8F135] shrink-0">
                              <Lock className="w-3.5 h-3.5" />
                              Locked
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const shared = sharedGroups.find((g) => g.exercise === ex.exercise);
                                onStartWorkout(ex.exercise, shared ? shared.targets : []);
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
    </div>
  );
}
