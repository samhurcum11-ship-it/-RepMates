import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Loader2,
  Plus,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EXERCISE_LIST, EXERCISES, getExerciseLabel, slugifyFilename } from '../lib/exercises';
import { getCompletionMessage } from '../lib/motivation';
import {
  checkBodyVisibility,
  createInitialRepState,
  drawPoseSkeleton,
  updateRepTracker,
  type RepTrackerState,
} from '../lib/poseLogic';
import { soundEngine } from '../lib/sound';
import { getStoredRepsForMember, isChannelPeriodExpired } from '../lib/periods';
import { normalizeVideoFormat, pickPreferredVideoFormat } from '../lib/videoSpeed';
import type {
  CompletedChannelClip,
  ExerciseKey,
  SharedSetTarget,
  WorkoutSummaryResult,
} from '../types';
import { CameraBodyOutline, CameraGuideDiagram } from './CameraGuideVisual';

interface WorkoutRecorderModalProps {
  exercise: ExerciseKey;
  targets: SharedSetTarget[];
  showChallengeTargets?: boolean;
  onClose: () => void;
  onComplete: (summary: WorkoutSummaryResult) => void;
}

type Stage = 'setup' | 'loading' | 'positioning' | 'countdown' | 'recording' | 'saving' | 'error';

export function WorkoutRecorderModal({
  exercise: initialExercise,
  targets: initialTargets,
  showChallengeTargets = false,
  onClose,
  onComplete,
}: WorkoutRecorderModalProps) {
  const { recordSharedWorkoutSet, profile, activeChannels, firebaseUser } = useApp();
  const uid = firebaseUser?.uid ?? '';

  // Allow choosing/changing the exercise right before filming so the AI knows what counts as a rep
  const [selectedExercise, setSelectedExercise] = useState<ExerciseKey>(initialExercise);
  const spec = EXERCISES[selectedExercise];

  // Always include EVERY active non-expired due channel for the selected exercise (one workout counts for all of them!)
  const activeTargets = useMemo<SharedSetTarget[]>(() => {
    const matched: SharedSetTarget[] = [];
    const seenIds = new Set<string>();
    const nowMs = Date.now();

    for (const ch of activeChannels) {
      if (!ch.currentPeriodKey || !ch.currentPeriodDueDate) continue;
      if (isChannelPeriodExpired(ch, nowMs)) continue;
      const isCreator = ch.creatorId === uid;
      const myProgPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
      const myDoneList =
        myProgPeriod === ch.currentPeriodKey
          ? isCreator
            ? ch.creatorCompletedExercises
            : ch.friendCompletedExercises
          : [];
      const alreadyDone = getStoredRepsForMember(ch, isCreator);
      for (const ex of ch.exercises) {
        if (ex.exercise !== selectedExercise) continue;
        if (myDoneList.includes(ex.exercise)) continue;
        const remaining = Math.max(0, ex.currentReps - alreadyDone);
        if (remaining === 0) continue;
        seenIds.add(ch.id);
        matched.push({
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
        });
      }
    }

    // Fallback only if caller supplied extra targets not yet reflected in activeChannels
    if (selectedExercise === initialExercise) {
      for (const t of initialTargets) {
        if (!seenIds.has(t.channelId)) matched.push(t);
      }
    }

    return matched.sort((a, b) => a.targetReps - b.targetReps);
  }, [selectedExercise, initialExercise, initialTargets, activeChannels, uid]);

  const highestTarget = activeTargets.length > 0 ? activeTargets[activeTargets.length - 1].targetReps : 0;
  const showTargets = showChallengeTargets && activeTargets.length > 0;

  // When launched from Streak, only show exercise types that actually have due challenges
  const setupExerciseOptions = useMemo(() => {
    if (!showChallengeTargets) return EXERCISE_LIST;
    const dueKeys = new Set<ExerciseKey>([initialExercise]);
    const nowMs = Date.now();
    for (const ch of activeChannels) {
      if (!ch.currentPeriodKey || !ch.currentPeriodDueDate) continue;
      if (isChannelPeriodExpired(ch, nowMs)) continue;
      const isCreator = ch.creatorId === uid;
      const myProgPeriod = isCreator ? ch.creatorProgressPeriod : ch.friendProgressPeriod;
      const myDoneList =
        myProgPeriod === ch.currentPeriodKey
          ? isCreator
            ? ch.creatorCompletedExercises
            : ch.friendCompletedExercises
          : [];
      for (const ex of ch.exercises) {
        if (!myDoneList.includes(ex.exercise)) {
          dueKeys.add(ex.exercise);
        }
      }
    }
    return EXERCISE_LIST.filter((ex) => dueKeys.has(ex.key));
  }, [showChallengeTargets, initialExercise, activeChannels, uid]);

  const [stage, setStage] = useState<Stage>('setup');
  const [cameraBooted, setCameraBooted] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [muted, setMuted] = useState(soundEngine.isMuted());
  const [errorMsg, setErrorMsg] = useState('');
  const [poseStatusText, setPoseStatusText] = useState('Loading AI Pose Landmarker...');
  const [visibilityRatio, setVisibilityRatio] = useState(0);
  const [isBodyReady, setIsBodyReady] = useState(false);
  const [countdownNum, setCountdownNum] = useState(3);
  const [repCount, setRepCount] = useState(0);
  const [repFlash, setRepFlash] = useState(false);
  const [badRepMessage, setBadRepMessage] = useState<string | null>(null);
  const [badFlashActive, setBadFlashActive] = useState(false);
  const [formCue, setFormCue] = useState(spec.formCue);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hitChannelIds, setHitChannelIds] = useState<string[]>([]);
  const [milestoneBanner, setMilestoneBanner] = useState<string | null>(null);
  const [switchingCamera, setSwitchingCamera] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef<string>('');
  const recorderErrorRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const stageRef = useRef<Stage>('setup');
  const facingModeRef = useRef<'user' | 'environment'>('user');
  const repStateRef = useRef<RepTrackerState>(createInitialRepState());
  const bodyReadySinceRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const hitChannelsRef = useRef<Map<string, { chunkCount: number; reachedAtSec: number }>>(new Map());
  const finishingRef = useRef<boolean>(false);
  const repFlashUntilRef = useRef<number>(0);
  const badFlashUntilRef = useRef<number>(0);
  const badBannerTimerRef = useRef<number | null>(null);

  stageRef.current = stage;
  facingModeRef.current = facingMode;

  useEffect(() => {
    setFormCue(EXERCISES[selectedExercise].formCue);
  }, [selectedExercise]);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  // Strictly VIDEO ONLY — never request microphone/audio access!
  // Request natural wide resolution (no forced portrait lock) so mobile cameras don't digitally zoom/crop.
  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopCameraTracks();
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      // Force widest available lens zoom if the mobile browser supports zoom constraints
      try {
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min: number; max: number };
          };
          if (caps.zoom && typeof caps.zoom.min === 'number' && caps.zoom.min < caps.zoom.max) {
            await videoTrack.applyConstraints({
              advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet],
            });
          }
        }
      } catch {
        // Zoom constraint not supported on this device/browser — continue with default FOV
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      return stream;
    },
    [stopCameraTracks],
  );

  // Trigger distinct warning feedback on bad/incomplete rep
  const triggerBadRepFeedback = useCallback((reason: string) => {
    soundEngine.beepBadRep();
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([140, 60, 140]);
      }
    } catch {
      // Vibration unsupported on some devices — sound and red flash still run
    }
    badFlashUntilRef.current = performance.now() + 480;
    setBadFlashActive(true);
    setBadRepMessage(reason);
    window.setTimeout(() => setBadFlashActive(false), 480);

    if (badBannerTimerRef.current) window.clearTimeout(badBannerTimerRef.current);
    badBannerTimerRef.current = window.setTimeout(() => {
      setBadRepMessage(null);
    }, 2100);
  }, []);

  const checkMilestones = useCallback(
    (newCount: number) => {
      const nowElapsed = startTimeRef.current > 0 ? (Date.now() - startTimeRef.current) / 1000 : 0;
      const newlyHit: SharedSetTarget[] = [];
      for (const t of activeTargets) {
        if (newCount >= t.targetReps && !hitChannelsRef.current.has(t.channelId)) {
          const targetChunkCount = Math.max(1, chunksRef.current.length + 1);
          hitChannelsRef.current.set(t.channelId, {
            chunkCount: targetChunkCount,
            reachedAtSec: nowElapsed,
          });
          newlyHit.push(t);
        }
      }

      if (newlyHit.length > 0) {
        soundEngine.beepChannelComplete();
        setHitChannelIds(Array.from(hitChannelsRef.current.keys()));
        if (showChallengeTargets) {
          const names = newlyHit.map((n) => n.friendName).join(', ');
          const remaining = activeTargets.filter((t) => !hitChannelsRef.current.has(t.channelId));
          if (remaining.length > 0) {
            setMilestoneBanner(
              `${names}'s set complete! Keep going for ${remaining[0].friendName} (${remaining[0].targetReps}).`,
            );
          } else {
            setMilestoneBanner('All targets hit! Keep going for a PB or tap Finish.');
          }
        }
      }
    },
    [activeTargets, showChallengeTargets],
  );

  const registerRep = useCallback(() => {
    repStateRef.current = {
      ...repStateRef.current,
      count: repStateRef.current.count + 1,
      lastRepTimeMs: performance.now(),
      cue: 'Full rep counted!',
    };
    const next = repStateRef.current.count;
    setRepCount(next);
    setFormCue('Full rep counted!');
    setRepFlash(true);
    repFlashUntilRef.current = performance.now() + 260;
    window.setTimeout(() => setRepFlash(false), 260);
    soundEngine.beepRep();
    checkMilestones(next);
  }, [checkMilestones]);

  const startRecordingSession = useCallback(() => {
    chunksRef.current = [];
    recorderErrorRef.current = null;
    hitChannelsRef.current.clear();
    setHitChannelIds([]);
    repStateRef.current = createInitialRepState();
    setRepCount(0);
    setMilestoneBanner(null);
    setBadRepMessage(null);
    setElapsedSec(0);
    startTimeRef.current = Date.now();
    setStage('recording');

    const canvas = recordCanvasRef.current;
    if (canvas && typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function') {
      try {
        const preferred = pickPreferredVideoFormat();
        mimeTypeRef.current = preferred.recorderMimeType;
        // Canvas video stream has NO audio track (silent video only)
        const outStream = canvas.captureStream(24);
        const options: MediaRecorderOptions = MediaRecorder.isTypeSupported(preferred.recorderMimeType)
          ? { mimeType: preferred.recorderMimeType, videoBitsPerSecond: 1_200_000 }
          : { videoBitsPerSecond: 1_200_000 };
        const mr = new MediaRecorder(outStream, options);
        if (mr.mimeType) {
          mimeTypeRef.current = mr.mimeType;
        }
        mr.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunksRef.current.push(ev.data);
          }
        };
        mr.onerror = (ev) => {
          const e = (ev as unknown as { error?: Error }).error;
          recorderErrorRef.current = e?.message || 'Video recorder error.';
          console.error('MediaRecorder error:', recorderErrorRef.current);
        };
        mr.start(250);
        recorderRef.current = mr;
      } catch (err) {
        recorderErrorRef.current =
          err instanceof Error ? err.message : 'MediaRecorder unavailable on this browser.';
        console.warn('MediaRecorder unavailable, continuing rep count without video:', err);
        recorderRef.current = null;
      }
    }
  }, []);

  const beginCountdown = useCallback(() => {
    if (stageRef.current !== 'positioning') return;
    soundEngine.unlock();
    setStage('countdown');
    setCountdownNum(3);
    soundEngine.beepCountdown(false);

    let step = 3;
    const interval = window.setInterval(() => {
      step -= 1;
      if (step > 0) {
        setCountdownNum(step);
        soundEngine.beepCountdown(false);
      } else {
        window.clearInterval(interval);
        soundEngine.beepCountdown(true);
        startRecordingSession();
      }
    }, 900);
  }, [startRecordingSession]);

  // Elapsed timer during recording
  useEffect(() => {
    if (stage !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [stage]);

  // Boot camera & MediaPipe only AFTER user finishes Pre-Workout Setup
  useEffect(() => {
    if (!cameraBooted) return;
    let cancelled = false;

    async function init() {
      try {
        setStage('loading');
        setPoseStatusText('Requesting camera access (no mic)...');
        await startCamera(facingModeRef.current);
        if (cancelled) return;

        setPoseStatusText('Loading AI Pose Landmarker...');
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
        );
        if (cancelled) return;

        let landmarker: PoseLandmarker;
        try {
          landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.4,
            minPosePresenceConfidence: 0.4,
            minTrackingConfidence: 0.4,
          });
        } catch {
          landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.4,
            minPosePresenceConfidence: 0.4,
            minTrackingConfidence: 0.4,
          });
        }

        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        bodyReadySinceRef.current = null;
        setStage('positioning');
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Enable camera access in your browser settings and try again.'
            : err instanceof Error
              ? err.message
              : 'Could not start camera or pose tracker.';
        setErrorMsg(msg);
        setStage('error');
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (badBannerTimerRef.current) window.clearTimeout(badBannerTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore teardown errors
        }
      }
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
      stopCameraTracks();
    };
  }, [cameraBooted, startCamera, stopCameraTracks]);

  // Continuous MediaPipe pose + compositing loop
  useEffect(() => {
    if (!cameraBooted) return;

    const loop = () => {
      const video = videoRef.current;
      const overlay = overlayCanvasRef.current;
      const recCanvas = recordCanvasRef.current;
      const landmarker = landmarkerRef.current;

      if (video && video.readyState >= 2 && overlay && recCanvas) {
        const vw = video.videoWidth || 1280;
        const vh = video.videoHeight || 720;
        if (overlay.width !== vw || overlay.height !== vh) {
          overlay.width = vw;
          overlay.height = vh;
        }
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(vw, vh));
        const rw = Math.round(vw * scale);
        const rh = Math.round(vh * scale);
        if (recCanvas.width !== rw || recCanvas.height !== rh) {
          recCanvas.width = rw;
          recCanvas.height = rh;
        }

        const mirrored = facingModeRef.current === 'user';
        const rCtx = recCanvas.getContext('2d');
        if (rCtx) {
          rCtx.save();
          if (mirrored) {
            rCtx.translate(rw, 0);
            rCtx.scale(-1, 1);
          }
          rCtx.drawImage(video, 0, 0, rw, rh);
          rCtx.restore();

          if (stageRef.current === 'recording') {
            rCtx.save();
            const grad = rCtx.createLinearGradient(0, rh - 108, 0, rh);
            grad.addColorStop(0, 'rgba(9, 10, 12, 0)');
            grad.addColorStop(1, 'rgba(9, 10, 12, 0.88)');
            rCtx.fillStyle = grad;
            rCtx.fillRect(0, rh - 108, rw, 108);

            rCtx.fillStyle = '#FF5A1F';
            rCtx.font = 'bold 18px "Barlow Condensed", sans-serif';
            rCtx.fillText('REPMATES', 20, rh - 54);

            rCtx.fillStyle = '#F4F6F8';
            rCtx.font = 'bold 24px "Barlow Condensed", sans-serif';
            rCtx.fillText(spec.label.toUpperCase(), 20, rh - 24);

            rCtx.textAlign = 'right';
            rCtx.fillStyle = '#C8F135';
            rCtx.font = 'bold 46px "Barlow Condensed", sans-serif';
            rCtx.fillText(`${repStateRef.current.count} REPS`, rw - 20, rh - 22);
            rCtx.restore();
          }
        }

        const oCtx = overlay.getContext('2d');
        if (landmarker && video.currentTime !== lastVideoTimeRef.current && oCtx) {
          lastVideoTimeRef.current = video.currentTime;
          const nowMs = performance.now();
          try {
            const res = landmarker.detectForVideo(video, nowMs);
            oCtx.clearRect(0, 0, vw, vh);
            const landmarks = res.landmarks?.[0];
            if (landmarks) {
              const vis = checkBodyVisibility(landmarks, selectedExercise);
              setVisibilityRatio(vis.ratio);
              setIsBodyReady(vis.ready);

              drawPoseSkeleton(
                oCtx,
                landmarks,
                vw,
                vh,
                mirrored,
                vis.ready,
                nowMs < repFlashUntilRef.current,
                nowMs < badFlashUntilRef.current,
              );

              if (stageRef.current === 'positioning') {
                setPoseStatusText(vis.message);
                // Strictly ONLY start countdown when the AI sees the required body parts properly!
                if (vis.ready) {
                  if (bodyReadySinceRef.current === null) {
                    bodyReadySinceRef.current = nowMs;
                  } else if (nowMs - bodyReadySinceRef.current > 850) {
                    beginCountdown();
                  }
                } else {
                  bodyReadySinceRef.current = null;
                }
              } else if (stageRef.current === 'recording') {
                const { state: nextState, repCounted, badRepReason } = updateRepTracker(
                  repStateRef.current,
                  landmarks,
                  selectedExercise,
                  nowMs,
                );
                repStateRef.current = nextState;
                setFormCue(nextState.cue);
                if (badRepReason) {
                  triggerBadRepFeedback(badRepReason);
                } else if (repCounted) {
                  setRepCount(nextState.count);
                  setRepFlash(true);
                  repFlashUntilRef.current = nowMs + 260;
                  window.setTimeout(() => setRepFlash(false), 260);
                  soundEngine.beepRep();
                  checkMilestones(nextState.count);
                }
              }
            } else {
              setVisibilityRatio(0);
              setIsBodyReady(false);
              bodyReadySinceRef.current = null;
              if (stageRef.current === 'positioning') {
                setPoseStatusText('Step into the outline so the AI can see you.');
              }
            }
          } catch {
            // Skip occasional transient decode frames
          }
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [cameraBooted, selectedExercise, spec.label, beginCountdown, checkMilestones, triggerBadRepFeedback]);

  const handleOpenCamera = () => {
    soundEngine.unlock();
    setCameraBooted(true);
  };

  const handleSwitchCamera = async () => {
    if (switchingCamera) return;
    setSwitchingCamera(true);
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    try {
      await startCamera(nextMode);
      setFacingMode(nextMode);
      bodyReadySinceRef.current = null;
    } catch {
      // Single camera device
    } finally {
      setSwitchingCamera(false);
    }
  };

  const handleFinishSet = async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setStage('saving');

    const finalReps = repStateRef.current.count;
    const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));

    const mr = recorderRef.current;
    recorderRef.current = null;
    let negotiatedMime = mimeTypeRef.current;

    if (mr && mr.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeout);
          resolve();
        };
        const timeout = window.setTimeout(finish, 6000);
        mr.addEventListener('stop', finish, { once: true });
        try {
          if (mr.mimeType) negotiatedMime = mr.mimeType;
          // Calling stop() automatically flushes the final dataavailable chunk to mr.ondataavailable before firing 'stop'
          mr.stop();
        } catch (err) {
          recorderErrorRef.current =
            err instanceof Error ? err.message : 'Failed to stop video recorder.';
          finish();
        }
      });
      if (mr.mimeType) negotiatedMime = mr.mimeType;
    }

    const allChunks = chunksRef.current;
    const detectedMime = negotiatedMime || allChunks[0]?.type || mimeTypeRef.current;
    const { cleanMimeType, ext } = normalizeVideoFormat(detectedMime);
    const builtBlob = allChunks.length > 0 ? new Blob(allChunks, { type: cleanMimeType }) : null;
    const fullVideoBlob = builtBlob && builtBlob.size > 0 ? builtBlob : null;

    const completedIds = activeTargets
      .filter((t) => finalReps >= t.targetReps)
      .map((t) => t.channelId);

    let outcome = {
      isPersonalBest: finalReps > (profile?.personalBests?.[selectedExercise] ?? 0),
      previousBest: profile?.personalBests?.[selectedExercise] ?? 0,
      newBadges: [] as string[],
      streakExtendedChannelIds: [] as string[],
      channelStreaksAfter: {} as Record<string, { streak: number; bothCompleted: boolean }>,
    };

    if (finalReps > 0) {
      outcome = await recordSharedWorkoutSet({
        exercise: selectedExercise,
        totalReps: finalReps,
        durationSec,
        completedChannelIds: completedIds,
      });
    }

    const completedClips: CompletedChannelClip[] = activeTargets
      .filter((t) => finalReps >= t.targetReps)
      .map((t) => {
        const hitInfo = hitChannelsRef.current.get(t.channelId);
        const isHighest = t.targetReps === highestTarget;
        let clipBlob: Blob | null = null;
        if (allChunks.length > 0 && fullVideoBlob) {
          if (isHighest || !hitInfo || hitInfo.chunkCount >= allChunks.length) {
            clipBlob = fullVideoBlob;
          } else {
            const sliceEnd = Math.max(1, Math.min(allChunks.length, hitInfo.chunkCount));
            const candidate = new Blob(allChunks.slice(0, sliceEnd), { type: cleanMimeType });
            clipBlob = candidate.size > 0 ? candidate : fullVideoBlob;
          }
        }
        const after = outcome.channelStreaksAfter[t.channelId];
        return {
          channelId: t.channelId,
          channelName: t.channelName,
          friendId: t.friendId,
          friendName: t.friendName,
          friendPhoto: t.friendPhoto,
          targetReps: t.targetReps,
          reachedAtSec: hitInfo?.reachedAtSec ?? durationSec,
          blob: clipBlob,
          mimeType: cleanMimeType,
          fileName: `repmates-${slugifyFilename(t.friendName)}-${slugifyFilename(selectedExercise)}-${t.targetReps}reps.${ext}`,
          streakAfter: after?.streak ?? t.currentStreak,
          bothCompleted: after?.bothCompleted ?? false,
        };
      });

    if (outcome.streakExtendedChannelIds.length > 0 || outcome.isPersonalBest) {
      soundEngine.beepCelebration();
    }

    stopCameraTracks();

    onComplete({
      exercise: selectedExercise,
      totalReps: finalReps,
      durationSec,
      isPersonalBest: outcome.isPersonalBest,
      previousBest: outcome.previousBest,
      newBadges: outcome.newBadges,
      completedClips,
      fullVideoBlob,
      fullVideoMimeType: cleanMimeType,
      encouragement: getCompletionMessage(
        outcome.isPersonalBest,
        outcome.streakExtendedChannelIds.length,
      ),
    });
  };

  const toggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const nextTarget = activeTargets.find((t) => repCount < t.targetReps);
  const visibleNextTarget = showTargets ? nextTarget : undefined;

  // ---------- Stage 0: Pre-filming Exercise Picker + Camera Setup Guide ----------
  if (stage === 'setup') {
    return (
      <div className="fixed inset-0 z-50 bg-[#090A0C] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 bg-[#090A0C]/95 border-b border-[#252A33] pt-safe">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close setup"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33]"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-wide leading-none">
                Camera Setup Guide
              </h2>
              <p className="text-xs text-[#8F98A6] mt-0.5">Video only · No microphone access used</p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33]"
          >
            {muted ? <VolumeX className="w-5 h-5 text-[#8F98A6]" /> : <Volume2 className="w-5 h-5 text-[#C8F135]" />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="max-w-xl mx-auto space-y-5 pb-6">
            {/* Exercise picker so the AI always knows what counts as a rep */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#8F98A6]">
                1. Confirm Exercise for AI Tracking
              </p>
              <div
                className={`grid gap-2 ${
                  setupExerciseOptions.length === 1
                    ? 'grid-cols-1'
                    : setupExerciseOptions.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {setupExerciseOptions.map((ex) => {
                  const selected = selectedExercise === ex.key;
                  return (
                    <button
                      key={ex.key}
                      type="button"
                      onClick={() => setSelectedExercise(ex.key)}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'bg-[#C8F135] border-[#C8F135] text-[#090A0C]'
                          : 'bg-[#12151A] border-[#252A33] text-[#F4F6F8] hover:border-[#FF5A1F]'
                      }`}
                    >
                      {ex.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Camera placement diagram + distance / height / angle */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#8F98A6]">
                2. Best Place to Put Your Phone
              </p>
              <CameraGuideDiagram exercise={selectedExercise} />
            </div>

            {/* Form requirement & active targets preview */}
            <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4 space-y-2">
              <p className="text-xs font-semibold text-[#FF7A3D]">Full-Rep Standard</p>
              <p className="text-sm text-[#F4F6F8]">{spec.formCue}</p>
              <p className="text-xs text-[#8F98A6]">
                Bad reps won&apos;t count — you&apos;ll hear a warning sound, feel a vibration (if supported), see a red flash, and get the reason on screen.
              </p>
            </div>

            {/* All due streak friends for this exercise & workout target (Streak-only) */}
            {showTargets && (
              <div className="bg-[#12151A] border border-[#C8F135]/40 rounded-2xl p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-[#C8F135]">
                    Due Streak Friends ({activeTargets.length})
                  </p>
                  <p className="font-mono text-sm font-bold text-[#F4F6F8] tabular-nums">
                    {highestTarget} reps left
                  </p>
                </div>
                <div className="divide-y divide-[#252A33] border-t border-[#252A33]">
                  {activeTargets.map((t) => {
                    const already = t.alreadyDoneReps ?? 0;
                    const total = t.totalTargetReps ?? t.targetReps;
                    return (
                      <div key={t.channelId} className="py-2 flex items-center justify-between gap-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F4F6F8] truncate">{t.friendName}</p>
                          <p className="text-xs text-[#8F98A6] truncate">{t.channelName}</p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#C8F135] tabular-nums shrink-0">
                          {already > 0 ? `${t.targetReps} left (${already}/${total})` : `${t.targetReps} reps`}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#8F98A6]">
                  You can stop anytime — every rep saves and counts toward all matching challenges until 12:00 AM midnight in each challenge&apos;s time zone. Videos are never saved in the app.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleOpenCamera}
              className="w-full min-h-[54px] rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Camera className="w-5 h-5" />
              Open Camera for {spec.label}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#090A0C] flex flex-col">
      {/* Top minimal control bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-[#090A0C]/85 backdrop-blur-md border-b border-[#252A33]/70 z-20 pt-safe">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopCameraTracks();
              onClose();
            }}
            aria-label="Close workout camera"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold tracking-wide leading-none truncate">
              {getExerciseLabel(selectedExercise)}
            </h2>
            <p className="text-xs text-[#8F98A6] truncate mt-0.5">
              {showTargets
                ? `${activeTargets.length} challenge ${activeTargets.length === 1 ? 'target' : 'targets'} · Top ${highestTarget}`
                : 'Solo tracked set'} · Video only
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33] transition-colors"
          >
            {muted ? <VolumeX className="w-5 h-5 text-[#8F98A6]" /> : <Volume2 className="w-5 h-5 text-[#C8F135]" />}
          </button>
          <button
            type="button"
            onClick={handleSwitchCamera}
            disabled={switchingCamera}
            aria-label="Switch camera"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33] transition-colors disabled:opacity-50"
          >
            <SwitchCamera className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Camera viewport */}
      <div className="relative flex-1 bg-black overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-contain ${facingMode === 'user' ? '-scale-x-100' : ''}`}
        />
        <canvas
          ref={overlayCanvasRef}
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
        />
        <canvas ref={recordCanvasRef} className="hidden" />

        {/* Full-screen RED warning flash overlay on bad rep */}
        {badFlashActive && (
          <div
            className="absolute inset-0 bg-[#FF3B30]/45 pointer-events-none z-30 transition-opacity duration-150"
            aria-hidden="true"
          />
        )}

        {/* Body outline alignment guide during positioning */}
        {stage === 'positioning' && (
          <CameraBodyOutline exercise={selectedExercise} isReady={isBodyReady} />
        )}

        {/* Subtle dark gradient scrims for guaranteed contrast */}
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#090A0C]/80 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#090A0C]/95 via-[#090A0C]/65 to-transparent pointer-events-none" />

        {/* Shared set target strip (top) — shown only when started from Streak */}
        {showTargets && stage !== 'error' && (
          <div className="absolute top-3 left-3 right-3 flex items-center gap-2 overflow-x-auto pb-1 z-10">
            {activeTargets.map((t) => {
              const already = t.alreadyDoneReps ?? 0;
              const total = t.totalTargetReps ?? t.targetReps;
              const doneNow = already + repCount;
              const done = hitChannelIds.includes(t.channelId) || repCount >= t.targetReps;
              const left = Math.max(0, total - doneNow);
              return (
                <div
                  key={t.channelId}
                  className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md transition-colors ${
                    done
                      ? 'bg-[#C8F135]/20 border-[#C8F135] text-[#C8F135]'
                      : 'bg-[#090A0C]/75 border-[#252A33] text-[#F4F6F8]'
                  }`}
                >
                  {done && <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{t.friendName}</span>
                  <span className="text-[#8F98A6]">·</span>
                  <span className="font-mono tabular-nums">
                    {done ? `${total} done` : `${doneNow}/${total} (${left} left)`}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Loading overlay */}
        {stage === 'loading' && (
          <div className="absolute inset-0 bg-[#090A0C]/85 flex flex-col items-center justify-center p-6 text-center z-20">
            <Loader2 className="w-10 h-10 text-[#FF5A1F] animate-spin mb-4" />
            <p className="font-display text-2xl font-bold tracking-wide">{poseStatusText}</p>
            <p className="text-sm text-[#8F98A6] mt-2 max-w-xs">{spec.cameraPlacement}</p>
          </div>
        )}

        {/* Error overlay */}
        {stage === 'error' && (
          <div className="absolute inset-0 bg-[#090A0C]/95 flex flex-col items-center justify-center p-6 text-center z-20">
            <div className="w-14 h-14 rounded-2xl bg-[#FF5A1F]/15 text-[#FF5A1F] flex items-center justify-center mb-4">
              <Camera className="w-7 h-7" />
            </div>
            <h3 className="font-display text-3xl font-bold tracking-wide">Camera Unavailable</h3>
            <p className="text-sm text-[#8F98A6] mt-2 max-w-xs">{errorMsg}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 min-h-[48px] px-6 bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-semibold rounded-xl cursor-pointer transition-colors"
            >
              Back
            </button>
          </div>
        )}

        {/* Countdown overlay */}
        {stage === 'countdown' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#090A0C]/45 z-20 pointer-events-none">
            <span className="font-display text-[140px] leading-none font-extrabold text-[#C8F135] tabular-nums animate-rep-flash">
              {countdownNum}
            </span>
            <p className="font-display text-2xl font-bold tracking-wide text-white mt-2 px-6 text-center">
              {spec.formCue}
            </p>
          </div>
        )}

        {/* Saving overlay */}
        {stage === 'saving' && (
          <div className="absolute inset-0 bg-[#090A0C]/90 flex flex-col items-center justify-center p-6 text-center z-30">
            <Loader2 className="w-10 h-10 text-[#C8F135] animate-spin mb-4" />
            <p className="font-display text-3xl font-bold tracking-wide">Saving Set & Video Clips</p>
            <p className="text-sm text-[#8F98A6] mt-1">Updating streaks and logging your workout to Activity...</p>
          </div>
        )}

        {/* Positioning bottom panel — strictly waits for AI visibility lock! */}
        {stage === 'positioning' && (
          <div className="absolute bottom-0 inset-x-0 p-4 pb-safe z-10">
            <div className="bg-[#12151A]/92 backdrop-blur-md border border-[#252A33] rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className={isBodyReady ? 'text-[#C8F135]' : 'text-[#FF7A3D]'}>
                  {poseStatusText}
                </span>
                <span className="font-mono tabular-nums text-[#8F98A6]">
                  {Math.round(visibilityRatio * 100)}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#252A33] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${isBodyReady ? 'bg-[#C8F135]' : 'bg-[#FF5A1F]'}`}
                  style={{ width: `${Math.max(4, Math.round(visibilityRatio * 100))}%` }}
                />
              </div>
              <p className="text-xs text-[#8F98A6]">
                Stand inside the outline · {spec.cameraViewLabel} · {spec.cameraDistance} · Countdown starts automatically when locked.
              </p>
            </div>
          </div>
        )}

        {/* Live recording HUD */}
        {stage === 'recording' && (
          <div className="absolute bottom-0 inset-x-0 p-4 pb-safe z-10 space-y-3">
            {/* Bad rep warning banner */}
            {badRepMessage && (
              <div className="bg-[#FF3B30] text-white font-bold text-sm px-4 py-3 rounded-xl flex items-center justify-center gap-2 shadow-lg animate-rep-flash">
                <AlertOctagon className="w-5 h-5 shrink-0" />
                <span>Not counted — {badRepMessage}</span>
              </div>
            )}

            {showTargets && milestoneBanner && !badRepMessage && (
              <div className="bg-[#C8F135] text-[#090A0C] font-bold text-sm px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 animate-celebrate-pop">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{milestoneBanner}</span>
              </div>
            )}

            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="flex items-baseline gap-2.5">
                  <span
                    className={`font-display text-7xl sm:text-8xl leading-none font-extrabold tabular-nums transition-transform ${
                      badFlashActive
                        ? 'text-[#FF3B30]'
                        : repFlash
                          ? 'text-[#C8F135] scale-110'
                          : 'text-[#F4F6F8]'
                    }`}
                  >
                    {repCount}
                  </span>
                  <span className="font-display text-2xl font-bold text-[#8F98A6]">
                    {visibleNextTarget ? `/ ${visibleNextTarget.targetReps}` : 'REPS'}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#F4F6F8] mt-1">{formCue}</p>
                <p className="text-xs text-[#8F98A6] font-mono tabular-nums mt-0.5">
                  Recording {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
                  {visibleNextTarget
                    ? ` · ${visibleNextTarget.targetReps - repCount} left for ${visibleNextTarget.friendName}`
                    : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={registerRep}
                aria-label="Log one full rep manually"
                className="min-h-[48px] px-3.5 rounded-xl bg-[#191D24]/90 border border-[#252A33] text-[#F4F6F8] text-xs font-semibold flex items-center gap-1 cursor-pointer hover:bg-[#252A33] shrink-0"
              >
                <Plus className="w-4 h-4" />
                Log +1
              </button>
            </div>

            <button
              type="button"
              onClick={handleFinishSet}
              className="w-full min-h-[52px] rounded-xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white font-bold text-base tracking-wide transition-colors cursor-pointer"
            >
              Finish Set ({repCount} Reps)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
