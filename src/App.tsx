import { Activity, Flame, Home, Loader2, PlusCircle, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from './components/Avatar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { InstallGuideModal, PWAInstallButton } from './components/PWAInstallBanner';
import { WorkoutRecorderModal } from './components/WorkoutRecorderModal';
import { WorkoutSummaryModal } from './components/WorkoutSummaryModal';
import { AppProvider, useApp } from './context/AppContext';
import { usePWAInstall } from './hooks/usePWAInstall';
import { ActivityPage } from './pages/ActivityPage';
import { ChallengesPage } from './pages/ChallengesPage';
import { ChannelsPage } from './pages/ChannelsPage';
import { FriendsPage } from './pages/FriendsPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NewChannelPage } from './pages/NewChannelPage';
import { ProfilePage } from './pages/ProfilePage';
import { SetupPasswordPage } from './pages/SetupPasswordPage';
import type { AppPage, ExerciseKey, SharedSetTarget, WorkoutSummaryResult } from './types';

const INSTALL_PROMPT_SESSION_KEY = 'repmates_install_prompted_v1';

const NAV_ITEMS: Array<{ key: AppPage; label: string; icon: typeof Home }> = [
  { key: 'home', label: 'Home', icon: Home },
  { key: 'challenges', label: 'Streak', icon: Flame },
  { key: 'channels', label: 'Add', icon: PlusCircle },
  { key: 'collage', label: 'Activity', icon: Activity },
  { key: 'friends', label: 'Friends', icon: Users },
];

function AppShell() {
  const {
    authReady,
    firebaseUser,
    profile,
    profileLoading,
    hasPasswordProvider,
    incomingFriendRequests,
    incomingChannels,
    toast,
    clearToast,
  } = useApp();

  const { isInstalled } = usePWAInstall();

  const [page, setPage] = useState<AppPage>('home');
  const [channelDefaultFriend, setChannelDefaultFriend] = useState<string | undefined>(undefined);
  const [activeWorkout, setActiveWorkout] = useState<{
    exercise: ExerciseKey;
    targets: SharedSetTarget[];
  } | null>(null);
  const [workoutSummary, setWorkoutSummary] = useState<WorkoutSummaryResult | null>(null);
  const [passwordSetupDeferred, setPasswordSetupDeferred] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(INSTALL_PROMPT_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const isPasswordDeferredForUser = (() => {
    if (passwordSetupDeferred) return true;
    if (!firebaseUser) return false;
    try {
      return window.localStorage.getItem(`repmates_skip_pw_${firebaseUser.uid}`) === '1';
    } catch {
      return false;
    }
  })();

  const deferPasswordSetup = () => {
    setPasswordSetupDeferred(true);
    if (firebaseUser) {
      try {
        window.localStorage.setItem(`repmates_skip_pw_${firebaseUser.uid}`, '1');
      } catch {
        // Ignore storage errors
      }
    }
  };

  const openPasswordSetup = () => {
    setPasswordSetupDeferred(false);
    if (firebaseUser) {
      try {
        window.localStorage.removeItem(`repmates_skip_pw_${firebaseUser.uid}`);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const dismissInstallModal = () => {
    setShowInstallModal(false);
    try {
      window.sessionStorage.setItem(INSTALL_PROMPT_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-dvh bg-[#090A0C] text-[#F4F6F8] flex flex-col items-center justify-center gap-3">
        <span className="font-display text-3xl font-extrabold tracking-widest">REPMATES</span>
        <Loader2 className="w-6 h-6 text-[#FF5A1F] animate-spin" />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <LoginPage />
        {!isInstalled && showInstallModal && (
          <InstallGuideModal
            onClose={dismissInstallModal}
            continueLabel="Continue in browser & sign in"
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  if (!hasPasswordProvider && !isPasswordDeferredForUser) {
    return (
      <>
        <SetupPasswordPage
          onComplete={openPasswordSetup}
          onDeferWhenDisabled={deferPasswordSetup}
        />
        <OfflineIndicator />
      </>
    );
  }

  const openNewChannel = (friendUid?: string) => {
    setChannelDefaultFriend(friendUid);
    setPage('new-channel');
  };

  const handleStartWorkout = (exercise: ExerciseKey, targets: SharedSetTarget[]) => {
    setActiveWorkout({ exercise, targets });
  };

  const totalPendingAlerts = incomingFriendRequests.length + incomingChannels.length;

  return (
    <div className="min-h-dvh bg-[#090A0C] text-[#F4F6F8] flex flex-col">
      {/* Compact 3-zone top bar (52px on mobile) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-[64px] bg-[#090A0C]/90 backdrop-blur-md border-b border-[#252A33] pt-safe">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setPage('home')}
            className="font-display text-2xl font-extrabold tracking-widest text-[#F4F6F8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            REPMATES
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = page === item.key || (item.key === 'channels' && page === 'new-channel');
              const badgeCount =
                item.key === 'friends'
                  ? incomingFriendRequests.length
                  : item.key === 'channels'
                    ? incomingChannels.length
                    : 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setPage(item.key)}
                  className={`relative py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#F4F6F8]' : 'text-[#8F98A6] hover:text-[#F4F6F8]'
                  }`}
                >
                  {item.label}
                  {badgeCount > 0 && (
                    <span className="ml-1.5 text-[11px] font-mono text-[#FF7A3D] tabular-nums">
                      ({badgeCount})
                    </span>
                  )}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[21px] h-0.5 bg-[#FF5A1F]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setPage('profile')}
              aria-label="Open profile"
              className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-end gap-2 cursor-pointer whitespace-nowrap shrink-0 rounded-full ${
                page === 'profile' ? 'ring-2 ring-[#FF5A1F] ring-offset-2 ring-offset-[#090A0C]' : ''
              }`}
            >
              <span className="hidden sm:inline text-xs font-semibold text-[#C7CDD6] max-w-[120px] truncate">
                {profile?.displayName?.split(' ')[0] || 'Profile'}
              </span>
              <Avatar src={profile?.photoURL} name={profile?.displayName || 'Athlete'} size="sm" />
            </button>
          </div>
        </div>
      </header>

      {/* Main content area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12">
        {page === 'home' && (
          <HomePage
            onNavigate={setPage}
            onStartWorkout={handleStartWorkout}
            onOpenNewChannel={() => openNewChannel()}
          />
        )}
        {page === 'challenges' && (
          <ChallengesPage
            onStartWorkout={handleStartWorkout}
            onOpenNewChannel={() => openNewChannel()}
          />
        )}
        {page === 'channels' && (
          <ChannelsPage onOpenNewChannel={() => openNewChannel()} />
        )}
        {page === 'new-channel' && (
          <NewChannelPage
            defaultFriendUid={channelDefaultFriend}
            onBack={() => {
              setChannelDefaultFriend(undefined);
              setPage('channels');
            }}
            onCreated={() => {
              setChannelDefaultFriend(undefined);
              setPage('channels');
            }}
            onGoToFriends={() => setPage('friends')}
          />
        )}
        {page === 'collage' && <ActivityPage onStartWorkout={handleStartWorkout} />}
        {page === 'friends' && (
          <FriendsPage onCreateChannelWithFriend={(fUid) => openNewChannel(fUid)} />
        )}
        {page === 'profile' && (
          <ProfilePage onOpenPasswordSetup={openPasswordSetup} />
        )}
      </main>

      {/* Mobile bottom thumb-zone tab bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-[58px] bg-[#090A0C]/92 backdrop-blur-md border-t border-[#252A33] grid grid-cols-5 pb-safe"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.key || (item.key === 'channels' && page === 'new-channel');
          const hasPending =
            (item.key === 'friends' && incomingFriendRequests.length > 0) ||
            (item.key === 'channels' && incomingChannels.length > 0) ||
            (item.key === 'home' && totalPendingAlerts > 0);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setPage(item.key)}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                active ? 'text-[#FF5A1F]' : 'text-[#8F98A6]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
              <span className="text-[10px] font-semibold tracking-tight leading-none">
                {item.label}
              </span>
              {hasPending && item.key !== 'home' && (
                <span className="absolute top-2 right-[28%] w-2 h-2 rounded-full bg-[#C8F135]" aria-label="Pending invite" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl border shadow-xl flex items-center justify-between gap-3 text-sm font-semibold animate-celebrate-pop ${
              toast.tone === 'success'
                ? 'bg-[#191D24] border-[#C8F135]/60 text-[#C8F135]'
                : toast.tone === 'error'
                  ? 'bg-[#191D24] border-[#FF5A1F] text-[#FF7A3D]'
                  : 'bg-[#191D24] border-[#252A33] text-[#F4F6F8]'
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label="Dismiss notification"
              className="text-[#8F98A6] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active camera workout & summary modals */}
      {activeWorkout && (
        <WorkoutRecorderModal
          exercise={activeWorkout.exercise}
          targets={activeWorkout.targets}
          onClose={() => setActiveWorkout(null)}
          onComplete={(summary) => {
            setActiveWorkout(null);
            setWorkoutSummary(summary);
          }}
        />
      )}

      {workoutSummary && (
        <WorkoutSummaryModal
          summary={workoutSummary}
          onClose={() => setWorkoutSummary(null)}
        />
      )}

      {!isInstalled && showInstallModal && (
        <InstallGuideModal onClose={dismissInstallModal} />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
