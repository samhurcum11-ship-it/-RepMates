export type VideoSpeed = 1 | 2 | 4;

export interface VideoFormatInfo {
  recorderMimeType: string;
  cleanMimeType: 'video/mp4' | 'video/webm';
  ext: 'mp4' | 'webm';
}

const MP4_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4;codecs=avc1',
  'video/mp4;codecs=h264',
  'video/mp4',
];

const WEBM_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

/**
 * Prefers MP4 whenever MediaRecorder supports it, otherwise falls back to WebM.
 * Returns the full candidate mimeType for MediaRecorder plus the clean base
 * MIME type and matching file extension for Blob/File creation.
 */
export function pickPreferredVideoFormat(preferredMime?: string): VideoFormatInfo {
  const candidates = [
    ...(preferredMime && preferredMime.includes('mp4') ? [preferredMime] : []),
    ...MP4_CANDIDATES,
    ...(preferredMime && preferredMime.includes('webm') ? [preferredMime] : []),
    ...WEBM_CANDIDATES,
  ];

  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c)) {
        const isMp4 = c.toLowerCase().includes('mp4');
        return {
          recorderMimeType: c,
          cleanMimeType: isMp4 ? 'video/mp4' : 'video/webm',
          ext: isMp4 ? 'mp4' : 'webm',
        };
      }
    }
  }

  const fallbackIsMp4 = (preferredMime || '').toLowerCase().includes('mp4');
  return {
    recorderMimeType: fallbackIsMp4 ? 'video/mp4' : 'video/webm',
    cleanMimeType: fallbackIsMp4 ? 'video/mp4' : 'video/webm',
    ext: fallbackIsMp4 ? 'mp4' : 'webm',
  };
}

/**
 * Normalizes any recorded MIME string (e.g. "video/mp4;codecs=avc1.42E01E")
 * into its clean base MIME type and matching file extension.
 */
export function normalizeVideoFormat(rawMime?: string | null): {
  cleanMimeType: 'video/mp4' | 'video/webm';
  ext: 'mp4' | 'webm';
} {
  const lower = (rawMime || '').toLowerCase();
  const isMp4 = lower.includes('mp4');
  return {
    cleanMimeType: isMp4 ? 'video/mp4' : 'video/webm',
    ext: isMp4 ? 'mp4' : 'webm',
  };
}

/**
 * Transcodes a recorded video Blob so it genuinely plays back at 2x or 4x speed
 * in any video player or messaging app. For 1x, returns a Blob normalized to the
 * real container format directly.
 */
export async function encodeVideoAtSpeed(
  sourceBlob: Blob,
  speed: VideoSpeed,
  preferredMimeType?: string,
  onProgress?: (fraction: number) => void,
): Promise<{ blob: Blob; mimeType: 'video/mp4' | 'video/webm'; ext: 'mp4' | 'webm' }> {
  if (!sourceBlob || sourceBlob.size === 0) {
    throw new Error('Recorded video file is empty (0 bytes).');
  }

  if (speed === 1) {
    const normalized = normalizeVideoFormat(sourceBlob.type || preferredMimeType);
    const readyBlob =
      sourceBlob.type === normalized.cleanMimeType
        ? sourceBlob
        : new Blob([sourceBlob], { type: normalized.cleanMimeType });
    onProgress?.(1);
    return {
      blob: readyBlob,
      mimeType: normalized.cleanMimeType,
      ext: normalized.ext,
    };
  }

  const fmt = pickPreferredVideoFormat(preferredMimeType || sourceBlob.type);
  const objectUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const cleanup = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Timed out loading recorded video metadata.')), 10_000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Browser could not decode this video format for speed-up.'));
      };
    });

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 1280;
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas unavailable for video encoding.');
    }

    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      throw new Error('This browser does not support video speed encoding.');
    }

    const outStream = canvas.captureStream(30);
    const options: MediaRecorderOptions = MediaRecorder.isTypeSupported(fmt.recorderMimeType)
      ? { mimeType: fmt.recorderMimeType, videoBitsPerSecond: 1_400_000 }
      : { videoBitsPerSecond: 1_400_000 };
    const recorder = new MediaRecorder(outStream, options);

    const chunks: Blob[] = [];
    let recorderErr: string | null = null;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = (ev) => {
      const e = (ev as unknown as { error?: Error }).error;
      recorderErr = e?.message || 'MediaRecorder error during speed encoding.';
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        reject(new Error('Timed out waiting for speed-encoded video data.'));
      }, 10_000);
      recorder.onstop = () => {
        window.clearTimeout(timeout);
        if (recorderErr) {
          reject(new Error(recorderErr));
          return;
        }
        const actualMime = recorder.mimeType || chunks[0]?.type || fmt.recorderMimeType;
        const normalized = normalizeVideoFormat(actualMime);
        const outBlob = new Blob(chunks, { type: normalized.cleanMimeType });
        if (outBlob.size === 0) {
          reject(new Error('Encoded speed-up video was empty (0 bytes).'));
          return;
        }
        resolve(outBlob);
      };
    });

    if (video.currentTime > 0) {
      video.currentTime = 0;
    }

    ctx.drawImage(video, 0, 0, width, height);

    video.playbackRate = speed;
    recorder.start(200);

    let rafId = 0;
    let finished = false;

    const drawLoop = () => {
      if (finished) return;
      ctx.drawImage(video, 0, 0, width, height);
      if (duration > 0) {
        onProgress?.(Math.min(0.98, video.currentTime / duration));
      }
      if (!video.ended && !video.paused) {
        rafId = requestAnimationFrame(drawLoop);
      }
    };

    const playbackEnded = new Promise<void>((resolve) => {
      const safetyMs = duration > 0 ? Math.ceil((duration / speed) * 1000) + 3000 : 30_000;
      const safetyTimer = window.setTimeout(() => resolve(), safetyMs);
      video.onended = () => {
        window.clearTimeout(safetyTimer);
        resolve();
      };
    });

    await video.play();
    rafId = requestAnimationFrame(drawLoop);
    await playbackEnded;

    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    ctx.drawImage(video, 0, 0, width, height);

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const encodedBlob = await donePromise;
    const finalFmt = normalizeVideoFormat(encodedBlob.type);
    onProgress?.(1);
    cleanup();
    return {
      blob: encodedBlob,
      mimeType: finalFmt.cleanMimeType,
      ext: finalFmt.ext,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}
