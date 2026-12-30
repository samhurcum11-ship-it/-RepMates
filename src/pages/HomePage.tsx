import { ArrowRight, Camera, Check, Dumbbell, Flame, Play, Plus, Trophy, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { EXERCISE_LIST, getExerciseLabel } from '../lib/exercises';
import { getDailyMotivation } from '../lib/motivation';
import {
  formatNextPeriodCountdown,
  formatTimeLeft,
  formatFrequencyLabel,
  getStoredRepsForMember,
  isChannelPeriodExpired,
} from '../lib/periods';
import type { AppPage, ExerciseKey, SharedSetTarget } from '../types';

const HOME_BANNER_IMG = '/src/assets/images/banner_home_gym_1798431087236.jpg';

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  onStartWorkout: (exercise: ExerciseKey, targets: SharedSetTarget[]) => void;
  onOpenNewChannel: () => void;
}

type StatModal = 'flames' | 'workouts' | 'reps' | null;

function formatWorkoutDate(ts: unknown): string {
  if (!ts) return 'Recent';
  const asObj = ts as { toDate?: () => Date; seconds?: number };
  const date =
    typeof asObj.toDate === 'function'
      ? asObj.toDate()
      : typeof asObj.seconds === 'number'
        ? new Date(asObj.seconds * 1000)
        : ts instanceof Date
          ? ts
          : null;
  if (!date || Number.isNaN(date.getTime())) return 'Recent';
  return date.toLocaleDateString('en-AU', { month: 'short', day: 'numeric' });
}

export function HomePage({ onNavigate, onStartWorkout, onOpenNewChannel }: HomePageProps) {
  const {
    profile,
    firebaseUser,
    channels,
    activeChannels,
    workouts,
    acceptedFriends,
    incomingFriendRequests,
    incomingChannels,
    respondToFriendship,
    respondToChannel,
  } = useApp();

  const [openModal, setOpenModal] = useState<StatModal>(null);

  const uid = firebaseUser?.uid ?? '';
  const firstName = (profile?.displayName || 'Athlete').split(' ')[0];

  // Aggregate due exercises across all active non-expired channels for shared sets
  const dueByExercise = useMemo(() => {
    const map = new Map<ExerciseKey, SharedSetTarget[]>();
    const nowMs = Date.now();
    for (const ch of activeChannels) {
      if (!ch.currentPeriodKey || !ch.currentPeriodDueDate) continue;
      if (isChannelPeriodExpired(ch, nowMs)) continue;
      const isCreator = ch.creatorId === uid;
      const myProgressPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
      const myDoneList =
        myProgressPeriod === ch.currentPeriodKey
          ? isCreator
            ? ch.creatorCompletedExercises
            : ch.friendCompletedExercises
          : [];
      const alreadyDone = getStoredRepsForMember(ch, isCreator);

      for (const ex of ch.exercises) {
        if (myDoneList.includes(ex.exercise)) continue;
        const remaining = Math.max(0, ex.currentReps - alreadyDone);
        if (remaining === 0) continue;
        const target: SharedSetTarget = {
          channelId: ch.id,
          channelName: ch.name,
          friendId: isCreator ? ch.friendId : ch.creatorId,
          friendName: isCreator ? ch.friendName : ch.creatorName,
          friendPhoto: isCreator ? ch.friendPhoto : ch.creatorPhoto,
          targetReps: remaining,
          totalTargetReps: ex.currentReps,
          alreadyDoneReps: alreadyDone,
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

  // All Flames breakdown: lit active flames (red) vs lost/cold flames (dark)
  const { litFlames, lostFlames, allFlamesCount } = useMemo(() => {
    const lit: typeof channels = [];
    const lost: typeof channels = [];
    for (const ch of channels) {
      if (ch.status === 'pending') continue;
      if (ch.status === 'declined' && ch.bestStreak === 0) continue;
      if (ch.status === 'active' && ch.streak > 0) {
        lit.push(ch);
      } else {
        lost.push(ch);
      }
    }
    lit.sort((a, b) => b.streak - a.streak);
    lost.sort((a, b) => b.bestStreak - a.bestStreak);
    return { litFlames: lit, lostFlames: lost, allFlamesCount: lit.length + lost.length };
  }, [channels]);

  // Total Reps breakdown by exercise
  const repsByExercise = useMemo(() => {
    const totals = new Map<ExerciseKey, { reps: number; sets: number }>();
    for (const w of workouts) {
      const prev = totals.get(w.exercise) ?? { reps: 0, sets: 0 };
      totals.set(w.exercise, { reps: prev.reps + (w.reps || 0), sets: prev.sets + 1 });
    }
    const rows = EXERCISE_LIST.map((ex) => {
      const agg = totals.get(ex.key) ?? { reps: 0, sets: 0 };
      return {
        key: ex.key,
        label: ex.label,
        reps: agg.reps,
        sets: agg.sets,
        pb: profile?.personalBests?.[ex.key] ?? 0,
      };
    });
    rows.sort((a, b) => b.reps - a.reps || b.pb - a.pb || a.label.localeCompare(b.label));
    return rows;
  }, [workouts, profile?.personalBests]);

  const maxExerciseReps = Math.max(1, ...repsByExercise.map((r) => r.reps));
  const trackedRepsSum = repsByExercise.reduce((sum, r) => sum + r.reps, 0);
  const totalDueExercises = dueByExercise.reduce((sum, g) => sum + g.targets.length, 0);
  const nextGroup = dueByExercise[0];
  const totalWorkoutsCount = Math.max(profile?.totalWorkouts ?? 0, workouts.length);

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

      {/* Interactive KPI strip */}
      <section className="grid grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setOpenModal('flames')}
          className="text-left bg-[#12151A] border border-[#252A33] hover:border-[#FF3B30]/70 active:scale-[0.98] rounded-2xl p-4 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8F98A6] text-xs font-medium">
            <span className="truncate">All Flames</span>
            <Flame className={`w-4 h-4 shrink-0 ${litFlames.length > 0 ? 'text-[#FF3B30]' : 'text-[#3A414E]'}`} />
          </div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none text-[#F4F6F8]">
            {allFlamesCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setOpenModal('workouts')}
          className="text-left bg-[#12151A] border border-[#252A33] hover:border-[#C8F135]/70 active:scale-[0.98] rounded-2xl p-4 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8F98A6] text-xs font-medium">
            <span className="truncate">Workouts</span>
            <Dumbbell className="w-4 h-4 shrink-0 text-[#C8F135]" />
          </div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none text-[#F4F6F8]">
            {totalWorkoutsCount}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setOpenModal('reps')}
          className="text-left bg-[#12151A] border border-[#252A33] hover:border-[#FF5A1F]/70 active:scale-[0.98] rounded-2xl p-4 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8F98A6] text-xs font-medium">
            <span className="truncate">Total Reps</span>
            <Trophy className="w-4 h-4 shrink-0 text-[#F4F6F8]" />
          </div>
          <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none text-[#F4F6F8]">
            {profile?.totalReps ?? 0}
          </p>
        </button>
      </section>

      {/* Stat Details Modal */}
      {openModal && (
        <div
          className="fixed inset-0 z-50 bg-[#090A0C]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setOpenModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-lg max-h-[82vh] bg-[#12151A] border border-[#252A33] rounded-3xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#252A33]">
              <div>
                <h2 className="font-display text-3xl font-extrabold tracking-wide leading-none text-[#F4F6F8]">
                  {openModal === 'flames'
                    ? 'All Flames'
                    : openModal === 'workouts'
                      ? 'Workouts'
                      : 'Total Reps'}
                </h2>
                <p className="text-xs text-[#8F98A6] mt-1">
                  {openModal === 'flames'
                    ? `${litFlames.length} active in red · ${lostFlames.length} lost shown dark`
                    : openModal === 'workouts'
                      ? `${totalWorkoutsCount} tracked ${totalWorkoutsCount === 1 ? 'set' : 'sets'} logged`
                      : `${profile?.totalReps ?? 0} reps across all exercises`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                aria-label="Close details"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {openModal === 'flames' && (
                <>
                  {litFlames.length === 0 && lostFlames.length === 0 ? (
                    <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-6 text-center space-y-3">
                      <Flame className="w-8 h-8 text-[#3A414E] mx-auto" />
                      <p className="text-sm font-semibold text-[#F4F6F8]">No flames yet</p>
                      <p className="text-xs text-[#8F98A6]">
                        Start a challenge with a friend to light your first flame.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenModal(null);
                          onOpenNewChannel();
                        }}
                        className="min-h-[42px] px-5 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-xs cursor-pointer"
                      >
                        New Challenge
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Active lit flames — RED */}
                      <div className="space-y-2.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#FF3B30]">
                          Current Flames ({litFlames.length})
                        </p>
                        {litFlames.length === 0 ? (
                          <p className="text-xs text-[#8F98A6] bg-[#090A0C] border border-[#252A33] rounded-2xl p-4">
                            No lit flames right now — finish a challenge set to ignite one.
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {litFlames.map((ch) => {
                              const isCreator = ch.creatorId === uid;
                              const friendName = isCreator ? ch.friendName : ch.creatorName;
                              const friendPhoto = isCreator ? ch.friendPhoto : ch.creatorPhoto;
                              return (
                                <div
                                  key={ch.id}
                                  className="bg-[#FF3B30]/10 border border-[#FF3B30]/45 rounded-2xl p-3.5 flex items-center gap-3"
                                >
                                  <Avatar src={friendPhoto} name={friendName} size="md" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-bold text-[#F4F6F8] truncate">{ch.name}</p>
                                    <p className="text-xs text-[#FF8A80] truncate">
                                      With {friendName} · {getExerciseLabel(ch.exercises[0]?.exercise ?? 'push_ups')} · Best {ch.bestStreak}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0 font-display text-3xl font-extrabold tabular-nums text-[#FF3B30]">
                                    <Flame className="w-6 h-6 fill-[#FF3B30] text-[#FF3B30]" />
                                    <span>{ch.streak}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Lost / unlit / archived flames — DARK */}
                      {lostFlames.length > 0 && (
                        <div className="space-y-2.5">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#5A6370]">
                            Lost &amp; Unlit ({lostFlames.length})
                          </p>
                          <div className="space-y-2.5">
                            {lostFlames.map((ch) => {
                              const isCreator = ch.creatorId === uid;
                              const friendName = isCreator ? ch.friendName : ch.creatorName;
                              const friendPhoto = isCreator ? ch.friendPhoto : ch.creatorPhoto;
                              const reason =
                                ch.status === 'archived'
                                  ? 'Archived'
                                  : ch.status === 'paused'
                                    ? 'Paused'
                                    : ch.status === 'declined'
                                      ? 'Declined'
                                      : ch.bestStreak > 0
                                        ? 'Flame lost'
                                        : 'Not lit yet';
                              return (
                                <div
                                  key={ch.id}
                                  className="bg-[#0B0D10] border border-[#1E232B] rounded-2xl p-3.5 flex items-center gap-3 opacity-70"
                                >
                                  <div className="grayscale opacity-65 shrink-0">
                                    <Avatar src={friendPhoto} name={friendName} size="md" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold text-[#8F98A6] truncate">{ch.name}</p>
                                    <p className="text-xs text-[#5A6370] truncate">
                                      With {friendName} · {reason} · Best {ch.bestStreak}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0 font-display text-3xl font-extrabold tabular-nums text-[#3A414E]">
                                    <Flame className="w-6 h-6 fill-[#1E232B] text-[#3A414E]" />
                                    <span>{ch.streak}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {openModal === 'workouts' && (
                <>
                  {workouts.length === 0 ? (
                    <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-6 text-center space-y-3">
                      <Dumbbell className="w-8 h-8 text-[#3A414E] mx-auto" />
                      <p className="text-sm font-semibold text-[#F4F6F8]">No workouts logged yet</p>
                      <p className="text-xs text-[#8F98A6]">
                        Complete a solo set or challenge workout and it will show up here.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#252A33] bg-[#090A0C] border border-[#252A33] rounded-2xl overflow-hidden">
                      {workouts.slice(0, 30).map((w) => (
                        <div key={w.id} className="p-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F4F6F8] truncate">
                              {getExerciseLabel(w.exercise)}
                              {w.isPersonalBest ? ' · PB' : ''}
                            </p>
                            <p className="text-xs text-[#8F98A6]">
                              {formatWorkoutDate(w.createdAt)} · {w.durationSec}s
                            </p>
                          </div>
                          <span className="font-mono text-sm font-bold text-[#C8F135] tabular-nums shrink-0">
                            {w.reps} reps
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {openModal === 'reps' && (
                <div className="space-y-3">
                  {repsByExercise.map((row) => {
                    const pct = row.reps > 0 ? Math.max(4, Math.round((row.reps / maxExerciseReps) * 100)) : 0;
                    return (
                      <div
                        key={row.key}
                        className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-3.5 space-y-2"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="min-w-0">
                            <p className={`text-sm font-bold truncate ${row.reps > 0 ? 'text-[#F4F6F8]' : 'text-[#5A6370]'}`}>
                              {row.label}
                            </p>
                            <p className="text-[11px] text-[#8F98A6]">
                              {row.sets} {row.sets === 1 ? 'set' : 'sets'}
                              {row.pb > 0 ? ` · PB ${row.pb}` : ''}
                            </p>
                          </div>
                          <span className={`font-mono text-lg font-bold tabular-nums shrink-0 ${row.reps > 0 ? 'text-[#C8F135]' : 'text-[#5A6370]'}`}>
                            {row.reps}
                          </span>
                        </div>
                        <div className="h-2 bg-[#12151A] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${row.reps > 0 ? 'bg-[#FF5A1F]' : 'bg-transparent'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {(profile?.totalReps ?? 0) > trackedRepsSum && (
                    <p className="text-[11px] text-[#8F98A6] text-center">
                      Breakdown covers your latest {workouts.length} saved sets.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#252A33] flex items-center justify-end gap-2">
              {openModal === 'flames' && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenModal(null);
                    onNavigate('challenges');
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white text-xs font-bold cursor-pointer"
                >
                  Open Streak
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="min-h-[42px] px-4 rounded-xl bg-[#191D24] hover:bg-[#252A33] text-[#F4F6F8] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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
