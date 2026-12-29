import { Award, Check, CheckCircle2, Copy, Flame, Loader2, Lock, LogOut, Smartphone, Trophy } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { PWAInstallButton } from '../components/PWAInstallBanner';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { EXERCISE_LIST, getExerciseLabel } from '../lib/exercises';
import { BADGE_DEFS } from '../lib/motivation';
import { formatDateShort, getBrowserTimezone } from '../lib/periods';

const COMMON_TIMEZONES = [
  'UTC',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Toronto',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
  'Pacific/Auckland',
];

interface ProfilePageProps {
  onOpenPasswordSetup?: () => void;
}

export function ProfilePage({ onOpenPasswordSetup }: ProfilePageProps) {
  const { profile, workouts, hasPasswordProvider, updateProfileSettings, signOutUser, showToast } = useApp();
  const { isInstalled, guide } = usePWAInstall();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [timezone, setTimezone] = useState(profile?.timezone ?? getBrowserTimezone());
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const tzOptions = Array.from(new Set([timezone, getBrowserTimezone(), ...COMMON_TIMEZONES])).sort();
  const earnedBadges = new Set(profile?.badges ?? []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await updateProfileSettings({ displayName: displayName.trim(), timezone });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = async () => {
    if (!profile?.friendCode) return;
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopied(true);
      showToast('Friend code copied.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(profile.friendCode, 'info');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={profile?.photoURL} name={profile?.displayName || 'Athlete'} size="xl" />
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
              {profile?.displayName || 'Athlete'}
            </h1>
            <button
              type="button"
              onClick={handleCopyCode}
              className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-mono text-[#C8F135] hover:text-white cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              Code: {profile?.friendCode || '--------'}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={signOutUser}
          className="min-h-[44px] px-4 rounded-xl bg-[#191D24] border border-[#252A33] hover:border-[#FF5A1F] text-[#F4F6F8] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </header>

      {/* Lifetime Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <p className="text-xs text-[#8F98A6]">Workouts</p>
          <p className="font-display text-4xl font-extrabold tabular-nums mt-1 leading-none">
            {profile?.totalWorkouts ?? 0}
          </p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <p className="text-xs text-[#8F98A6]">Total Reps</p>
          <p className="font-display text-4xl font-extrabold tabular-nums mt-1 leading-none">
            {profile?.totalReps ?? 0}
          </p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <p className="text-xs text-[#8F98A6] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#FF5A1F]" />
            Best Streak
          </p>
          <p className="font-display text-4xl font-extrabold tabular-nums text-[#FF7A3D] mt-1 leading-none">
            {profile?.bestStreak ?? 0}
          </p>
        </div>
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4">
          <p className="text-xs text-[#8F98A6]">Badges</p>
          <p className="font-display text-4xl font-extrabold tabular-nums text-[#C8F135] mt-1 leading-none">
            {earnedBadges.size}/{BADGE_DEFS.length}
          </p>
        </div>
      </section>

      {/* Personal Bests across all 8 exercises */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[#C8F135]" />
          <h2 className="font-display text-2xl font-bold tracking-wide">Personal Bests</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {EXERCISE_LIST.map((ex) => {
            const pb = profile?.personalBests?.[ex.key] ?? 0;
            return (
              <div
                key={ex.key}
                className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4 space-y-1"
              >
                <p className="text-xs font-medium text-[#8F98A6]">{ex.label}</p>
                <p className={`font-display text-3xl font-extrabold tabular-nums leading-none ${pb > 0 ? 'text-[#F4F6F8]' : 'text-[#3A414E]'}`}>
                  {pb > 0 ? `${pb} reps` : '—'}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Badges shelf */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-[#FF5A1F]" />
          <h2 className="font-display text-2xl font-bold tracking-wide">Badges</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BADGE_DEFS.map((badge) => {
            const unlocked = earnedBadges.has(badge.id);
            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-4 space-y-1 ${
                  unlocked
                    ? 'bg-[#FF5A1F]/10 border-[#FF5A1F]/45'
                    : 'bg-[#12151A] border-[#252A33] opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#F4F6F8]">{badge.label}</p>
                  <span className={`text-[11px] font-mono ${unlocked ? 'text-[#C8F135]' : 'text-[#8F98A6]'}`}>
                    {unlocked ? 'Earned' : badge.requirementLabel}
                  </span>
                </div>
                <p className="text-xs text-[#8F98A6]">{badge.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Settings */}
      <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4">
        <h2 className="font-display text-2xl font-bold tracking-wide">Profile Settings</h2>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#8F98A6]">Display Name</span>
            <input
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[46px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-4 text-sm text-[#F4F6F8]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#8F98A6]">Default Time Zone (for challenges you create)</span>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-[46px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl px-3 text-sm text-[#F4F6F8]"
            >
              {tzOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving || !displayName.trim()}
              className="min-h-[46px] px-6 rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </section>

      {/* App & Security */}
      <section className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4">
        <h2 className="font-display text-2xl font-bold tracking-wide">App & Security</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F6F8]">
              <Smartphone className="w-4 h-4 text-[#C8F135]" />
              <span>{isInstalled ? 'Installed on this device' : `Install on ${guide.deviceLabel}`}</span>
            </div>
            {isInstalled ? (
              <p className="text-xs text-[#8F98A6] flex items-start gap-1.5 leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#C8F135] shrink-0 mt-0.5" />
                RepMates stays signed in as long as it remains installed on your {guide.deviceLabel}.
              </p>
            ) : (
              <>
                <p className="text-xs text-[#8F98A6] leading-relaxed">
                  Install RepMates on your {guide.deviceLabel} so you stay logged in every time you open it.
                </p>
                <PWAInstallButton />
              </>
            )}
          </div>

          <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F6F8]">
              <Lock className="w-4 h-4 text-[#FF7A3D]" />
              <span>Account Password</span>
            </div>
            {hasPasswordProvider ? (
              <p className="text-xs text-[#8F98A6] flex items-start gap-1.5 leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#C8F135] shrink-0 mt-0.5" />
                Password is linked to your account via Firebase Auth. You stay signed in until you sign out or uninstall the app.
              </p>
            ) : (
              <>
                <p className="text-xs text-[#8F98A6] leading-relaxed">
                  No password linked yet. Finish creating one so you can sign back in after reinstalling.
                </p>
                {onOpenPasswordSetup && (
                  <button
                    type="button"
                    onClick={onOpenPasswordSetup}
                    className="min-h-[44px] px-4 rounded-xl bg-[#191D24] border border-[#FF5A1F]/50 hover:bg-[#FF5A1F] text-[#FF7A3D] hover:text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Set Password
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Recent workouts */}
      {workouts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-wide">Recent Workouts</h2>
          <div className="divide-y divide-[#252A33] bg-[#12151A] border border-[#252A33] rounded-2xl overflow-hidden">
            {workouts.slice(0, 12).map((w) => (
              <div key={w.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#F4F6F8]">
                    {getExerciseLabel(w.exercise)}
                    {w.isPersonalBest && (
                      <span className="ml-2 text-xs font-bold text-[#C8F135]">PB</span>
                    )}
                  </p>
                  <p className="text-xs text-[#8F98A6]">
                    {formatDateShort(w.dateKey)} · {Math.floor(w.durationSec / 60)}:{String(w.durationSec % 60).padStart(2, '0')}
                    {w.completedChannelIds.length > 0 ? ` · ${w.completedChannelIds.length} ${w.completedChannelIds.length === 1 ? 'challenge' : 'challenges'}` : ' · Solo'}
                  </p>
                </div>
                <span className="font-display text-2xl font-extrabold tabular-nums text-[#F4F6F8]">
                  {w.reps}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
