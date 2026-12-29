import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Download,
  Flame,
  Loader2,
  MessageSquare,
  Share2,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getExerciseLabel } from '../lib/exercises';
import { getBadgeById } from '../lib/motivation';
import { encodeVideoAtSpeed, normalizeVideoFormat, type VideoSpeed } from '../lib/videoSpeed';
import type { CompletedChannelClip, WorkoutSummaryResult } from '../types';
import { Avatar } from './Avatar';

interface WorkoutSummaryModalProps {
  summary: WorkoutSummaryResult;
  onClose: () => void;
}

interface PreparedVideo {
  blob: Blob;
  file: File;
  fileName: string;
  mimeType: 'video/mp4' | 'video/webm';
  ext: 'mp4' | 'webm';
  objectUrl: string;
}

const SPEED_OPTIONS: Array<{ value: VideoSpeed; label: string }> = [
  { value: 1, label: 'Normal (1x)' },
  { value: 2, label: '2x Speed' },
  { value: 4, label: '4x Speed' },
];

function buildPreparedVideo(
  blob: Blob,
  mimeTypeRaw: string,
  baseName: string,
  speed: VideoSpeed,
): PreparedVideo {
  const { cleanMimeType, ext } = normalizeVideoFormat(blob.type || mimeTypeRaw);
  const typedBlob = blob.type === cleanMimeType ? blob : new Blob([blob], { type: cleanMimeType });
  const speedTag = speed > 1 ? `-${speed}x` : '';
  const fileName = `${baseName}${speedTag}.${ext}`;
  const file = new File([typedBlob], fileName, { type: cleanMimeType });
  const objectUrl = URL.createObjectURL(typedBlob);
  return { blob: typedBlob, file, fileName, mimeType: cleanMimeType, ext, objectUrl };
}

export function WorkoutSummaryModal({ summary, onClose }: WorkoutSummaryModalProps) {
  const { showToast } = useApp();
  const [speed, setSpeed] = useState<VideoSpeed>(1);
  const [sentVideoIds, setSentVideoIds] = useState<string[]>([]);
  const [sentResultsIds, setSentResultsIds] = useState<string[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [encodeProgress, setEncodeProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  const hasFriendVideos = summary.completedClips.some((c) => c.blob && c.blob.size > 0);

  // Keep all created Blob URLs alive for the lifetime of this modal — never revoke early!
  const allocatedUrlsRef = useRef<string[]>([]);
  const preparedClipCacheRef = useRef<Map<string, PreparedVideo>>(new Map());

  useEffect(() => {
    const urls = allocatedUrlsRef.current;
    const clipCache = preparedClipCacheRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.length = 0;
      clipCache.clear();
    };
  }, []);

  // Pre-prepare per-friend clips at the chosen speed so iOS navigator.share runs immediately on click
  useEffect(() => {
    let cancelled = false;
    for (const clip of summary.completedClips) {
      if (!clip.blob || clip.blob.size === 0) continue;
      const cacheKey = `${clip.channelId}__${speed}x`;
      if (preparedClipCacheRef.current.has(cacheKey)) continue;
      const baseName = clip.fileName.replace(/\.(webm|mp4)$/i, '');

      if (speed === 1) {
        const ready = buildPreparedVideo(clip.blob, clip.mimeType, baseName, 1);
        allocatedUrlsRef.current.push(ready.objectUrl);
        preparedClipCacheRef.current.set(cacheKey, ready);
      } else {
        encodeVideoAtSpeed(clip.blob, speed, clip.mimeType)
          .then((encoded) => {
            if (cancelled || !encoded.blob || encoded.blob.size === 0) return;
            const ready = buildPreparedVideo(encoded.blob, encoded.mimeType, baseName, speed);
            allocatedUrlsRef.current.push(ready.objectUrl);
            preparedClipCacheRef.current.set(cacheKey, ready);
          })
          .catch(() => {
            // Handled explicitly when user clicks send on that clip
          });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [speed, summary.completedClips]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  // Strictly only this friend's own exercise, reps done, and streak (never other friends!)
  const buildFriendResultsText = (clip: CompletedChannelClip) => {
    const exerciseName = getExerciseLabel(summary.exercise);
    return `${exerciseName}: ${clip.targetReps} reps done. Streak: ${clip.streakAfter}.`;
  };

  // Attach anchor to DOM, download directly via existing long-lived blob URL, never open a new page,
  // and DO NOT revoke the blob URL right after clicking.
  const downloadPreparedVideo = (prepared: PreparedVideo) => {
    if (!prepared.blob || prepared.blob.size === 0) {
      throw new Error('Video file is not ready or is empty (0 bytes).');
    }
    const a = document.createElement('a');
    a.href = prepared.objectUrl;
    a.download = prepared.fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      if (a.parentNode) {
        a.parentNode.removeChild(a);
      }
    }, 100);
  };

  const handleSendVideo = async (clip: CompletedChannelClip) => {
    if (!clip.blob || clip.blob.size === 0 || busyKey) return;
    setVideoError(null);
    const shareText = buildFriendResultsText(clip);
    const cacheKey = `${clip.channelId}__${speed}x`;
    const baseName = clip.fileName.replace(/\.(webm|mp4)$/i, '');

    let ready = preparedClipCacheRef.current.get(cacheKey);
    if (!ready) {
      setBusyKey(`video_${clip.channelId}`);
      try {
        const encoded = await encodeVideoAtSpeed(clip.blob, speed, clip.mimeType, (p) => {
          setEncodeProgress(Math.round(p * 100));
        });
        ready = buildPreparedVideo(encoded.blob, encoded.mimeType, baseName, speed);
        allocatedUrlsRef.current.push(ready.objectUrl);
        preparedClipCacheRef.current.set(cacheKey, ready);
      } catch (err) {
        const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        setVideoError(`Could not prepare video for ${clip.friendName}: ${msg}`);
        setBusyKey(null);
        setEncodeProgress(0);
        return;
      } finally {
        setBusyKey(null);
        setEncodeProgress(0);
      }
    }

    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [ready.file] })
      ) {
        await navigator.share({
          files: [ready.file],
          title: `${getExerciseLabel(summary.exercise)} — ${clip.targetReps} reps`,
          text: shareText,
        });
        setSentVideoIds((prev) => (prev.includes(clip.channelId) ? prev : [...prev, clip.channelId]));
        showToast(`Sent ${speed > 1 ? `${speed}x ` : ''}video to ${clip.friendName}.`, 'success');
        return;
      }

      downloadPreparedVideo(ready);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText).catch(() => {});
      }
      setSentVideoIds((prev) => (prev.includes(clip.channelId) ? prev : [...prev, clip.channelId]));
      showToast(`Downloaded ${ready.fileName} & copied results for ${clip.friendName}.`, 'success');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      setVideoError(`Could not send video to ${clip.friendName}: ${msg}`);
    }
  };

  const handleSendResultsOnly = async (clip: CompletedChannelClip) => {
    const shareText = buildFriendResultsText(clip);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `${getExerciseLabel(summary.exercise)} Results`,
          text: shareText,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        showToast(`Results copied for ${clip.friendName}.`, 'success');
      }
      setSentResultsIds((prev) => (prev.includes(clip.channelId) ? prev : [...prev, clip.channelId]));
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      setVideoError(`Could not share results: ${msg}`);
    }
  };

  const handleShareFullResults = async () => {
    const text = `${getExerciseLabel(summary.exercise)}: ${summary.totalReps} reps done in ${formatDuration(summary.durationSec)}.`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Workout Results', text });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast('Results copied.', 'success');
      }
    } catch {
      // Cancelled
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#090A0C]/92 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-[#12151A] border border-[#252A33] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 animate-celebrate-pop">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#C8F135] tracking-wide">
              Saved to Activity · Video Not Stored in App
            </p>
            <h2 className="font-display text-4xl font-extrabold tracking-wide leading-none mt-1">
              {summary.totalReps} {getExerciseLabel(summary.exercise)}
            </h2>
            <p className="text-sm text-[#8F98A6] mt-2">{summary.encouragement}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summary"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#191D24] text-[#F4F6F8] flex items-center justify-center cursor-pointer hover:bg-[#252A33]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Key metrics */}
        <div className="flex items-center gap-4 bg-[#191D24] border border-[#252A33] rounded-2xl p-4">
          <div className="w-12 h-12 rounded-xl bg-[#090A0C] border border-[#252A33] flex items-center justify-center shrink-0 text-[#FF5A1F]">
            <Flame className="w-6 h-6" />
          </div>
          <div className="grid grid-cols-2 gap-3 flex-1">
            <div>
              <p className="text-xs text-[#8F98A6]">Duration</p>
              <p className="font-mono text-lg font-bold tabular-nums">{formatDuration(summary.durationSec)}</p>
            </div>
            <div>
              <p className="text-xs text-[#8F98A6]">Challenges Hit</p>
              <p className="font-mono text-lg font-bold tabular-nums text-[#C8F135]">
                {summary.completedClips.length}
              </p>
            </div>
            {summary.isPersonalBest && (
              <div className="col-span-2 flex items-center gap-2 text-xs font-semibold text-[#C8F135]">
                <Trophy className="w-4 h-4 shrink-0" />
                <span>New Personal Best (Previous {summary.previousBest})</span>
              </div>
            )}
          </div>
        </div>

        {/* Exact inline video error banner (never swallowed!) */}
        {videoError && (
          <div
            role="alert"
            className="bg-[#FF3B30]/15 border border-[#FF3B30]/55 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#FF8A80] leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#FF3B30]" />
            <span className="break-words">{videoError}</span>
          </div>
        )}

        {/* Video Speed Selector for sending clips to friends */}
        {hasFriendVideos && (
          <div className="bg-[#191D24] border border-[#252A33] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#F4F6F8]">Send Video Speed</p>
              <span className="text-[11px] font-mono text-[#8F98A6]">
                {speed === 1 ? 'Original pace' : `${speed}x speed`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => setSpeed(opt.value)}
                  className={`min-h-[42px] px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    speed === opt.value
                      ? 'bg-[#C8F135] border-[#C8F135] text-[#090A0C]'
                      : 'bg-[#090A0C] border-[#252A33] text-[#8F98A6] hover:text-[#F4F6F8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {busyKey && speed > 1 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#C8F135] font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Preparing {speed}x video...
                  </span>
                  <span className="font-mono tabular-nums">{encodeProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-[#090A0C] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#C8F135] transition-all duration-150"
                    style={{ width: `${Math.max(4, encodeProgress)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Newly unlocked badges */}
        {summary.newBadges.length > 0 && (
          <div className="bg-[#FF5A1F]/10 border border-[#FF5A1F]/35 rounded-2xl p-4 space-y-2">
            <p className="text-xs font-semibold text-[#FF7A3D] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              Badges Unlocked
            </p>
            <div className="space-y-1">
              {summary.newBadges.map((id) => {
                const badge = getBadgeById(id);
                if (!badge) return null;
                return (
                  <p key={id} className="text-sm font-semibold text-[#F4F6F8]">
                    {badge.label}{' '}
                    <span className="font-normal text-[#8F98A6]">· {badge.description}</span>
                  </p>
                );
              })}
            </div>
          </div>
        )}

        {/* Per-friend send options: each friend only gets their own reps & results */}
        {summary.completedClips.length > 0 ? (
          <div className="space-y-3">
            <h3 className="font-display text-2xl font-bold tracking-wide">
              Send to Friends ({summary.completedClips.length})
            </h3>
            <div className="space-y-2.5">
              {summary.completedClips.map((clip) => {
                const videoSent = sentVideoIds.includes(clip.channelId);
                const resultsSent = sentResultsIds.includes(clip.channelId);
                const isEncodingThis = busyKey === `video_${clip.channelId}`;
                return (
                  <div
                    key={clip.channelId}
                    className="bg-[#191D24] border border-[#252A33] rounded-2xl p-3.5 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar src={clip.friendPhoto} name={clip.friendName} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold truncate">{clip.friendName}</p>
                        <p className="text-xs text-[#8F98A6] truncate">
                          {getExerciseLabel(summary.exercise)} · {clip.targetReps} reps · Streak {clip.streakAfter}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {clip.blob && clip.blob.size > 0 ? (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleSendVideo(clip)}
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                            videoSent
                              ? 'bg-[#C8F135]/20 text-[#C8F135] border border-[#C8F135]/50'
                              : 'bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white'
                          }`}
                        >
                          {isEncodingThis ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : videoSent ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                          {videoSent ? 'Video Sent' : `Send video${speed > 1 ? ` (${speed}x)` : ''}`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] px-3 rounded-xl bg-[#12151A] border border-[#252A33] text-[#8F98A6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 opacity-50"
                        >
                          <Download className="w-4 h-4" />
                          No video
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleSendResultsOnly(clip)}
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                          resultsSent
                            ? 'bg-[#C8F135]/15 border-[#C8F135]/50 text-[#C8F135]'
                            : 'bg-[#090A0C] border-[#252A33] hover:border-[#F4F6F8] text-[#F4F6F8]'
                        }`}
                      >
                        {resultsSent ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <MessageSquare className="w-4 h-4" />
                        )}
                        {resultsSent ? 'Sent' : 'Send results only'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleShareFullResults}
            className="w-full min-h-[46px] rounded-xl bg-[#191D24] border border-[#252A33] hover:bg-[#252A33] text-[#F4F6F8] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            Send results only
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl bg-[#F4F6F8] hover:bg-white text-[#090A0C] font-bold cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
}
