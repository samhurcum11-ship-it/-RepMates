export type VideoSpeed = 1 | 2 | 4;

function pickSupportedVideoMimeType(preferredMime?: string): string {
  if (typeof MediaRecorder === 'undefined') return preferredMime || 'video/webm';
  const candidates = [
    preferredMime || '',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ].filter(Boolean);
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return 'video/webm';
}

/**
 * Transcodes a recorded video Blob so it genuinely plays back at 2x or 4x speed
 * in any video player or messaging app. For 1x, returns the original Blob directly.
 */
export async function encodeVideoAtSpeed(
  sourceBlob: Blob,
  speed: VideoSpeed,
  preferredMimeType?: string,
  onProgress?: (fraction: number) => void,
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  const mimeType = pickSupportedVideoMimeType(preferredMimeType || sourceBlob.type);
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

  if (speed === 1) {
    onProgress?.(1);
    return { blob: sourceBlob, mimeType: sourceBlob.type || mimeType, ext };
  }

  const objectUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';

  const cleanup = () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Video metadata timed out.')), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Could not decode video for speed-up.'));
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
      cleanup();
      throw new Error('Canvas unavailable for video encoding.');
    }

    const outStream = canvas.captureStream(30);
    const recorder = new MediaRecorder(outStream, {
      mimeType,
      videoBitsPerSecond: 1_400_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: mimeType }));
      };
    });

    // Seek cleanly to 0 before starting playback
    if (video.currentTime > 0) {
      video.currentTime = 0;
    }

    // Draw initial frame immediately so first frame is never blank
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
      // Safety ceiling in case a browser skips firing 'ended' on variable-duration WebM
      const safetyMs = duration > 0 ? Math.ceil((duration / speed) * 1000) + 2500 : 30_000;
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
    // Paint final frame
    ctx.drawImage(video, 0, 0, width, height);

    try {
      recorder.requestData();
    } catch {
      // Ignore
    }
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const encodedBlob = await donePromise;
    onProgress?.(1);
    cleanup();
    return {
      blob: encodedBlob.size > 0 ? encodedBlob : sourceBlob,
      mimeType,
      ext,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}
