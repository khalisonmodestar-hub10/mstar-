export const VIDEO_FILE_ACCEPT =
  'video/*,.mp4,.mkv,.avi,.mov,.webm,.m4v,.3gp,.ts';

export const NO_AUDIO_NOTICE_SW = 'Sauti ya file hii haisomwi na simu, jaribu MP4';
export const UNPLAYABLE_MOVIE_MESSAGE_SW = 'File hii haisomwi na simu';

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
