export const VIDEO_EXTENSIONS = [
  '.mp4',
  '.mkv',
  '.avi',
  '.mov',
  '.webm',
  '.m4v',
  '.3gp',
  '.ts',
  '.flv',
  '.wmv',
] as const;

export const VIDEO_FILE_ACCEPT =
  'video/*,.mp4,.mkv,.avi,.mov,.webm,.m4v,.3gp,.ts,.flv,.wmv';

export const NO_AUDIO_NOTICE_SW = 'Sauti ya file hii haisomwi na simu, jaribu MP4';
export const UNPLAYABLE_MOVIE_MESSAGE_SW =
  'File hii haisomwi na simu. Tumia MP4 yenye H.264 na AAC';

/**
 * Accepts any video/* mime type OR any filename ending with a supported movie extension,
 * even when the browser/Android file picker reports an empty mime type.
 */
export function isSupportedVideoFile(file: { name: string; type?: string }): boolean {
  const mime = (file.type ?? '').trim().toLowerCase();
  if (mime.startsWith('video/')) return true;

  const name = (file.name ?? '').trim().toLowerCase();
  return VIDEO_EXTENSIONS.some((ext) => name.endsWith(ext));
}

export function getMimeGuessForFilename(name: string): string {
  const lower = (name ?? '').trim().toLowerCase();
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.avi')) return 'video/x-msvideo';
  if (lower.endsWith('.wmv')) return 'video/x-ms-wmv';
  if (lower.endsWith('.flv')) return 'video/x-flv';
  if (lower.endsWith('.ts')) return 'video/mp2t';
  if (lower.endsWith('.3gp')) return 'video/3gpp';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  return '';
}

/**
 * Returns true if the browser definitely reports it cannot play the file's
 * MIME type (or extension-guessed container type) at all.
 */
export function isContainerUnsupported(
  file: { name: string; type?: string },
  canPlayTypeFn?: (mime: string) => string,
): boolean {
  const checker =
    canPlayTypeFn ??
    (typeof document !== 'undefined'
      ? (() => {
          const probe = document.createElement('video');
          return (m: string) => probe.canPlayType(m);
        })()
      : null);
  if (!checker) return false;

  const mime = (file.type ?? '').trim().toLowerCase() || getMimeGuessForFilename(file.name);
  if (!mime) return false;

  // For MP4, let the actual metadata probe decide because HEVC/AC3 vs H.264/AAC varies per device
  if (mime === 'video/mp4') return false;

  return checker(mime) === '';
}

/**
 * Probes whether the browser can actually decode metadata and a non-zero duration
 * from a local object URL before committing it to the room movie player.
 */
export function probeVideoFilePlayable(
  objectUrl: string,
  timeoutMs = 3500,
): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(true);

  return new Promise<boolean>((resolve) => {
    const temp = document.createElement('video');
    let settled = false;

    const finish = (playable: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      temp.removeEventListener('loadedmetadata', onLoaded);
      temp.removeEventListener('error', onError);
      try {
        temp.pause();
        temp.removeAttribute('src');
        temp.load();
      } catch {
        // Ignore cleanup errors
      }
      resolve(playable);
    };

    const onLoaded = () => {
      const hasDuration = Number.isFinite(temp.duration) && temp.duration > 0;
      const hasVideoSize = temp.videoWidth > 0 && temp.videoHeight > 0;
      finish(hasDuration || hasVideoSize);
    };

    const onError = () => {
      finish(false);
    };

    const timer = window.setTimeout(() => {
      finish(false);
    }, timeoutMs);

    temp.muted = true;
    temp.playsInline = true;
    temp.preload = 'metadata';
    temp.addEventListener('loadedmetadata', onLoaded);
    temp.addEventListener('error', onError);
    temp.src = objectUrl;
    temp.load();
  });
}

export interface VideoAudioInspectable {
  readyState: number;
  currentTime: number;
  audioTracks?: { length: number };
  mozHasAudio?: boolean;
  webkitAudioDecodedByteCount?: number;
}

/**
 * Detects when a loaded video has no playable audio track in the current browser.
 * Returns false until metadata/playback gives a reliable signal to avoid false warnings.
 */
export function detectNoPlayableAudioTrack(video: VideoAudioInspectable): boolean {
  if (video.readyState < 1) return false;

  if (video.audioTracks && typeof video.audioTracks.length === 'number') {
    return video.audioTracks.length === 0;
  }

  if (typeof video.mozHasAudio === 'boolean') {
    return !video.mozHasAudio;
  }

  if (
    typeof video.webkitAudioDecodedByteCount === 'number' &&
    video.currentTime >= 0.6
  ) {
    return video.webkitAudioDecodedByteCount === 0;
  }

  return false;
}

let sharedAudioContext: AudioContext | null = null;

/**
 * Creates or resumes a shared Web AudioContext inside a user gesture to ensure
 * mobile browsers unlock audio output cleanly.
 */
export function resumeAudioContextSafely(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume().catch(() => {});
    }
  } catch {
    // Ignore AudioContext restriction errors on unsupported browsers
  }
}
