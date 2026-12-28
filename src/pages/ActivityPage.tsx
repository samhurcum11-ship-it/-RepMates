import { Activity, Camera, Clock, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { getExerciseLabel } from '../lib/exercises';
import { formatDateShort } from '../lib/periods';
import type { ExerciseKey, SharedSetTarget } from '../types';

interface ActivityPageProps {
  onStartWorkout: (exercise: ExerciseKey, targets: SharedSetTarget[]) => void;
}

type Filter = 'all' | 'mine' | 'friends';

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function ActivityPage({ onStartWorkout }: ActivityPageProps) {
  const { activityItems, firebaseUser, deleteActivityItem } = useApp();
  const uid = firebaseUser?.uid ?? '';
  const [filter, setFilter] = useState<Filter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    if (filter === 'mine') return activityItems.filter((item) => item.ownerId === uid);
    if (filter === 'friends') return activityItems.filter((item) => item.ownerId !== uid);
    return activityItems;
  }, [activityItems, filter, uid]);

  const totalRepsShown = useMemo(
    () => visibleItems.reduce((sum, item) => sum + item.reps, 0),
    [visibleItems],
  );

  const personalBestCount = useMemo(
    () => visibleItems.filter((item) => item.isPersonalBest).length,
    [visibleItems],
  );

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
            Activity
          </h1>
          <p className="text-sm text-[#8F98A6] mt-1.5">
            Completed workouts from you and your friends. Videos and photos are never stored here.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#12151A] border border-[#252A33] rounded-xl self-start sm:self-auto">
          {(
            [
              { key: 'all', label: 'Everyone' },
              { key: 'mine', label: 'Mine' },
              { key: 'friends', label: 'Friends' },
            ] as Array<{ key: Filter; label: string }>
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.key
                  ? 'bg-[#F4F6F8] text-[#090A0C]'
                  : 'text-[#8F98A6] hover:text-[#F4F6F8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {visibleItems.length > 0 && (
        <section className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
            <p className="text-xs font-medium text-[#8F98A6]">Workouts</p>
            <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none">
              {visibleItems.length}
            </p>
          </div>
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
            <p className="text-xs font-medium text-[#8F98A6]">Total Reps</p>
            <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none text-[#C8F135]">
              {totalRepsShown}
            </p>
          </div>
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
            <p className="text-xs font-medium text-[#8F98A6]">Personal Bests</p>
            <p className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums mt-1 leading-none text-[#FF7A3D]">
              {personalBestCount}
            </p>
          </div>
        </section>
      )}

      {visibleItems.length === 0 ? (
        <div className="bg-[#12151A] border border-[#252A33] rounded-3xl p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#191D24] border border-[#252A33] text-[#FF5A1F] flex items-center justify-center mx-auto">
            <Activity className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <p className="font-display text-3xl font-bold tracking-wide">
              {filter === 'friends' ? 'No Friend Workouts Yet' : 'No Workouts Logged Yet'}
            </p>
            <p className="text-sm text-[#8F98A6] max-w-md mx-auto">
              {filter === 'friends'
                ? 'When your accepted friends finish a workout, their completed sets appear right here.'
                : 'Every time you or a friend finish a workout set, it shows up in this feed.'}
            </p>
          </div>
          {filter !== 'friends' && (
            <button
              type="button"
              onClick={() => onStartWorkout('push_ups', [])}
              className="min-h-[48px] px-6 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Start First Workout
            </button>
          )}
        </div>
      ) : (
        <section className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-3xl overflow-hidden">
          {visibleItems.map((item) => {
            const isMine = item.ownerId === uid;
            const channelSummary =
              item.channelNames.length > 0 ? item.channelNames.join(', ') : 'Solo set';

            return (
              <article
                key={item.id}
                className="p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4"
              >
                <Avatar src={item.ownerPhoto} name={item.ownerName} size="md" />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-sm font-bold text-[#F4F6F8] truncate">
                      {isMine ? 'You' : item.ownerName}
                    </span>
                    <span className="text-sm text-[#C7CDD6] truncate">
                      {getExerciseLabel(item.exercise)}
                    </span>
                    {item.isPersonalBest && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8F135]">
                        <Trophy className="w-3.5 h-3.5 shrink-0" />
                        PB
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#8F98A6]">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Clock className="w-3 h-3 shrink-0" />
                      {formatDuration(item.durationSec)}
                    </span>
                    <span className="truncate">{channelSummary}</span>
                    <span className="font-mono tabular-nums">{formatDateShort(item.dateKey)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="font-display text-3xl sm:text-4xl font-extrabold leading-none text-[#C8F135] tabular-nums">
                      {item.reps}
                    </p>
                    <p className="text-[11px] font-semibold text-[#8F98A6] leading-tight">
                      reps
                    </p>
                  </div>

                  {isMine &&
                    (confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#191D24] text-xs font-semibold text-[#F4F6F8] cursor-pointer"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteActivityItem(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-bold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Remove ${getExerciseLabel(item.exercise)} workout`}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-[#FF7A3D] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ))}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
