import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  createFirestoreId,
  db,
  ensureIOSLocalAuthPersistence,
  generateFriendCode,
  handleFirestoreError,
  linkPasswordToAccount,
  logOut,
  makeFriendshipId,
  OperationType,
  signInWithEmailPassword,
  signInWithGoogle,
} from '../lib/firebase';
import { evaluateNewBadges } from '../lib/motivation';
import {
  computeInitialPeriod,
  evaluateChannelRollover,
  getBrowserTimezone,
  getDateKeyInTz,
  getStoredRepsForMember,
  getWorkoutRepsInChannelPeriod,
  isChannelPeriodExpired,
  isValidTimezone,
} from '../lib/periods';
import type {
  ActivityItem,
  Channel,
  ChannelExerciseConfig,
  ChannelFrequency,
  ExerciseKey,
  FriendCodeDoc,
  Friendship,
  UserProfile,
  WorkoutRecord,
} from '../types';
import { FRIEND_CODE_REGEX } from '../types';

export interface CreateChannelInput {
  name: string;
  friend: { uid: string; displayName: string; photoURL: string };
  exercise: {
    exercise: ExerciseKey;
    startReps: number;
    increment: number;
    maxReps: number;
  };
  frequency: ChannelFrequency;
  customIntervalDays?: number;
  timezone?: string;
}

export interface RecordWorkoutInput {
  exercise: ExerciseKey;
  totalReps: number;
  durationSec: number;
  completedChannelIds: string[];
}

export interface RecordWorkoutOutcome {
  isPersonalBest: boolean;
  previousBest: number;
  newBadges: string[];
  streakExtendedChannelIds: string[];
  channelStreaksAfter: Record<string, { streak: number; bothCompleted: boolean }>;
}

export interface FriendSummary {
  friendshipId: string;
  uid: string;
  displayName: string;
  photoURL: string;
  friendCode: string;
  since?: unknown;
}

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  authError: string | null;
  friendships: Friendship[];
  acceptedFriends: FriendSummary[];
  incomingFriendRequests: Friendship[];
  outgoingFriendRequests: Friendship[];
  channels: Channel[];
  activeChannels: Channel[];
  incomingChannels: Channel[];
  outgoingPendingChannels: Channel[];
  activityItems: ActivityItem[];
  workouts: WorkoutRecord[];
  signIn: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; message?: string }>;
  hasPasswordProvider: boolean;
  setAccountPassword: (password: string) => Promise<{ ok: boolean; errorCode?: string; message?: string }>;
  signOutUser: () => Promise<void>;
  sendFriendRequestByCode: (rawCode: string) => Promise<{ ok: boolean; message: string }>;
  respondToFriendship: (friendship: Friendship, accept: boolean) => Promise<void>;
  removeFriendship: (friendshipId: string) => Promise<void>;
  createChannel: (input: CreateChannelInput) => Promise<Channel>;
  respondToChannel: (channel: Channel, accept: boolean) => Promise<void>;
  togglePauseChannel: (channel: Channel) => Promise<void>;
  archiveChannel: (channel: Channel) => Promise<void>;
  restoreChannel: (channel: Channel) => Promise<void>;
  deleteChannel: (channelId: string) => Promise<void>;
  recordSharedWorkoutSet: (input: RecordWorkoutInput) => Promise<RecordWorkoutOutcome>;
  deleteActivityItem: (itemId: string) => Promise<void>;
  updateProfileSettings: (updates: { displayName: string; timezone: string }) => Promise<void>;
  toast: { message: string; tone: 'success' | 'info' | 'error' } | null;
  showToast: (message: string, tone?: 'success' | 'info' | 'error') => void;
  clearToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function sanitizeDisplayName(name: string | null | undefined): string {
  const cleaned = (name || 'Athlete').trim().slice(0, 60);
  return cleaned.length > 0 ? cleaned : 'Athlete';
}

function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('https://') && url.length <= 500) return url;
  return '';
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

const PROFILE_CACHE_PREFIX = 'repmates_profile_cache_';

function readCachedProfile(userId: string): UserProfile | null {
  try {
    const raw = window.localStorage.getItem(`${PROFILE_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed && parsed.uid === userId && typeof parsed.friendCode === 'string') {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeCachedProfile(prof: UserProfile): void {
  try {
    // Strip non-serializable Firestore timestamps before caching
    const { createdAt: _c, updatedAt: _u, ...serializable } = prof;
    void _c;
    void _u;
    window.localStorage.setItem(`${PROFILE_CACHE_PREFIX}${prof.uid}`, JSON.stringify(serializable));
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

function clearCachedProfile(userId?: string): void {
  try {
    if (userId) {
      window.localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${userId}`);
    } else {
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(PROFILE_CACHE_PREFIX)) {
          window.localStorage.removeItem(key);
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([]);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'info' | 'error' } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const rolloverAttemptedRef = useRef<Set<string>>(new Set());
  const retroSyncAttemptedRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((message: string, tone: 'success' | 'info' | 'error' = 'info') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Auth listener + fast cached profile entry with background Firestore sync
  useEffect(() => {
    let active = true;
    // Ask the browser/OS to protect app storage from automatic eviction
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => undefined);
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setProfile(null);
        setFriendships([]);
        setChannels([]);
        setActivityItems([]);
        setWorkouts([]);
        setProfileLoading(false);
        setAuthReady(true);
        return;
      }

      // Migrate any existing iOS IndexedDB auth session into localStorage so future
      // Home Screen app launches restore the session immediately.
      void ensureIOSLocalAuthPersistence();

      // If we've already signed in before on this device, jump straight in with the cached profile
      // while Firestore refreshes everything live in the background.
      const cached = readCachedProfile(user.uid);
      if (cached) {
        setProfile(cached);
        setProfileLoading(false);
        setAuthReady(true);
      } else {
        setProfileLoading(true);
      }

      const userPath = `users/${user.uid}`;
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (!active) return;
        if (userSnap.exists()) {
          const data = userSnap.data() as UserProfile;
          setProfile(data);
          writeCachedProfile(data);
          // Ensure the user's friendCodes lookup doc exists so friends can always find them
          if (data.friendCode && FRIEND_CODE_REGEX.test(data.friendCode)) {
            const ownCodeRef = doc(db, 'friendCodes', data.friendCode);
            getDoc(ownCodeRef)
              .then((codeSnap) => {
                if (!codeSnap.exists()) {
                  return setDoc(ownCodeRef, {
                    uid: user.uid,
                    displayName: sanitizeDisplayName(data.displayName),
                    photoURL: sanitizePhotoUrl(data.photoURL),
                    createdAt: serverTimestamp(),
                  });
                }
                return undefined;
              })
              .catch((codeErr) => {
                console.warn('Could not verify own friendCode doc:', codeErr);
              });
          }
        } else {
          // Reserve a unique 8-character friend code
          let code = generateFriendCode();
          for (let attempt = 0; attempt < 5; attempt++) {
            const codeSnap = await getDoc(doc(db, 'friendCodes', code));
            if (!codeSnap.exists()) break;
            code = generateFriendCode();
          }

          const newProfile: UserProfile = {
            uid: user.uid,
            displayName: sanitizeDisplayName(user.displayName),
            photoURL: sanitizePhotoUrl(user.photoURL),
            friendCode: code,
            timezone: getBrowserTimezone(),
            personalBests: {},
            badges: [],
            totalWorkouts: 0,
            totalReps: 0,
            bestStreak: 0,
          };

          const batch = writeBatch(db);
          batch.set(doc(db, 'users', user.uid), {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
            uid: user.uid,
            email: (user.email || '').slice(0, 200),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'friendCodes', code), {
            uid: user.uid,
            displayName: newProfile.displayName,
            photoURL: newProfile.photoURL,
            createdAt: serverTimestamp(),
          });
          await batch.commit();
          if (!active) return;
          setProfile(newProfile);
          writeCachedProfile(newProfile);
        }
      } catch (err) {
        console.error('Failed to bootstrap profile:', err);
        if (!cached) {
          handleFirestoreError(err, OperationType.WRITE, userPath);
        }
      } finally {
        if (active) {
          setProfileLoading(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const uid = firebaseUser?.uid ?? null;

  // Real-time listeners gated on authReady && uid
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          writeCachedProfile(data);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      },
    );

    const friendshipsQuery = query(
      collection(db, 'friendships'),
      where('userIds', 'array-contains', uid),
      limit(100),
    );
    const unsubFriendships = onSnapshot(
      friendshipsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Friendship);
        list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setFriendships(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'friendships');
      },
    );

    const channelsQuery = query(
      collection(db, 'channels'),
      where('participantIds', 'array-contains', uid),
      limit(100),
    );
    const unsubChannels = onSnapshot(
      channelsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Channel);
        list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setChannels(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'channels');
      },
    );

    const activityQuery = query(
      collection(db, 'activity'),
      where('visibleTo', 'array-contains', uid),
      limit(80),
    );
    const unsubActivity = onSnapshot(
      activityQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ActivityItem);
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setActivityItems(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'activity');
      },
    );

    const workoutsQuery = query(
      collection(db, 'workouts'),
      where('userId', '==', uid),
      limit(100),
    );
    const unsubWorkouts = onSnapshot(
      workoutsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as WorkoutRecord);
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setWorkouts(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'workouts');
      },
    );

    return () => {
      unsubProfile();
      unsubFriendships();
      unsubChannels();
      unsubActivity();
      unsubWorkouts();
    };
  }, [authReady, uid]);

  // Evaluate expired active channel periods OUTSIDE onSnapshot
  useEffect(() => {
    if (!uid || channels.length === 0) return;

    const now = new Date();
    for (const ch of channels) {
      if (ch.status !== 'active') continue;
      const attemptKey = `${ch.id}:${ch.currentPeriodKey}`;
      if (rolloverAttemptedRef.current.has(attemptKey)) continue;

      const patch = evaluateChannelRollover(ch, now);
      if (!patch) continue;

      rolloverAttemptedRef.current.add(attemptKey);
      updateDoc(doc(db, 'channels', ch.id), {
        currentPeriodKey: patch.currentPeriodKey,
        currentPeriodDueDate: patch.currentPeriodDueDate,
        lastEvaluatedPeriodKey: patch.lastEvaluatedPeriodKey,
        exercises: patch.exercises,
        streak: patch.streak,
        creatorProgressPeriod: patch.creatorProgressPeriod,
        friendProgressPeriod: patch.friendProgressPeriod,
        creatorCompletedExercises: patch.creatorCompletedExercises,
        friendCompletedExercises: patch.friendCompletedExercises,
        creatorDonePeriod: patch.creatorDonePeriod,
        friendDonePeriod: patch.friendDonePeriod,
        creatorRepsDone: patch.creatorRepsDone,
        friendRepsDone: patch.friendRepsDone,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        console.warn('Channel rollover skipped (may have already been updated by friend):', err);
      });
    }
  }, [uid, channels]);

  // Auto-credit reps already logged in `workouts` during an active, non-expired challenge's period
  // (e.g. did 5 push-ups with Friend A, then started a 3 push-up challenge with Friend B -> instantly done!)
  useEffect(() => {
    if (!uid || channels.length === 0 || workouts.length === 0) return;

    const nowMs = Date.now();
    for (const ch of channels) {
      if (ch.status !== 'active' || !ch.currentPeriodKey || !ch.currentPeriodDueDate) continue;
      if (isChannelPeriodExpired(ch, nowMs)) continue;

      const exCfg = ch.exercises[0];
      if (!exCfg) continue;

      const isCreator = ch.creatorId === uid;
      const myProgressPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
      const myCompletedList =
        myProgressPeriod === ch.currentPeriodKey
          ? [...(isCreator ? ch.creatorCompletedExercises : ch.friendCompletedExercises)]
          : [];

      if (myCompletedList.includes(exCfg.exercise)) continue;

      const storedReps = getStoredRepsForMember(ch, isCreator);
      const workoutReps = Math.min(100000, getWorkoutRepsInChannelPeriod(ch, exCfg.exercise, workouts));
      if (workoutReps <= storedReps) continue;

      const attemptKey = `${ch.id}:${ch.currentPeriodKey}:${workoutReps}`;
      if (retroSyncAttemptedRef.current.has(attemptKey)) continue;
      retroSyncAttemptedRef.current.add(attemptKey);

      const completedNow = workoutReps >= exCfg.currentReps;
      const nextCompletedList = completedNow
        ? Array.from(new Set([...myCompletedList, exCfg.exercise])).slice(0, 8)
        : myCompletedList;
      const allDoneForMe = ch.exercises.every((e) => nextCompletedList.includes(e.exercise));
      const otherDonePeriod = isCreator ? ch.friendDonePeriod : ch.creatorDonePeriod;
      const bothDoneNow = allDoneForMe && otherDonePeriod === ch.currentPeriodKey;
      const shouldCreditStreak = bothDoneNow && ch.streakCreditedPeriod !== ch.currentPeriodKey;

      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (isCreator) {
        patch.creatorProgressPeriod = ch.currentPeriodKey;
        patch.creatorCompletedExercises = nextCompletedList;
        patch.creatorRepsDone = workoutReps;
        patch.creatorDonePeriod = allDoneForMe ? ch.currentPeriodKey : ch.creatorDonePeriod;
      } else {
        patch.friendProgressPeriod = ch.currentPeriodKey;
        patch.friendCompletedExercises = nextCompletedList;
        patch.friendRepsDone = workoutReps;
        patch.friendDonePeriod = allDoneForMe ? ch.currentPeriodKey : ch.friendDonePeriod;
      }
      if (shouldCreditStreak) {
        const nextStreak = ch.streak + 1;
        patch.streak = nextStreak;
        patch.bestStreak = Math.max(ch.bestStreak, nextStreak);
        patch.streakCreditedPeriod = ch.currentPeriodKey;
        patch.totalCompletedPeriods = ch.totalCompletedPeriods + 1;
      }

      updateDoc(doc(db, 'channels', ch.id), patch)
        .then(() => {
          if (completedNow) {
            showToast(`Your earlier reps counted — "${ch.name}" is complete!`, 'success');
          } else {
            showToast(
              `Counted ${workoutReps}/${exCfg.currentReps} earlier reps toward "${ch.name}".`,
              'info',
            );
          }
        })
        .catch((err) => {
          console.warn('Retroactive rep sync skipped:', err);
          retroSyncAttemptedRef.current.delete(attemptKey);
        });
    }
  }, [uid, channels, workouts, showToast]);

  // Derived collections
  const acceptedFriends = useMemo<FriendSummary[]>(() => {
    if (!uid) return [];
    return friendships
      .filter((f) => f.status === 'accepted')
      .map((f) => {
        const isRequester = f.requesterId === uid;
        return {
          friendshipId: f.id,
          uid: isRequester ? f.recipientId : f.requesterId,
          displayName: isRequester ? f.recipientName : f.requesterName,
          photoURL: isRequester ? f.recipientPhoto : f.requesterPhoto,
          friendCode: isRequester ? f.recipientCode : f.requesterCode,
          since: f.updatedAt,
        };
      });
  }, [friendships, uid]);

  const incomingFriendRequests = useMemo(
    () => (uid ? friendships.filter((f) => f.status === 'pending' && f.recipientId === uid) : []),
    [friendships, uid],
  );

  const outgoingFriendRequests = useMemo(
    () => (uid ? friendships.filter((f) => f.status === 'pending' && f.requesterId === uid) : []),
    [friendships, uid],
  );

  const activeChannels = useMemo(
    () => channels.filter((c) => c.status === 'active'),
    [channels],
  );

  const incomingChannels = useMemo(
    () => (uid ? channels.filter((c) => c.status === 'pending' && c.friendId === uid) : []),
    [channels, uid],
  );

  const outgoingPendingChannels = useMemo(
    () => (uid ? channels.filter((c) => c.status === 'pending' && c.creatorId === uid) : []),
    [channels, uid],
  );

  const [passwordLinkedTick, setPasswordLinkedTick] = useState(0);

  const hasPasswordProvider = useMemo(() => {
    void passwordLinkedTick;
    return firebaseUser?.providerData.some((p) => p.providerId === 'password') ?? false;
  }, [firebaseUser, passwordLinkedTick]);

  // Actions
  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        return;
      }
      if (
        code === 'auth/popup-blocked' ||
        msg.includes('popup-blocked')
      ) {
        setAuthError(
          'Your browser blocked the Google sign-in window. Open this link in Safari (not an in-app browser), tap Allow when asked about pop-ups, and try again.',
        );
        return;
      }
      if (
        msg.toLowerCase().includes('initial state') ||
        msg.toLowerCase().includes('sessionstorage') ||
        code === 'auth/web-storage-unsupported'
      ) {
        setAuthError(
          'iPhone blocked sign-in storage. Open this link directly in Safari (turn off Private Browsing and make sure it is not opened inside Messages/Instagram), sign in there first, then add it to your Home Screen.',
        );
        return;
      }
      setAuthError(msg);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message?: string }> => {
      setAuthError(null);
      try {
        await signInWithEmailPassword(email, password);
        return { ok: true };
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
          return { ok: false, message: 'Incorrect email or password. Try again or continue with Google.' };
        }
        if (code === 'auth/operation-not-allowed') {
          return { ok: false, message: 'Email/Password sign-in is not enabled yet. Please continue with Google.' };
        }
        if (code === 'auth/too-many-requests') {
          return { ok: false, message: 'Too many attempts. Wait a moment and try again.' };
        }
        return { ok: false, message: 'Could not sign in. Please try again or use Google.' };
      }
    },
    [],
  );

  const setAccountPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; errorCode?: string; message?: string }> => {
      try {
        await linkPasswordToAccount(password);
        await auth.currentUser?.reload();
        if (auth.currentUser) {
          setFirebaseUser(auth.currentUser);
        }
        setPasswordLinkedTick((t) => t + 1);
        showToast('Password saved. You are all set.', 'success');
        return { ok: true };
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/operation-not-allowed') {
          return { ok: false, errorCode: code };
        }
        if (code === 'auth/weak-password') {
          return { ok: false, errorCode: code, message: 'Choose a stronger password (at least 6 characters).' };
        }
        if (code === 'auth/requires-recent-login') {
          return {
            ok: false,
            errorCode: code,
            message: 'For security, sign out and back in with Google before setting a password.',
          };
        }
        if (code === 'auth/credential-already-in-use' || code === 'auth/provider-already-linked') {
          setPasswordLinkedTick((t) => t + 1);
          return { ok: true };
        }
        return {
          ok: false,
          errorCode: code || 'unknown',
          message: err instanceof Error ? err.message : 'Could not save password.',
        };
      }
    },
    [showToast],
  );

  const signOutUser = useCallback(async () => {
    const currentUid = firebaseUser?.uid;
    clearCachedProfile(currentUid);
    try {
      if (currentUid) {
        window.localStorage.removeItem(`repmates_skip_pw_${currentUid}`);
      }
      window.sessionStorage.removeItem('repmates_install_prompted_v1');
    } catch {
      // Ignore storage errors
    }
    await logOut();
    rolloverAttemptedRef.current.clear();
    retroSyncAttemptedRef.current.clear();
  }, [firebaseUser?.uid]);

  const sendFriendRequestByCode = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
      if (!uid || !profile) {
        return { ok: false, message: 'Sign in first to add friends.' };
      }
      const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!FRIEND_CODE_REGEX.test(code)) {
        return { ok: false, message: 'Enter a valid 8-character friend code.' };
      }
      if (code === profile.friendCode) {
        return { ok: false, message: "That's your own friend code." };
      }

      try {
        const codeSnap = await getDoc(doc(db, 'friendCodes', code));
        if (!codeSnap.exists()) {
          return { ok: false, message: `No athlete found with code ${code}.` };
        }
        const target = codeSnap.data() as FriendCodeDoc;
        if (target.uid === uid) {
          return { ok: false, message: "That's your own friend code." };
        }

        const fId = makeFriendshipId(uid, target.uid);
        const existingSnap = await getDoc(doc(db, 'friendships', fId));
        if (existingSnap.exists()) {
          const ex = existingSnap.data() as Friendship;
          if (ex.status === 'accepted') {
            return { ok: false, message: `You're already friends with ${target.displayName}.` };
          }
          if (ex.status === 'pending') {
            return {
              ok: false,
              message:
                ex.requesterId === uid
                  ? `Request already sent to ${target.displayName}.`
                  : `${target.displayName} already sent you a request — accept it below.`,
            };
          }
          // Declined before -> allow fresh request by removing old doc first
          await deleteDoc(doc(db, 'friendships', fId));
        }

        const userIds = [uid, target.uid].sort();
        const myCode = profile.friendCode;
        if (!FRIEND_CODE_REGEX.test(myCode)) {
          return {
            ok: false,
            message: 'Your friend code is still loading. Wait a moment and try again.',
          };
        }

        await setDoc(doc(db, 'friendships', fId), {
          id: fId,
          userIds,
          requesterId: uid,
          recipientId: target.uid,
          requesterName: sanitizeDisplayName(profile.displayName),
          requesterPhoto: sanitizePhotoUrl(profile.photoURL),
          requesterCode: myCode,
          recipientName: sanitizeDisplayName(target.displayName),
          recipientPhoto: sanitizePhotoUrl(target.photoURL),
          recipientCode: code,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        showToast(`Friend request sent to ${target.displayName}.`, 'success');
        return { ok: true, message: `Request sent to ${target.displayName}. Waiting for them to accept.` };
      } catch (err) {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error('sendFriendRequestByCode failed:', { errCode, errMsg, err });

        if (errMsg.toLowerCase().includes('quota exceeded')) {
          return {
            ok: false,
            message: 'Daily database limit reached. Please try again tomorrow.',
          };
        }
        if (errCode === 'permission-denied' || errMsg.includes('Missing or insufficient permissions')) {
          if (firebaseUser && !firebaseUser.emailVerified) {
            return {
              ok: false,
              message: 'Please sign in with Google (verified account required to send friend requests).',
            };
          }
          return {
            ok: false,
            message: 'Permission denied while sending request. Refresh the app and try again.',
          };
        }
        if (errCode === 'unavailable' || errMsg.toLowerCase().includes('offline')) {
          return {
            ok: false,
            message: 'You appear to be offline. Check your connection and try again.',
          };
        }
        return {
          ok: false,
          message: `Could not send request: ${errMsg}`,
        };
      }
    },
    [uid, profile, firebaseUser, showToast],
  );

  const respondToFriendship = useCallback(
    async (friendship: Friendship, accept: boolean) => {
      if (!uid || !profile) return;
      const path = `friendships/${friendship.id}`;
      try {
        await updateDoc(doc(db, 'friendships', friendship.id), {
          status: accept ? 'accepted' : 'declined',
          recipientName: profile.displayName,
          recipientPhoto: profile.photoURL,
          updatedAt: serverTimestamp(),
        });
        showToast(
          accept ? `You and ${friendship.requesterName} are now friends.` : 'Friend request declined.',
          accept ? 'success' : 'info',
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, profile, showToast],
  );

  const removeFriendship = useCallback(
    async (friendshipId: string) => {
      const path = `friendships/${friendshipId}`;
      try {
        await deleteDoc(doc(db, 'friendships', friendshipId));
        showToast('Removed from friends list.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [showToast],
  );

  const createChannel = useCallback(
    async (input: CreateChannelInput): Promise<Channel> => {
      if (!uid || !profile) {
        throw new Error('Sign in first to send a challenge.');
      }
      if (!input.friend?.uid || input.friend.uid === uid) {
        throw new Error('Choose a valid friend to challenge.');
      }
      const id = createFirestoreId('ch');
      const single = input.exercise;
      const safeStart = Number.isFinite(single.startReps) ? single.startReps : 10;
      const safeInc = Number.isFinite(single.increment) ? single.increment : 0;
      const startReps = Math.max(1, Math.min(500, Math.round(safeStart)));
      const increment = Math.max(0, Math.min(200, Math.round(safeInc)));

      const exercises: ChannelExerciseConfig[] = [
        {
          exercise: single.exercise,
          startReps,
          currentReps: startReps,
          increment,
          maxReps: 0,
        },
      ];

      const rawCustomDays = Number.isFinite(input.customIntervalDays) ? input.customIntervalDays! : 1;
      const customDays =
        input.frequency === 'custom'
          ? Math.max(1, Math.min(365, Math.round(rawCustomDays)))
          : undefined;

      const rawTz = input.timezone && isValidTimezone(input.timezone)
        ? input.timezone
        : profile.timezone || getBrowserTimezone();
      const cleanTimezone = rawTz.trim().slice(0, 64) || 'UTC';
      const cleanName = input.name.trim().slice(0, 60) || 'Workout Challenge';

      const newChannel: Channel = {
        id,
        name: cleanName,
        creatorId: uid,
        friendId: input.friend.uid,
        participantIds: [uid, input.friend.uid].sort(),
        creatorName: sanitizeDisplayName(profile.displayName),
        creatorPhoto: sanitizePhotoUrl(profile.photoURL),
        friendName: sanitizeDisplayName(input.friend.displayName),
        friendPhoto: sanitizePhotoUrl(input.friend.photoURL),
        timezone: cleanTimezone,
        frequency: input.frequency,
        ...(customDays !== undefined ? { customIntervalDays: customDays } : {}),
        restDays: [],
        exercises,
        status: 'pending',
        streak: 0,
        bestStreak: 0,
        anchorDate: '',
        currentPeriodKey: '',
        currentPeriodDueDate: '',
        lastEvaluatedPeriodKey: '',
        streakCreditedPeriod: '',
        creatorProgressPeriod: '',
        friendProgressPeriod: '',
        creatorCompletedExercises: [],
        friendCompletedExercises: [],
        creatorDonePeriod: '',
        friendDonePeriod: '',
        totalCompletedPeriods: 0,
      };

      const path = `channels/${id}`;
      const payload = {
        ...newChannel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        try {
          await setDoc(doc(db, 'channels', id), payload);
        } catch (firstErr) {
          const firstCode =
            typeof firstErr === 'object' && firstErr !== null && 'code' in firstErr
              ? String((firstErr as { code?: unknown }).code)
              : '';
          if (firstCode === 'permission-denied' && auth.currentUser) {
            // Refresh the ID token once in case email_verified or auth claims were stale
            await auth.currentUser.getIdToken(true).catch(() => undefined);
            await setDoc(doc(db, 'channels', id), payload);
          } else {
            throw firstErr;
          }
        }
        showToast(
          `Challenge sent to ${newChannel.friendName}! Find it under Waiting on Friend.`,
          'success',
        );
        return newChannel;
      } catch (err) {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error('createChannel failed:', { errCode, errMsg, path, newChannel, err });

        let readable = `Could not send challenge: ${errMsg}`;
        if (errMsg.toLowerCase().includes('quota exceeded')) {
          readable = 'Daily database limit reached. Please try again tomorrow.';
        } else if (errCode === 'permission-denied' || errMsg.includes('Missing or insufficient permissions')) {
          let verifiedClaim = 'unknown';
          let meExists = 'unknown';
          let friendExists = 'unknown';
          try {
            const [tok, meSnap, frSnap] = await Promise.all([
              auth.currentUser?.getIdTokenResult(false).catch(() => null),
              getDoc(doc(db, 'users', uid)).catch((e) => {
                console.warn('Diag meSnap failed:', e);
                return null;
              }),
              getDoc(doc(db, 'users', input.friend.uid)).catch((e) => {
                console.warn('Diag frSnap failed:', e);
                return null;
              }),
            ]);
            verifiedClaim = String(tok?.claims?.email_verified ?? 'none');
            meExists = meSnap ? String(meSnap.exists()) : 'err';
            friendExists = frSnap ? String(frSnap.exists()) : 'err';
          } catch {
            // Ignore diagnostic errors
          }

          if (verifiedClaim === 'false' || (firebaseUser && !firebaseUser.emailVerified)) {
            readable = 'Your account email is not verified. Sign out and sign back in with Google.';
          } else if (friendExists === 'false') {
            readable = `Your friend's profile (${newChannel.friendName}) is missing in the database. Have them sign out and back in with Google.`;
          } else if (meExists === 'false') {
            readable = 'Your profile is missing in the database. Sign out and back in with Google.';
          } else {
            const diag = [
              `code=${errCode || 'none'}`,
              `verified=${verifiedClaim}`,
              `me=${meExists}`,
              `friend=${friendExists}`,
              `freq=${newChannel.frequency}`,
              `custom=${newChannel.customIntervalDays ?? 'none'}`,
              `ex=${exercises[0].exercise}`,
              `start=${exercises[0].startReps}`,
              `inc=${exercises[0].increment}`,
              `tz=${newChannel.timezone}`,
              `nameLen=${newChannel.name.length}`,
              `cNameLen=${newChannel.creatorName.length}`,
              `fNameLen=${newChannel.friendName.length}`,
              `cPhoto=${newChannel.creatorPhoto ? 'url' : 'empty'}`,
              `fPhoto=${newChannel.friendPhoto ? 'url' : 'empty'}`,
            ].join(', ');
            readable = `Permission denied sending challenge (${diag}).`;
          }
        } else if (errCode === 'unavailable' || errMsg.toLowerCase().includes('offline')) {
          readable = 'You appear to be offline. Check your connection and try again.';
        }
        showToast(readable, 'error');
        throw new Error(readable);
      }
    },
    [uid, profile, firebaseUser, showToast],
  );

  const respondToChannel = useCallback(
    async (channel: Channel, accept: boolean) => {
      if (!uid || !profile) return;
      const path = `channels/${channel.id}`;
      try {
        if (accept) {
          const initial = computeInitialPeriod(
            channel.timezone,
            channel.frequency,
            channel.customIntervalDays,
          );
          await updateDoc(doc(db, 'channels', channel.id), {
            status: 'active',
            anchorDate: initial.anchorDate,
            currentPeriodKey: initial.periodKey,
            currentPeriodDueDate: initial.dueDate,
            friendName: sanitizeDisplayName(profile.displayName),
            friendPhoto: sanitizePhotoUrl(profile.photoURL),
            updatedAt: serverTimestamp(),
          });
          showToast(`"${channel.name}" is now live. Check the Streak tab!`, 'success');
        } else {
          await updateDoc(doc(db, 'channels', channel.id), {
            status: 'declined',
            friendName: sanitizeDisplayName(profile.displayName),
            friendPhoto: sanitizePhotoUrl(profile.photoURL),
            updatedAt: serverTimestamp(),
          });
          showToast(`Declined "${channel.name}".`, 'info');
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error('respondToChannel failed:', { path, err });
        showToast(`Could not update challenge: ${errMsg}`, 'error');
      }
    },
    [uid, profile, showToast],
  );

  const togglePauseChannel = useCallback(
    async (channel: Channel) => {
      const nextStatus = channel.status === 'paused' ? 'active' : 'paused';
      try {
        await updateDoc(doc(db, 'channels', channel.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        showToast(nextStatus === 'paused' ? 'Challenge paused.' : 'Challenge resumed.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `channels/${channel.id}`);
      }
    },
    [showToast],
  );

  const archiveChannel = useCallback(
    async (channel: Channel) => {
      try {
        await updateDoc(doc(db, 'channels', channel.id), {
          status: 'archived',
          updatedAt: serverTimestamp(),
        });
        showToast(`Archived "${channel.name}".`, 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `channels/${channel.id}`);
      }
    },
    [showToast],
  );

  const restoreChannel = useCallback(
    async (channel: Channel) => {
      try {
        await updateDoc(doc(db, 'channels', channel.id), {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
        showToast(`Restored "${channel.name}" to Streak!`, 'success');
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error('restoreChannel failed:', { channelId: channel.id, err });
        showToast(`Could not restore challenge: ${errMsg}`, 'error');
      }
    },
    [showToast],
  );

  const deleteChannel = useCallback(
    async (channelId: string) => {
      try {
        await deleteDoc(doc(db, 'channels', channelId));
        showToast('Challenge deleted.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `channels/${channelId}`);
      }
    },
    [showToast],
  );

  const recordSharedWorkoutSet = useCallback(
    async (input: RecordWorkoutInput): Promise<RecordWorkoutOutcome> => {
      if (!uid || !profile) {
        throw new Error('Must be signed in to save a workout.');
      }

      const prevBest = profile.personalBests?.[input.exercise] ?? 0;
      const isPersonalBest = input.totalReps > prevBest;
      const nextPersonalBests = {
        ...(profile.personalBests ?? {}),
        ...(isPersonalBest ? { [input.exercise]: input.totalReps } : {}),
      };

      const streakExtendedChannelIds: string[] = [];
      const channelStreaksAfter: Record<string, { streak: number; bothCompleted: boolean }> = {};
      const completedChannelNames: string[] = [];
      const updatedBestStreakCandidates: number[] = [profile.bestStreak ?? 0];

      const batch = writeBatch(db);
      const actuallyCompletedIds: string[] = [];
      const nowMs = Date.now();
      const addedReps = Math.max(0, Math.round(input.totalReps));

      // Apply these reps to EVERY active, non-expired challenge matching this exercise
      // (both cumulative partial sets like 20/100 and cross-friend shared credit!).
      for (const ch of channels) {
        if (ch.status !== 'active' || !ch.currentPeriodKey || !ch.currentPeriodDueDate) continue;
        // Strict deadline check: reps after midnight in the challenge's timezone cannot count!
        if (isChannelPeriodExpired(ch, nowMs)) continue;

        const exCfg = ch.exercises.find((e) => e.exercise === input.exercise);
        if (!exCfg) continue;

        const isCreator = ch.creatorId === uid;
        const myProgressPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
        const myCompletedList =
          myProgressPeriod === ch.currentPeriodKey
            ? [...(isCreator ? ch.creatorCompletedExercises : ch.friendCompletedExercises)]
            : [];

        // Already finished this exercise for this period — locked until next period
        if (myCompletedList.includes(input.exercise)) continue;

        const prevRepsDone = getStoredRepsForMember(ch, isCreator);
        const nextRepsDone = Math.min(100000, prevRepsDone + addedReps);
        const completedNow = nextRepsDone >= exCfg.currentReps;

        if (completedNow) {
          myCompletedList.push(input.exercise);
        }

        const allDoneForMe = ch.exercises.every((e) => myCompletedList.includes(e.exercise));
        const otherDonePeriod = isCreator ? ch.friendDonePeriod : ch.creatorDonePeriod;
        const bothDoneNow = allDoneForMe && otherDonePeriod === ch.currentPeriodKey;
        const shouldCreditStreak = bothDoneNow && ch.streakCreditedPeriod !== ch.currentPeriodKey;

        const nextStreak = shouldCreditStreak ? ch.streak + 1 : ch.streak;
        const nextBest = Math.max(ch.bestStreak, nextStreak);
        const nextTotalPeriods = shouldCreditStreak ? ch.totalCompletedPeriods + 1 : ch.totalCompletedPeriods;

        if (shouldCreditStreak) {
          streakExtendedChannelIds.push(ch.id);
        }
        updatedBestStreakCandidates.push(nextBest);

        if (completedNow) {
          channelStreaksAfter[ch.id] = { streak: nextStreak, bothCompleted: bothDoneNow };
          actuallyCompletedIds.push(ch.id);
          completedChannelNames.push(ch.name);
        }

        const patch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };

        if (isCreator) {
          patch.creatorProgressPeriod = ch.currentPeriodKey;
          patch.creatorCompletedExercises = myCompletedList.slice(0, 8);
          patch.creatorRepsDone = nextRepsDone;
          patch.creatorDonePeriod = allDoneForMe ? ch.currentPeriodKey : ch.creatorDonePeriod;
        } else {
          patch.friendProgressPeriod = ch.currentPeriodKey;
          patch.friendCompletedExercises = myCompletedList.slice(0, 8);
          patch.friendRepsDone = nextRepsDone;
          patch.friendDonePeriod = allDoneForMe ? ch.currentPeriodKey : ch.friendDonePeriod;
        }

        if (shouldCreditStreak) {
          patch.streak = nextStreak;
          patch.bestStreak = nextBest;
          patch.streakCreditedPeriod = ch.currentPeriodKey;
          patch.totalCompletedPeriods = nextTotalPeriods;
        }

        batch.update(doc(db, 'channels', ch.id), patch);

        const logId = createFirestoreId('log');
        batch.set(doc(db, 'channels', ch.id, 'logs', logId), {
          id: logId,
          channelId: ch.id,
          userId: uid,
          userName: profile.displayName,
          exercise: input.exercise,
          repsCompleted: Math.max(1, addedReps),
          targetReps: exCfg.currentReps,
          periodKey: ch.currentPeriodKey,
          durationSec: Math.max(0, Math.min(7200, Math.round(input.durationSec))),
          recorded: true,
          createdAt: serverTimestamp(),
        });
      }

      const workoutId = createFirestoreId('wk');
      const todayKey = getDateKeyInTz(new Date(), profile.timezone || getBrowserTimezone());
      batch.set(doc(db, 'workouts', workoutId), {
        id: workoutId,
        userId: uid,
        exercise: input.exercise,
        reps: Math.max(1, Math.round(input.totalReps)),
        durationSec: Math.max(0, Math.min(7200, Math.round(input.durationSec))),
        completedChannelIds: actuallyCompletedIds.slice(0, 20),
        isPersonalBest,
        dateKey: todayKey,
        createdAt: serverTimestamp(),
      });

      const nextTotalWorkouts = (profile.totalWorkouts ?? 0) + 1;
      const nextTotalReps = (profile.totalReps ?? 0) + Math.max(1, Math.round(input.totalReps));
      const nextBestStreak = Math.max(...updatedBestStreakCandidates);
      const newBadges = evaluateNewBadges(
        {
          badges: profile.badges ?? [],
          totalWorkouts: nextTotalWorkouts,
          totalReps: nextTotalReps,
          bestStreak: nextBestStreak,
        },
        isPersonalBest,
      );
      const nextBadges = [...(profile.badges ?? []), ...newBadges].slice(0, 24);

      batch.update(doc(db, 'users', uid), {
        personalBests: nextPersonalBests,
        badges: nextBadges,
        totalWorkouts: nextTotalWorkouts,
        totalReps: nextTotalReps,
        bestStreak: nextBestStreak,
        updatedAt: serverTimestamp(),
      });

      const activityId = createFirestoreId('act');
      const visibleSet = new Set<string>([uid]);
      // Share completed workout activity with accepted friends so everyone sees each other's workouts
      for (const f of acceptedFriends.slice(0, 19)) {
        visibleSet.add(f.uid);
      }
      batch.set(doc(db, 'activity', activityId), {
        id: activityId,
        ownerId: uid,
        ownerName: profile.displayName,
        ownerPhoto: profile.photoURL,
        visibleTo: Array.from(visibleSet).slice(0, 20),
        exercise: input.exercise,
        reps: Math.max(1, Math.round(input.totalReps)),
        durationSec: Math.max(0, Math.min(7200, Math.round(input.durationSec))),
        channelNames: completedChannelNames.slice(0, 10),
        isPersonalBest,
        dateKey: todayKey,
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'workout_batch');
      }

      return {
        isPersonalBest,
        previousBest: prevBest,
        newBadges,
        streakExtendedChannelIds,
        channelStreaksAfter,
      };
    },
    [uid, profile, channels, acceptedFriends],
  );

  const deleteActivityItem = useCallback(
    async (itemId: string) => {
      try {
        await deleteDoc(doc(db, 'activity', itemId));
        showToast('Workout removed from Activity.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `activity/${itemId}`);
      }
    },
    [showToast],
  );

  const updateProfileSettings = useCallback(
    async (updates: { displayName: string; timezone: string }) => {
      if (!uid || !profile) return;
      const cleanName = sanitizeDisplayName(updates.displayName);
      const cleanTz = updates.timezone.trim().slice(0, 64) || getBrowserTimezone();
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid), {
          displayName: cleanName,
          timezone: cleanTz,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'friendCodes', profile.friendCode), {
          displayName: cleanName,
          photoURL: profile.photoURL,
        });
        await batch.commit();
        showToast('Profile saved.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, profile, showToast],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      firebaseUser,
      profile,
      profileLoading,
      authError,
      friendships,
      acceptedFriends,
      incomingFriendRequests,
      outgoingFriendRequests,
      channels,
      activeChannels,
      incomingChannels,
      outgoingPendingChannels,
      activityItems,
      workouts,
      signIn,
      signInWithEmail,
      hasPasswordProvider,
      setAccountPassword,
      signOutUser,
      sendFriendRequestByCode,
      respondToFriendship,
      removeFriendship,
      createChannel,
      respondToChannel,
      togglePauseChannel,
      archiveChannel,
      restoreChannel,
      deleteChannel,
      recordSharedWorkoutSet,
      deleteActivityItem,
      updateProfileSettings,
      toast,
      showToast,
      clearToast,
    }),
    [
      authReady,
      firebaseUser,
      profile,
      profileLoading,
      authError,
      friendships,
      acceptedFriends,
      incomingFriendRequests,
      outgoingFriendRequests,
      channels,
      activeChannels,
      incomingChannels,
      outgoingPendingChannels,
      activityItems,
      workouts,
      signIn,
      signInWithEmail,
      hasPasswordProvider,
      setAccountPassword,
      signOutUser,
      sendFriendRequestByCode,
      respondToFriendship,
      removeFriendship,
      createChannel,
      respondToChannel,
      togglePauseChannel,
      archiveChannel,
      restoreChannel,
      deleteChannel,
      recordSharedWorkoutSet,
      deleteActivityItem,
      updateProfileSettings,
      toast,
      showToast,
      clearToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
