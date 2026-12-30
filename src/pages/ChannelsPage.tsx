import { Archive, Check, Flame, Lock, Pause, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { getExerciseLabel } from '../lib/exercises';
import {
  formatDateShort,
  formatFrequencyLabel,
  formatNextPeriodCountdown,
  formatTimezoneLabel,
} from '../lib/periods';
import type { Channel } from '../types';

interface ChannelsPageProps {
  onOpenNewChannel: () => void;
}

export function ChannelsPage({ onOpenNewChannel }: ChannelsPageProps) {
  const {
    channels,
    incomingChannels,
    outgoingPendingChannels,
    firebaseUser,
    respondToChannel,
    togglePauseChannel,
    archiveChannel,
    restoreChannel,
    deleteChannel,
  } = useApp();

  const uid = firebaseUser?.uid ?? '';
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const liveChannels = channels.filter((c) => c.status === 'active' || c.status === 'paused');
  const pastChannels = channels.filter((c) => c.status === 'archived' || c.status === 'declined');

  const renderPartner = (ch: Channel) => {
    const isCreator = ch.creatorId === uid;
    return {
      name: isCreator ? ch.friendName : ch.creatorName,
      photo: isCreator ? ch.friendPhoto : ch.creatorPhoto,
    };
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
            Add
          </h1>
          <p className="text-sm text-[#8F98A6] mt-1.5">
            One exercise per challenge, shared with one friend. Make a new challenge to add another exercise.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewChannel}
          className="min-h-[46px] px-5 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Challenge
        </button>
      </header>

      {/* Incoming invites */}
      {incomingChannels.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-wide text-[#FF7A3D]">
            Invites to Accept
          </h2>
          <div className="space-y-3">
            {incomingChannels.map((ch) => (
              <div
                key={ch.id}
                className="bg-[#12151A] border border-[#FF5A1F]/45 rounded-2xl p-5 space-y-4"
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
                      {getExerciseLabel(e.exercise)}: start {e.startReps}, +{e.increment} each period
                    </p>
                  ))}
                  <p className="text-[#8F98A6]">First period starts today when you accept.</p>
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
                    Accept & Start
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sent pending invites */}
      {outgoingPendingChannels.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#C8F135]">
              Waiting on Friend ({outgoingPendingChannels.length})
            </h2>
            <span className="text-xs font-mono text-[#8F98A6]">Pending accept</span>
          </div>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#C8F135]/35 rounded-2xl overflow-hidden">
            {outgoingPendingChannels.map((ch) => (
              <div key={ch.id} className="p-4 flex items-center gap-3">
                <Avatar src={ch.friendPhoto} name={ch.friendName} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{ch.name}</p>
                  <p className="text-xs text-[#8F98A6] truncate">
                    Sent to {ch.friendName} · {getExerciseLabel(ch.exercises[0]?.exercise ?? 'push_ups')} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)}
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
            ))}
          </div>
        </section>
      )}

      {/* Live channels */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold tracking-wide">Your Challenges</h2>
        {liveChannels.length === 0 ? (
          <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-8 text-center space-y-3">
            <p className="font-semibold text-[#F4F6F8]">No active challenges yet</p>
            <p className="text-sm text-[#8F98A6]">
              Pick a friend, choose one exercise, set how often, and start building streaks together.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {liveChannels.map((ch) => {
              const partner = renderPartner(ch);
              const isCreator = ch.creatorId === uid;
              const myDone = (isCreator ? ch.creatorDonePeriod : ch.friendDonePeriod) === ch.currentPeriodKey;
              const bothDone = ch.creatorDonePeriod === ch.currentPeriodKey && ch.friendDonePeriod === ch.currentPeriodKey;
              const nextCountdown = formatNextPeriodCountdown(ch.currentPeriodDueDate, ch.timezone, nowMs);

              return (
                <article
                  key={ch.id}
                  className="bg-[#12151A] border border-[#252A33] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={partner.photo} name={partner.name} size="md" />
                      <div className="min-w-0">
                        <h3 className="font-display text-2xl font-bold leading-none truncate">
                          {ch.name}
                        </h3>
                        <p className="text-xs text-[#8F98A6] mt-1 truncate">
                          {partner.name} · {formatFrequencyLabel(ch.frequency, ch.customIntervalDays)} · {ch.status === 'paused' ? 'Paused' : 'Active'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="flex items-center justify-end gap-1 font-display text-3xl font-extrabold tabular-nums">
                        <Flame className={`w-5 h-5 ${ch.streak > 0 ? 'text-[#FF5A1F]' : 'text-[#3A414E]'}`} />
                        <span>{ch.streak}</span>
                      </div>
                      <p className="text-[11px] text-[#8F98A6] font-mono tabular-nums">Best {ch.bestStreak}</p>
                    </div>
                  </div>

                  <div className="divide-y divide-[#252A33] border-y border-[#252A33] text-xs">
                    {ch.exercises.map((e) => (
                      <div key={e.exercise} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#F4F6F8]">{getExerciseLabel(e.exercise)}</span>
                        <span className="font-mono text-[#8F98A6] tabular-nums">
                          Now {e.currentReps} · +{e.increment}/period
                        </span>
                      </div>
                    ))}
                  </div>

                  {myDone && ch.status === 'active' && (
                    <div className="text-xs font-semibold text-[#C8F135] inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      {bothDone ? 'Both finished' : 'You finished'} · {nextCountdown.label}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8F98A6]">
                    <span>
                      Period: {formatDateShort(ch.currentPeriodKey)} – {formatDateShort(ch.currentPeriodDueDate)} · Until 12:00 AM ({formatTimezoneLabel(ch.timezone)})
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => togglePauseChannel(ch)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#191D24] border border-[#252A33] text-[#F4F6F8] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[#252A33]"
                      >
                        {ch.status === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        {ch.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveChannel(ch)}
                        aria-label={`Archive ${ch.name}`}
                        className="min-h-[36px] px-3 rounded-lg bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Archived / declined */}
      {pastChannels.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-bold tracking-wide text-[#8F98A6]">
            Archived & Declined
          </h2>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-2xl overflow-hidden">
            {pastChannels.map((ch) => {
              const partner = renderPartner(ch);
              return (
                <div key={ch.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{ch.name}</p>
                    <p className="text-xs text-[#8F98A6]">
                      {partner.name} · {ch.status === 'declined' ? 'Declined' : 'Archived'} · Best streak {ch.bestStreak}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {ch.status === 'archived' && confirmDeleteId !== ch.id && (
                      <button
                        type="button"
                        onClick={() => restoreChannel(ch)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#191D24] border border-[#C8F135]/45 text-[#C8F135] hover:bg-[#C8F135] hover:text-[#090A0C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    )}
                    {confirmDeleteId === ch.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#191D24] text-xs font-semibold cursor-pointer"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteChannel(ch.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-[#FF5A1F] text-white text-xs font-bold cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ch.id)}
                        aria-label={`Delete ${ch.name}`}
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] border border-[#252A33] text-[#8F98A6] hover:text-[#FF7A3D] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
