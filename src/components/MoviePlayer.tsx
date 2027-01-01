import { useEffect, useRef, useState } from 'react';
import { Film, FolderOpen, Link2, Pause, Play, Plus, X } from 'lucide-react';
import { UI_COPY } from '../shared/mstarData.ts';
import type { Language, MovieDef } from '../shared/types.ts';
import { parseVideoLink } from '../utils/videoSource.ts';
import {
  describeMediaError,
  formatBytes,
  formatLogDuration,
  formatTimeAndDuration,
  type LogCategory,
} from '../utils/roomLogger.ts';
import {
  NO_AUDIO_NOTICE_SW,
  UNPLAYABLE_MOVIE_MESSAGE_SW,
  VIDEO_FILE_ACCEPT,
  detectNoPlayableAudioTrack,
  isContainerUnsupported,
  isSupportedVideoFile,
  probeVideoFilePlayable,
} from '../utils/videoMedia.ts';

export interface WatchProgressPayload {
  title: string;
  movieId?: string;
  positionSec: number;
  durationSec: number;
  isLocalFile: boolean;
}

interface MoviePlayerProps {
  movie: MovieDef;
  lang: Language;
  isPremium: boolean;
  onOpenPicker: () => void;
  compact?: boolean;
  onLog?: (category: LogCategory, message: string) => void;
  onWatchProgress?: (payload: WatchProgressPayload) => void;
  showHostControls?: boolean;
}

const REACTION_EMOJIS = ['❤️', '😂', '🔥', '👏'] as const;

interface FloatingReaction {
  id: number;
  emoji: string;
  leftPct: number;
}

type ActiveMedia =
  | { kind: 'default' }
  | { kind: 'file'; src: string; title: string }
  | { kind: 'direct'; src: string; title: string }
  | { kind: 'youtube'; src: string; title: string };

const PLAYER_COPY = {
  sw: {
    addVideo: 'Ongeza video',
    chooseFile: 'Chagua kutoka file',
    pasteLink: 'Weka link',
    linkLabel: 'Link ya video au YouTube',
    linkPlaceholder: 'Bandika link ya mp4, webm au YouTube…',
    playLink: 'Cheza',
    cancel: 'Ghairi',
    linkEmpty: 'Weka link kwanza kabla ya kucheza.',
    linkInvalid: 'Weka link sahihi ya mp4, webm au YouTube.',
    resetVideo: 'Rudi kwenye filamu ya chumba',
    hintDefault: 'Bonyeza + kuchagua file au kuweka link',
    localFileTag: 'Faili la kifaa',
    youtubeTag: 'YouTube',
    linkTag: 'Link ya video',
    playbackError: 'Imeshindikana kucheza video hii. Jaribu file au link nyingine.',
  },
  en: {
    addVideo: 'Add video',
    chooseFile: 'Choose from file',
    pasteLink: 'Paste link',
    linkLabel: 'Video or YouTube link',
    linkPlaceholder: 'Paste mp4, webm, or YouTube link…',
    playLink: 'Play',
    cancel: 'Cancel',
    linkEmpty: 'Paste a link before playing.',
    linkInvalid: 'Enter a valid mp4, webm, or YouTube link.',
    resetVideo: 'Back to room film',
    hintDefault: 'Tap + to choose a file or paste a link',
    localFileTag: 'Device file',
    youtubeTag: 'YouTube',
    linkTag: 'Video link',
    playbackError: 'Could not play this video. Try another file or link.',
  },
} as const;

export function MoviePlayer({
  movie,
  lang,
  onOpenPicker,
  compact = false,
  onLog,
  onWatchProgress,
  showHostControls = false,
}: MoviePlayerProps) {
  const copy = UI_COPY[lang];
  const pCopy = PLAYER_COPY[lang];

  const [media, setMedia] = useState<ActiveMedia>({ kind: 'default' });
  const [menuOpen, setMenuOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [videoError, setVideoError] = useState(false);
  const [unplayableMsg, setUnplayableMsg] = useState('');
  const [noAudioWarning, setNoAudioWarning] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackStats, setPlaybackStats] = useState({ currentTime: 0, duration: 0 });
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const lastLoggedTimeRef = useRef<number>(-10);
  const lastSavedTimeRef = useRef<number>(-10);
  const reactionIdRef = useRef<number>(1);
  const onLogRef = useRef(onLog);
  onLogRef.current = onLog;
  const onWatchProgressRef = useRef(onWatchProgress);
  onWatchProgressRef.current = onWatchProgress;

  const emitLog = (category: LogCategory, message: string) => {
    onLogRef.current?.(category, message);
  };

  const reportWatchProgress = (
    title: string,
    positionSec: number,
    durationSec: number,
    isLocalFile: boolean,
    movieId?: string,
  ) => {
    onWatchProgressRef.current?.({
      title,
      movieId,
      positionSec: Number.isFinite(positionSec) ? Math.max(0, positionSec) : 0,
      durationSec: Number.isFinite(durationSec) ? Math.max(0, durationSec) : 0,
      isLocalFile,
    });
  };

  const triggerReaction = (emoji: string) => {
    const id = reactionIdRef.current++;
    const leftPct = 14 + ((id * 23) % 72);
    setReactions((prev) => [...prev.slice(-23), { id, emoji, leftPct }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((item) => item.id !== id));
    }, 1550);
  };

  const getVideoTimeSummary = () => {
    const el = videoRef.current;
    if (!el) return '0:00 / 0:00 (0.0s / 0.0s)';
    return formatTimeAndDuration(el.currentTime, el.duration);
  };

  const syncPlaybackStats = () => {
    const el = videoRef.current;
    if (!el) return;
    const currentTime = Number.isFinite(el.currentTime) ? el.currentTime : 0;
    const duration = Number.isFinite(el.duration) ? el.duration : 0;
    setPlaybackStats((prev) => {
      if (
        Math.floor(prev.currentTime) === Math.floor(currentTime) &&
        Math.floor(prev.duration) === Math.floor(duration)
      ) {
        return prev;
      }
      return { currentTime, duration };
    });
  };

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeObjectUrl();
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && fileInputRef.current?.contains(target)) {
        return;
      }
      if (menuContainerRef.current && !menuContainerRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  // React 19 only attaches non-delegated "cancel" listeners on <dialog>, not <input type="file">
  useEffect(() => {
    const input = fileInputRef.current;
    if (!input) return;
    const onNativeCancel = () => {
      setMenuOpen(false);
    };
    input.addEventListener('cancel', onNativeCancel);
    return () => {
      input.removeEventListener('cancel', onNativeCancel);
    };
  }, []);

  // Reset playback error and attempt play only when switching the active source
  useEffect(() => {
    setVideoError(false);
    setNoAudioWarning(false);
    setPlaybackStats({ currentTime: 0, duration: 0 });
    lastLoggedTimeRef.current = -10;
    if ((media.kind === 'file' || media.kind === 'direct') && videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        emitLog('video', `Autoplay prevented: ${msg}`);
      });
    }
  }, [media]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    setMenuOpen(false);
    input.value = '';
    if (!file) {
      return;
    }

    emitLog(
      'file',
      `Selected file: name="${file.name}" type="${file.type || 'unknown'}" size=${formatBytes(file.size)} (${file.size} bytes)`,
    );

    if (!isSupportedVideoFile(file) || isContainerUnsupported(file)) {
      setNoAudioWarning(false);
      setVideoError(false);
      setUnplayableMsg(UNPLAYABLE_MOVIE_MESSAGE_SW);
      emitLog('error', `Unplayable movie container: "${file.name}" (type="${file.type || 'empty'}")`);
      return;
    }

    const candidateUrl = URL.createObjectURL(file);
    const playable = await probeVideoFilePlayable(candidateUrl);
    if (!playable) {
      URL.revokeObjectURL(candidateUrl);
      setNoAudioWarning(false);
      setVideoError(false);
      setUnplayableMsg(UNPLAYABLE_MOVIE_MESSAGE_SW);
      emitLog('error', `Browser cannot decode movie: "${file.name}" (type="${file.type || 'empty'}")`);
      return;
    }

    revokeObjectUrl();
    objectUrlRef.current = candidateUrl;
    setVideoError(false);
    setUnplayableMsg('');
    setNoAudioWarning(false);
    setLinkOpen(false);
    setLinkError('');
    setMedia({
      kind: 'file',
      src: candidateUrl,
      title: file.name,
    });
    lastSavedTimeRef.current = 0;
    reportWatchProgress(file.name, 0, 0, true);
  };

  const handleOpenLinkForm = () => {
    setMenuOpen(false);
    setLinkError('');
    setLinkOpen(true);
  };

  const handleApplyLink = (event: React.FormEvent) => {
    event.preventDefault();
    const result = parseVideoLink(linkDraft);
    if (!result.ok) {
      const errMsg = result.error === 'empty' ? pCopy.linkEmpty : pCopy.linkInvalid;
      setLinkError(errMsg);
      emitLog('error', `Link rejected: code=INVALID_LINK message="${result.error}" input="${linkDraft.trim()}"`);
      return;
    }

    revokeObjectUrl();
    setLinkError('');
    setVideoError(false);
    setLinkOpen(false);
    setLinkDraft('');

    emitLog(
      'file',
      `Selected link: kind=${result.source.kind} title="${result.source.title}" url="${result.source.src}"`,
    );

    if (result.source.kind === 'youtube') {
      setMedia({
        kind: 'youtube',
        src: result.source.src,
        title: result.source.title,
      });
    } else {
      setMedia({
        kind: 'direct',
        src: result.source.src,
        title: result.source.title,
      });
    }
  };

  const handleResetMedia = () => {
    emitLog('video', `Reset to room film: "${movie.title[lang]}" (at ${getVideoTimeSummary()})`);
    revokeObjectUrl();
    setVideoError(false);
    setMedia({ kind: 'default' });
  };

  const activeTitle = media.kind === 'default' ? movie.title[lang] : media.title;
  const activeTag =
    media.kind === 'file'
      ? pCopy.localFileTag
      : media.kind === 'youtube'
        ? pCopy.youtubeTag
        : media.kind === 'direct'
          ? pCopy.linkTag
          : pCopy.hintDefault;

  return (
    <section
      aria-label={activeTitle}
      className="relative rounded-2xl border border-white/10 bg-[#101A30] overflow-visible shadow-[0_10px_28px_rgba(4,8,18,0.55)]"
    >
      {/* Hidden device video file picker (sr-only, not display:none, for Android PWA compatibility) */}
      <input
        id="movie-file-input"
        ref={fileInputRef}
        type="file"
        accept={VIDEO_FILE_ACCEPT}
        onChange={(event) => {
          void handleFileChange(event);
        }}
        className="sr-only"
        aria-label={pCopy.chooseFile}
        data-testid="movie-file-input"
      />

      {/* Compact Top Bar showing active title, room movie picker, and round "+" button */}
      <div
        className={`flex items-center justify-between gap-2 border-b border-white/8 bg-[#101A30] rounded-t-2xl transition-[padding] duration-150 ${
          compact ? 'px-2.5 py-1.5 lg:px-3.5 lg:py-2.5' : 'px-3.5 py-2.5'
        }`}
      >
        <div className="min-w-0 flex-1">
          <h2
            className={`font-display font-semibold text-[#F4F1EA] leading-tight truncate ${
              compact ? 'text-xs lg:text-base' : 'text-sm sm:text-base'
            }`}
          >
            {activeTitle}
          </h2>
          <p
            className={`text-[11px] text-[#9AA8C4] truncate mt-0.5 tabular-nums ${
              compact && media.kind === 'default' && playbackStats.duration === 0
                ? 'hidden lg:block'
                : 'block'
            }`}
          >
            {activeTag}
            {media.kind !== 'youtube' && (playbackStats.duration > 0 || media.kind !== 'default') && (
              <>
                {' '}
                <span aria-hidden="true">·</span>{' '}
                <span data-testid="movie-time-readout">
                  {formatLogDuration(playbackStats.currentTime)} / {formatLogDuration(playbackStats.duration)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {media.kind !== 'default' && (
            <button
              type="button"
              onClick={handleResetMedia}
              aria-label={pCopy.resetVideo}
              title={pCopy.resetVideo}
              className={`rounded-full bg-white/8 hover:bg-white/16 border border-white/12 text-[#C4CEE0] hover:text-[#F4F1EA] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                compact ? 'w-8 h-8 lg:w-9 lg:h-9' : 'w-9 h-9'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPicker}
            aria-label={copy.movieChoose}
            title={copy.movieChoose}
            className={`rounded-xl bg-[#0B1221]/85 hover:bg-[#1A2742] border border-white/12 text-xs font-medium text-[#F4F1EA] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
              compact ? 'min-h-[32px] px-2 lg:min-h-[36px] lg:px-3' : 'min-h-[36px] px-2.5 sm:px-3'
            }`}
          >
            <Film className="w-3.5 h-3.5 text-[#F2C15A]" />
            <span className="hidden sm:inline">{copy.movieChoose}</span>
          </button>

          {/* Round "+" Button + Dropdown Menu */}
          <div ref={menuContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={pCopy.addVideo}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              data-testid="player-add-button"
              className={`rounded-full bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] flex items-center justify-center transition-transform active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1EA] ${
                compact ? 'w-8 h-8 lg:w-9 lg:h-9' : 'w-9 h-9'
              }`}
            >
              <Plus
                className={`w-5 h-5 transition-transform duration-150 ${menuOpen ? 'rotate-45' : ''}`}
                strokeWidth={2.4}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label={pCopy.addVideo}
                className="absolute right-0 top-11 z-40 w-52 rounded-2xl bg-[#141F36] border border-white/15 p-1.5 shadow-[0_14px_32px_rgba(0,0,0,0.55)]"
              >
                <label
                  htmlFor="movie-file-input"
                  role="menuitem"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  data-testid="choose-file-label"
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#1A2742] text-left text-sm font-medium text-[#F4F1EA] flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
                >
                  <FolderOpen className="w-4 h-4 text-[#F2C15A] shrink-0" />
                  <span className="truncate">{pCopy.chooseFile}</span>
                </label>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleOpenLinkForm}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#1A2742] text-left text-sm font-medium text-[#F4F1EA] flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
                >
                  <Link2 className="w-4 h-4 text-[#F2C15A] shrink-0" />
                  <span className="truncate">{pCopy.pasteLink}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline "Weka link" Input Bar */}
      {linkOpen && (
        <form
          onSubmit={handleApplyLink}
          className="px-3.5 py-3 border-b border-white/10 bg-[#0B1221] flex flex-col gap-2"
        >
          <label htmlFor="mstar-video-link-input" className="text-xs font-medium text-[#C4CEE0]">
            {pCopy.linkLabel}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="mstar-video-link-input"
              type="url"
              inputMode="url"
              value={linkDraft}
              onChange={(e) => {
                setLinkDraft(e.target.value);
                if (linkError) setLinkError('');
              }}
              placeholder={pCopy.linkPlaceholder}
              autoFocus
              className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-[#141F36] border border-white/15 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-xs font-semibold text-[#0B1221] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {pCopy.playLink}
            </button>
            <button
              type="button"
              onClick={() => {
                setLinkOpen(false);
                setLinkError('');
              }}
              aria-label={pCopy.cancel}
              className="min-h-[40px] px-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-[#C4CEE0] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {pCopy.cancel}
            </button>
          </div>
          {linkError && (
            <p className="text-xs text-[#F7B267]" role="alert">
              {linkError}
            </p>
          )}
        </form>
      )}

      {/* Real Video / YouTube Playback Surface (stays mounted in same DOM slot across keyboard open/close) */}
      <div
        className={`relative w-full bg-[#060A14] overflow-hidden transition-[height] duration-150 ${
          compact
            ? 'h-[112px] lg:h-auto lg:aspect-[16/9] lg:max-h-[340px]'
            : 'aspect-[16/9] lg:max-h-[340px]'
        }`}
        data-testid="movie-surface"
      >
        {media.kind === 'youtube' ? (
          <iframe
            key={media.src}
            src={media.src}
            title={media.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={() => emitLog('video', `YouTube loaded: "${media.title}"`)}
            className="w-full h-full border-0"
            data-testid="movie-youtube-iframe"
          />
        ) : (
          <video
            ref={videoRef}
            controls
            playsInline
            poster={movie.imageUrl}
            src={media.kind === 'file' || media.kind === 'direct' ? media.src : undefined}
            onLoadedMetadata={() => {
              syncPlaybackStats();
              const el = videoRef.current;
              if (el) {
                if (media.kind !== 'default' && detectNoPlayableAudioTrack(el)) {
                  setNoAudioWarning(true);
                }
                reportWatchProgress(
                  activeTitle,
                  el.currentTime,
                  el.duration,
                  media.kind === 'file',
                  media.kind === 'default' ? movie.id : undefined,
                );
              }
              emitLog('video', `Video metadata loaded: ${getVideoTimeSummary()}`);
            }}
            onLoadedData={() => {
              setVideoError(false);
              syncPlaybackStats();
              const el = videoRef.current;
              if (el && media.kind !== 'default' && detectNoPlayableAudioTrack(el)) {
                setNoAudioWarning(true);
              }
              emitLog('video', `Video loaded: "${activeTitle}" ${getVideoTimeSummary()}`);
            }}
            onPlay={() => {
              setIsPlaying(true);
              syncPlaybackStats();
              emitLog('video', `Video play: ${getVideoTimeSummary()}`);
            }}
            onPlaying={() => {
              setIsPlaying(true);
              syncPlaybackStats();
              emitLog('video', `Video playing: ${getVideoTimeSummary()}`);
            }}
            onPause={() => {
              setIsPlaying(false);
              syncPlaybackStats();
              const el = videoRef.current;
              if (el) {
                reportWatchProgress(
                  activeTitle,
                  el.currentTime,
                  el.duration,
                  media.kind === 'file',
                  media.kind === 'default' ? movie.id : undefined,
                );
              }
              emitLog('video', `Video paused: ${getVideoTimeSummary()}`);
            }}
            onWaiting={() => {
              syncPlaybackStats();
              emitLog('video', `Video buffering (waiting): ${getVideoTimeSummary()}`);
            }}
            onStalled={() => {
              syncPlaybackStats();
              emitLog('video', `Video buffering (stalled): ${getVideoTimeSummary()}`);
            }}
            onEnded={() => {
              syncPlaybackStats();
              const el = videoRef.current;
              if (el) {
                reportWatchProgress(
                  activeTitle,
                  el.duration || el.currentTime,
                  el.duration,
                  media.kind === 'file',
                  media.kind === 'default' ? movie.id : undefined,
                );
              }
              emitLog('video', `Video ended: ${getVideoTimeSummary()}`);
            }}
            onTimeUpdate={() => {
              syncPlaybackStats();
              const el = videoRef.current;
              if (!el) return;
              if (media.kind !== 'default') {
                setNoAudioWarning(detectNoPlayableAudioTrack(el));
              }
              const now = el.currentTime;
              if (Math.abs(now - lastLoggedTimeRef.current) >= 2) {
                lastLoggedTimeRef.current = now;
                emitLog('video', `Playback time: ${formatTimeAndDuration(now, el.duration)}`);
              }
              if (Math.abs(now - lastSavedTimeRef.current) >= 2.5) {
                lastSavedTimeRef.current = now;
                reportWatchProgress(
                  activeTitle,
                  now,
                  el.duration,
                  media.kind === 'file',
                  media.kind === 'default' ? movie.id : undefined,
                );
              }
            }}
            onError={(event) => {
              const el = event.currentTarget;
              const details = describeMediaError(el.error);
              emitLog(
                'error',
                `Video error on "${activeTitle}": ${details} at ${getVideoTimeSummary()}`,
              );
              if (media.kind !== 'default') {
                setVideoError(true);
              }
            }}
            className="w-full h-full object-contain bg-[#060A14]"
            data-testid="movie-video-element"
          />
        )}

        {/* Floating emoji reactions overlay (pointer-events-none so video & controls stay tappable) */}
        <div
          aria-hidden="true"
          data-testid="reaction-overlay"
          className="pointer-events-none fixed sm:absolute inset-x-0 bottom-20 sm:bottom-3 top-10 sm:top-0 overflow-hidden z-40"
        >
          {reactions.map((item) => (
            <span
              key={item.id}
              data-testid="floating-reaction"
              className="mstar-reaction-float absolute bottom-2 text-3xl select-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
              style={{ left: `${item.leftPct}%` }}
            >
              {item.emoji}
            </span>
          ))}
        </div>

        {unplayableMsg && (
          <div
            role="alert"
            data-testid="movie-unplayable-notice"
            className="absolute inset-x-3 top-3 z-20 rounded-xl bg-[#0B1221]/95 border border-[#F7B267]/50 px-3.5 py-2.5 text-xs font-medium text-[#F7B267] backdrop-blur-sm flex items-center justify-between gap-2 shadow-lg"
          >
            <span>{unplayableMsg}</span>
            <button
              type="button"
              onClick={() => setUnplayableMsg('')}
              aria-label={pCopy.cancel}
              className="p-1 rounded-lg hover:bg-white/10 text-[#F4F1EA] shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {videoError && !unplayableMsg && media.kind !== 'youtube' && (
          <div
            role="alert"
            className="absolute inset-x-3 top-3 rounded-xl bg-[#0B1221]/92 border border-[#F7B267]/40 px-3.5 py-2.5 text-xs text-[#F7B267] backdrop-blur-sm"
          >
            {pCopy.playbackError}
          </div>
        )}

        {noAudioWarning && !videoError && !unplayableMsg && media.kind !== 'youtube' && media.kind !== 'default' && (
          <div
            role="status"
            data-testid="movie-no-audio-notice"
            className="pointer-events-none absolute inset-x-3 top-3 rounded-xl bg-[#0B1221]/90 border border-[#F2C15A]/45 px-3 py-2 text-xs text-[#F2C15A] backdrop-blur-sm text-center"
          >
            {NO_AUDIO_NOTICE_SW}
          </div>
        )}
      </div>

      {/* Movie Reaction Bar */}
      <div
        className={`flex items-center justify-between gap-2 border-t border-white/8 bg-[#101A30] rounded-b-2xl ${
          compact ? 'px-2 py-1' : 'px-3 py-1.5'
        }`}
        role="group"
        aria-label={lang === 'sw' ? 'Hisia za filamu' : 'Movie reactions'}
      >
        <div className="flex items-center gap-1.5">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => triggerReaction(emoji)}
              aria-label={emoji}
              data-testid={`reaction-btn-${emoji}`}
              className={`rounded-xl bg-white/6 hover:bg-white/14 active:scale-90 border border-white/8 flex items-center justify-center transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                compact ? 'w-9 h-7 text-sm' : 'w-11 h-9 text-lg'
              }`}
            >
              <span aria-hidden="true">{emoji}</span>
            </button>
          ))}
        </div>
        {showHostControls && media.kind !== 'youtube' ? (
          <button
            type="button"
            data-testid="host-play-pause-button"
            onClick={() => {
              const el = videoRef.current;
              if (!el) return;
              if (el.paused) {
                el.play().catch(() => undefined);
                setIsPlaying(true);
              } else {
                el.pause();
                setIsPlaying(false);
              }
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" fill="currentColor" />
                <span>{lang === 'sw' ? 'Simamisha' : 'Pause'}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" fill="currentColor" />
                <span>{lang === 'sw' ? 'Cheza' : 'Play'}</span>
              </>
            )}
          </button>
        ) : (
          !compact && (
            <span className="text-[11px] text-[#9AA8C4] truncate">
              {lang === 'sw' ? 'Gusa hisia' : 'Tap a reaction'}
            </span>
          )
        )}
      </div>
    </section>
  );
}
