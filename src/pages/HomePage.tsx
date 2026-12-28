import { ArrowRight, Camera, Check, Flame, Play, Plus, Trophy, Users, X } from 'lucide-react';
import { useMemo } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { EXERCISE_LIST, getExerciseLabel } from '../lib/exercises';
import { getDailyMotivation } from '../lib/motivation';
import { formatNextPeriodCountdown, formatTimeLeft, formatFrequencyLabel } from '../lib/periods';
import type { AppPage, ExerciseKey, SharedSetTarget } from '../types';

const HOME_BANNER_IMG = '/src/assets/images/banner_home_gym_1798431087236.jpg';

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  onStartWorkout: (exercise: ExerciseKey, targets: SharedSetTarget[]) => void;
  onOpenNewChannel: () => void;
}

export function HomePage({ onNavigate, onStartWorkout, onOpenNewChannel }: HomePageProps) {
  const {
    profile,
    firebaseUser,
    activeChannels,
    acceptedFriends,
    incomingFriendRequests,
    incomingChannels,
    respondToFriendship,
    respondToChannel,
  } = useApp();

  const uid = firebaseUser?.uid ?? '';
  const firstName = (profile?.displayName || 'Athlete').split(' ')[0];

  // Aggregate due exercises across all active channels for shared sets
  const dueByExercise = useMemo(() => {
    const map = new Map<ExerciseKey, SharedSetTarget[]>();
    for (const ch of activeChannels) {
      if (!ch.currentPeriodKey) continue;
      const isCreator = ch.creatorId === uid;
      const myProgressPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
      const myDoneList =
        myProgressPeriod === ch.currentPeriodKey
          ? isCreator
            ? ch.creatorCompletedExercises
            : ch.friendCompletedExercises
          : [];

      for (const ex of ch.exercises) {
        if (myDoneList.includes(ex.exercise)) continue;
        const target: SharedSetTarget = {
          channelId: ch.id,
          channelName: ch.name,
          friendId: isCreator ? ch.friendId : ch.creatorId,
          friendName: isCreator ? ch.friendName : ch.creatorName,
          friendPhoto: isCreator ? ch.friendPhoto : ch.creatorPhoto,
          targetReps: ex.currentReps,
          currentStreak: ch.streak,
          periodKey: ch.currentPeriodKey,
        };
        const arr = map.get(ex.exercise) ?? [];
        arr.push(target);
        map.set(ex.exercise, arr);
      }
    }
    return Array.from(map.entries()).map(([exercise, targets]) => ({
      exercise,
      targets: targets.sort((a, b) => a.targetReps - b.targetReps),
      topTarget: Math.max(...targets.map((t) => t.targetReps)),
    }));
  }, [activeChannels, uid]);

  const totalDueExercises = dueByExercise.reduce((sum, g) => sum + g.targets.length, 0);
  const highestActiveStreak = activeChannels.reduce((max, c) => Math.max(max, c.streak), 0);
  const nextGroup = dueByExercise[0];

  return (
    <div className="space-y-6 pb-8">
      {/* Bold hero banner */}
      <section className="relative rounded-3xl overflow-hidden bg-[#12151A] border border-[#252A33] min-h-[220px] flex flex-col justify-end p-5 sm:p-8">
        <img
          src={HOME_BANNER_IMG}
          alt="Dark calisthenics gym pull-up rig"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090A0C] via-[#090A0C]/65 to-[#090A0C]/25" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-xs font-semibold text-[#FF7A3D] tracking-wide">
              {getDailyMotivation()}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none text-[#F4F6F8]">
              Ready, {firstName}?
            </h1>
            <p className="text-sm text-[#C7CDD6]">
              {nextGroup
                ? `${totalDueExercises} due ${totalDueExercises === 1 ? 'exercise' : 'exercises'} waiting across ${activeChannels.length} active ${activeChannels.length === 1 ? 'challenge' : 'challenges'}.`
                : acceptedFriends.length === 0
                  ? 'Add a friend with their code to start your first streak challenge.'
                  : activeChannels.length === 0
                    ? 'Create a challenge with a friend to light your first streak.'
                    : 'Everything due is complete for now. Run a solo set or push a personal best.'}
            </p>
          </div>

          <div className="shrink-0">
            {nextGroup ? (
              <button
                type="button"
                onClick={() => onStartWorkout(nextGroup.exercise, nextGroup.targets)}
                className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Start {getExerciseLabel(nextGroup.exercise)} ({nextGroup.topTarget})
              </button>
            ) : acceptedFriends.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('friends')}
                className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Users className="w-4 h-4" />
                Add a Friend
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNewChannel}
                className="w-full sm:w-auto min-h-[50px] px-6 rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                New Challenge
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Crisp KPI strip */}
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#8F98A6] text-xs font-medium">
            <span>Top Flame</span>
            <Flame className={`w-4 h-4 ${highestActiveStreak > 0 ? 'text-[#FF5A1F]' : 'text-[#8F98A6]'}`} />
          </div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none">
            {highestActiveStreak}
          </p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#8F98A6] text-xs font-medium">
            <span>Due Sets</span>
            <Camera className="w-4 h-4 text-[#C8F135]" />
          </div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none">
            {dueByExercise.length}
          </p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#8F98A6] text-xs font-medium">
            <span>Total Reps</span>
            <Trophy className="w-4 h-4 text-[#F4F6F8]" />
          </div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none">
            {profile?.totalReps ?? 0}
          </p>
        </div>
      </section>

      {/* Pending friend & channel invites needing action */}
      {(incomingFriendRequests.length > 0 || incomingChannels.length > 0) && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-wide">Waiting on Your Accept</h2>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-2xl overflow-hidden">
            {incomingFriendRequests.map((req) => (
              <div key={req.id} className="p-4 flex items-center gap-3">
                <Avatar src={req.requesterPhoto} name={req.requesterName} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{req.requesterName}</p>
                  <p className="text-xs text-[#8F98A6]">Friend request · {req.requesterCode}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => respondToFriendship(req, false)}
                    aria-label="Decline friend request"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => respondToFriendship(req, true)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#C8F135] text-[#090A0C] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                </div>
              </div>
            ))}

            {incomingChannels.map((ch) => (
              <div key={ch.id} className="p-4 flex items-center gap-3">
                <Avatar src={ch.creatorPhoto} name={ch.creatorName} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{ch.name}</p>
                  <p className="text-xs text-[#8F98A6] truncate">
                    From {ch.creatorName} · {getExerciseLabel(ch.exercises[0]?.exercise ?? 'push_ups')} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => respondToChannel(ch, false)}
                    aria-label="Decline challenge invite"
                    className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => respondToChannel(ch, true)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A1F] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Shared Sets due right now */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold tracking-wide">Due Right Now</h2>
          <button
            type="button"
            onClick={() => onNavigate('challenges')}
            className="text-xs font-semibold text-[#FF7A3D] hover:text-[#FF5A1F] inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
          >
            Streak
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {dueByExercise.length === 0 ? (
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-6 text-center space-y-2">
            <p className="font-semibold text-[#F4F6F8]">No shared sets due</p>
            <p className="text-sm text-[#8F98A6] max-w-md mx-auto">
              Start a solo workout below to build your personal bests and log it to your activity feed, or launch a new friend challenge.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {dueByExercise.map((group) => (
              <div
                key={group.exercise}
                className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-3xl font-bold tracking-wide">
                      {getExerciseLabel(group.exercise)}
                    </h3>
                    <span className="font-mono text-sm font-bold text-[#C8F135] tabular-nums">
                      Top {group.topTarget}
                    </span>
                  </div>
                  <p className="text-xs text-[#8F98A6]">
                    One set counts for {group.targets.length} {group.targets.length === 1 ? 'challenge' : 'challenges'}:{' '}
                    {group.targets.map((t) => `${t.friendName} (${t.targetReps})`).join(' · ')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onStartWorkout(group.exercise, group.targets)}
                  className="w-full min-h-[46px] rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Record Shared Set
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Streaks snapshot */}
      {activeChannels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold tracking-wide">Active Streaks</h2>
            <button
              type="button"
              onClick={() => onNavigate('channels')}
              className="text-xs font-semibold text-[#8F98A6] hover:text-[#F4F6F8] inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
            >
              Add
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-2xl overflow-hidden">
            {activeChannels.slice(0, 4).map((ch) => {
              const isCreator = ch.creatorId === uid;
              const friendName = isCreator ? ch.friendName : ch.creatorName;
              const friendPhoto = isCreator ? ch.friendPhoto : ch.creatorPhoto;
              const myDone = (isCreator ? ch.creatorDonePeriod : ch.friendDonePeriod) === ch.currentPeriodKey;
              const friendDone = (isCreator ? ch.friendDonePeriod : ch.creatorDonePeriod) === ch.currentPeriodKey;
              const timeLeft = formatTimeLeft(ch.currentPeriodDueDate, ch.timezone);
              const nextCountdown = formatNextPeriodCountdown(ch.currentPeriodDueDate, ch.timezone);
              return (
                <div key={ch.id} className="p-4 flex items-center gap-3">
                  <Avatar src={friendPhoto} name={friendName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{ch.name}</p>
                    <p className="text-xs text-[#8F98A6] truncate">
                      {friendName} · You: {myDone ? 'Done' : 'Due'} · Them: {friendDone ? 'Done' : 'Due'} · {myDone ? nextCountdown.label : timeLeft.label}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 font-display text-2xl font-extrabold tabular-nums">
                    <Flame className={`w-5 h-5 ${ch.streak > 0 ? 'text-[#FF5A1F]' : 'text-[#3A414E]'}`} />
                    <span className={ch.streak > 0 ? 'text-[#FF7A3D]' : 'text-[#8F98A6]'}>{ch.streak}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Solo Set Launcher */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold tracking-wide">Quick Solo Set</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {EXERCISE_LIST.map((ex) => {
            const pb = profile?.personalBests?.[ex.key] ?? 0;
            return (
              <button
                key={ex.key}
                type="button"
                onClick={() => onStartWorkout(ex.key, [])}
                className="min-h-[68px] p-3.5 rounded-2xl bg-[#12151A] border border-[#252A33] hover:border-[#FF5A1F] text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <span className="text-sm font-semibold text-[#F4F6F8]">{ex.label}</span>
                <span className="text-xs text-[#8F98A6] font-mono tabular-nums">
                  {pb > 0 ? `PB ${pb} reps` : 'Start camera'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
