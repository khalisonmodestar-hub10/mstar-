import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Play,
  Send,
  Share2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatShortClock } from '../shared/mstarLogic.ts';
import type { Language } from '../shared/types.ts';
import {
  deleteClipBlob,
  loadAllClipBlobs,
  saveClipBlob,
} from '../utils/clipsDb.ts';
import {
  addClipComment,
  deriveClipTitle,
  formatClipDisplayTitle,
  pruneBrokenUploadedClips,
  readClips,
  readClipsSoundPref,
  STARTER_CLIPS,
  toggleClipLike,
  writeClips,
  writeClipsSoundPref,
  type ClipMetadata,
} from '../utils/clipsStorage.ts';
import { MSTAR_SHARE_URL, shareOrCopyLink } from '../utils/share.ts';
import {
  NO_AUDIO_NOTICE_SW,
  UNPLAYABLE_MOVIE_MESSAGE_SW,
  VIDEO_FILE_ACCEPT,
  detectNoPlayableAudioTrack,
  resumeAudioContextSafely,
} from '../utils/videoMedia.ts';

interface ClipsScreenProps {
  lang: Language;
  displayName: string;
  onToast?: (msg: string) => void;
}

const COPY = {
  sw: {
    title: 'Clips',
    upload: 'Pakia Clip',
    like: 'Penda',
    comments: 'Maoni',
    noComments: 'Hakuna maoni bado.',
    commentPlaceholder: 'Andika maoni…',
    send: 'Tuma',
    share: 'Shiriki',
    copied: 'Link imenakiliwa',
    delete: 'Futa clip',
    deleted: 'Clip imefutwa',
    saveError: 'Imeshindikana kuhifadhi clip',
    unsupportedFile: 'Chagua faili la video halali.',
    close: 'Funga',
    prev: 'Juu',
    next: 'Chini',
    soundOn: 'Washa sauti',
    soundOff: 'Zima sauti',
    tapForSound: 'Gusa kwa sauti',
    play: 'Cheza',
    pause: 'Simamisha',
  },
  en: {
    title: 'Clips',
    upload: 'Upload Clip',
    like: 'Like',
    comments: 'Comments',
    noComments: 'No comments yet.',
    commentPlaceholder: 'Write a comment…',
    send: 'Send',
    share: 'Share',
    copied: 'Link copied',
    delete: 'Delete clip',
    deleted: 'Clip deleted',
    saveError: 'Could not save clip',
    unsupportedFile: 'Choose a valid video file.',
    close: 'Close',
    prev: 'Previous',
    next: 'Next',
    soundOn: 'Turn sound on',
    soundOff: 'Turn sound off',
    tapForSound: 'Tap for sound',
    play: 'Play',
    pause: 'Pause',
  },
} as const;

export function ClipsScreen({ lang, displayName, onToast }: ClipsScreenProps) {
  const copy = COPY[lang];
  // Start with non-uploaded clips so broken name-only entries never flash before IndexedDB loads
  const [clips, setClips] = useState<ClipMetadata[]>(() => {
    const stored = readClips();
    const starters = stored.filter((c) => !c.isUploaded);
    return starters.length > 0 ? starters : STARTER_CLIPS;
  });
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({});
  const [pausedById, setPausedById] = useState<Record<string, boolean>>({});
  const [noAudioById, setNoAudioById] = useState<Record<string, boolean>>({});
  const [errorById, setErrorById] = useState<Record<string, boolean>>({});
  const [activeCommentClipId, setActiveCommentClipId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  // Persisted sound preference + synchronous refs so React renders never re-mute after first tap
  const initialSoundPref = readClipsSoundPref();
  const [soundPrefOn, setSoundPrefOn] = useState<boolean>(initialSoundPref);
  const [userUnlockedAudio, setUserUnlockedAudio] = useState(false);
  const [domUnmutedById, setDomUnmutedById] = useState<Record<string, boolean>>({});

  const soundPrefRef = useRef<boolean>(initialSoundPref);
  const audioUnlockedRef = useRef<boolean>(false);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Record<string, HTMLElement | null>>({});
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const objectUrlsRef = useRef<Record<string, string>>({});
  const userPausedIdsRef = useRef<Set<string>>(new Set());

  const isSoundActive = soundPrefOn && userUnlockedAudio;

  // Revoke all created object URLs on unmount
  useEffect(() => {
    const urlsMap = objectUrlsRef.current;
    return () => {
      for (const url of Object.values(urlsMap)) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Hydrate uploaded clips from IndexedDB and prune old broken name-only entries
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      let records: Awaited<ReturnType<typeof loadAllClipBlobs>> = [];
      try {
        records = await loadAllClipBlobs();
      } catch {
        records = [];
      }
      if (cancelled) return;

      const validBlobIds = new Set(records.map((r) => r.id));
      const nextUrls: Record<string, string> = {};

      for (const rec of records) {
        const url = URL.createObjectURL(rec.blob);
        objectUrlsRef.current[rec.id] = url;
        nextUrls[rec.id] = url;
      }

      const storedMeta = readClips();
      const prunedMeta = pruneBrokenUploadedClips(storedMeta, validBlobIds);
      const existingIds = new Set(prunedMeta.map((c) => c.id));

      // Restore metadata for any valid IndexedDB clip missing from localStorage
      const restoredFromDb: ClipMetadata[] = records
        .filter((rec) => !existingIds.has(rec.id))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((rec) => ({
          id: rec.id,
          title: rec.title,
          author: rec.author,
          isUploaded: true,
          likes: 0,
          likedByMe: false,
          comments: [],
          createdAt: rec.createdAt,
        }));

      const uploadedMerged = [
        ...restoredFromDb,
        ...prunedMeta.filter((c) => c.isUploaded),
      ].sort((a, b) => b.createdAt - a.createdAt);

      const starterMeta = prunedMeta.filter((c) => !c.isUploaded);
      const finalClips = [
        ...uploadedMerged,
        ...(starterMeta.length > 0 ? starterMeta : STARTER_CLIPS),
      ];

      writeClips(finalClips);
      setVideoUrls(nextUrls);
      setClips(finalClips);
      setActiveIndex(0);
      if (uploadedMerged.length > 0) {
        window.requestAnimationFrame(() => {
          if (feedRef.current) {
            feedRef.current.scrollTop = 0;
          }
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Track visible clip slide using IntersectionObserver
  useEffect(() => {
    const root = feedRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const clipId = (entry.target as HTMLElement).dataset.clipId;
            if (!clipId) continue;
            const idx = clips.findIndex((c) => c.id === clipId);
            if (idx >= 0) setActiveIndex(idx);
          }
        }
      },
      { root, threshold: [0.6] },
    );

    for (const clip of clips) {
      const el = slideRefs.current[clip.id];
      if (el) observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [clips]);

  // Only the visible clip plays and carries sound; all off-screen clips pause and mute
  const applyAudioAndPlayback = useCallback(
    (targetIndex: number) => {
      const wantSound = soundPrefRef.current && audioUnlockedRef.current;
      clips.forEach((clip, idx) => {
        const video = videoRefs.current[clip.id];
        if (!video) return;

        if (idx === targetIndex) {
          video.muted = !wantSound;
          video.volume = 1;
          setDomUnmutedById((prev) =>
            prev[clip.id] === wantSound ? prev : { ...prev, [clip.id]: wantSound },
          );
          if (!userPausedIdsRef.current.has(clip.id)) {
            void video.play().catch((err: unknown) => {
              const errName = err instanceof Error ? err.name : '';
              if (wantSound && errName === 'NotAllowedError') {
                video.muted = true;
                setDomUnmutedById((prev) => ({ ...prev, [clip.id]: false }));
                void video.play().catch(() => {});
              }
            });
          }
        } else {
          video.muted = true;
          video.pause();
          setDomUnmutedById((prev) =>
            prev[clip.id] === false ? prev : { ...prev, [clip.id]: false },
          );
        }
      });
    },
    [clips],
  );

  useEffect(() => {
    applyAudioAndPlayback(activeIndex);
  }, [activeIndex, isSoundActive, videoUrls, applyAudioAndPlayback]);

  // Tap on clip: permanently unlock sound on first tap (if sound pref is ON), otherwise toggle play/pause
  const handleClipSurfaceTap = (clipId: string) => {
    const video = videoRefs.current[clipId];
    if (!video) return;

    resumeAudioContextSafely();

    if (!audioUnlockedRef.current && soundPrefRef.current) {
      audioUnlockedRef.current = true;
      setUserUnlockedAudio(true);
      userPausedIdsRef.current.delete(clipId);
      setPausedById((prev) => ({ ...prev, [clipId]: false }));
      video.muted = false;
      video.volume = 1;
      setDomUnmutedById((prev) => ({ ...prev, [clipId]: true }));
      void video.play().catch(() => {});
      return;
    }

    if (video.paused) {
      userPausedIdsRef.current.delete(clipId);
      setPausedById((prev) => ({ ...prev, [clipId]: false }));
      const shouldBeUnmuted = soundPrefRef.current && audioUnlockedRef.current;
      video.muted = !shouldBeUnmuted;
      video.volume = 1;
      setDomUnmutedById((prev) => ({ ...prev, [clipId]: shouldBeUnmuted }));
      void video.play().catch(() => {});
    } else {
      userPausedIdsRef.current.add(clipId);
      setPausedById((prev) => ({ ...prev, [clipId]: true }));
      video.pause();
    }
  };

  const handleToggleSound = (clipId: string, event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const video = videoRefs.current[clipId];
    const currentlyOn = Boolean(domUnmutedById[clipId]);
    const nextSoundOn = !currentlyOn;

    soundPrefRef.current = nextSoundOn;
    setSoundPrefOn(nextSoundOn);
    writeClipsSoundPref(nextSoundOn);

    if (nextSoundOn) {
      resumeAudioContextSafely();
      audioUnlockedRef.current = true;
      setUserUnlockedAudio(true);
    }

    setDomUnmutedById((prev) => ({ ...prev, [clipId]: nextSoundOn }));

    if (video) {
      if (nextSoundOn) {
        userPausedIdsRef.current.delete(clipId);
        setPausedById((prev) => ({ ...prev, [clipId]: false }));
        video.muted = false;
        video.volume = 1;
        void video.play().catch(() => {});
      } else {
        video.muted = true;
      }
    }
  };

  const checkClipAudioTrack = (clipId: string, video: HTMLVideoElement) => {
    const noAudio = detectNoPlayableAudioTrack(video);
    setNoAudioById((prev) =>
      prev[clipId] === noAudio ? prev : { ...prev, [clipId]: noAudio },
    );
  };

  const handleClipFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const clipId = `clip-${Date.now()}`;
    const title = deriveClipTitle(file.name);
    const createdAt = Date.now();
    const mimeType = file.type || 'video/mp4';

    try {
      await saveClipBlob({
        id: clipId,
        blob: file,
        mimeType,
        title,
        author: displayName,
        createdAt,
      });
    } catch {
      onToast?.(copy.saveError);
      return;
    }

    const url = URL.createObjectURL(file);
    objectUrlsRef.current[clipId] = url;

    const newClip: ClipMetadata = {
      id: clipId,
      title,
      author: displayName,
      isUploaded: true,
      likes: 0,
      likedByMe: false,
      comments: [],
      createdAt,
    };

    userPausedIdsRef.current.delete(clipId);
    setPausedById((prev) => ({ ...prev, [clipId]: false }));
    setNoAudioById((prev) => ({ ...prev, [clipId]: false }));
    setErrorById((prev) => ({ ...prev, [clipId]: false }));
    setVideoUrls((prev) => ({ ...prev, [clipId]: url }));
    setClips((prev) => {
      const next = [newClip, ...prev];
      writeClips(next);
      return next;
    });
    setActiveIndex(0);
    window.requestAnimationFrame(() => {
      feedRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const handleDeleteClip = async (
    clipId: string,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.stopPropagation();

    const video = videoRefs.current[clipId];
    if (video) {
      video.pause();
      video.muted = true;
    }

    try {
      await deleteClipBlob(clipId);
    } catch {
      // Proceed removing metadata so UI stays consistent
    }

    const existingUrl = objectUrlsRef.current[clipId];
    if (existingUrl) {
      URL.revokeObjectURL(existingUrl);
      delete objectUrlsRef.current[clipId];
    }
    delete videoRefs.current[clipId];
    userPausedIdsRef.current.delete(clipId);

    setVideoUrls((prev) => {
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
    setPausedById((prev) => {
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
    setNoAudioById((prev) => {
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
    setErrorById((prev) => {
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
    setDomUnmutedById((prev) => {
      const next = { ...prev };
      delete next[clipId];
      return next;
    });

    if (activeCommentClipId === clipId) {
      setActiveCommentClipId(null);
    }

    setClips((prev) => {
      const next = prev.filter((c) => c.id !== clipId);
      const safeNext = next.length > 0 ? next : STARTER_CLIPS;
      writeClips(safeNext);
      setActiveIndex((idx) => Math.max(0, Math.min(idx, safeNext.length - 1)));
      return safeNext;
    });

    onToast?.(copy.deleted);
  };

  const handleToggleLike = (clipId: string, event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setClips((prev) => {
      const next = toggleClipLike(prev, clipId);
      writeClips(next);
      return next;
    });
  };

  const handleAddComment = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeCommentClipId) return;
    const text = commentDraft.trim();
    if (!text) return;

    setClips((prev) => {
      const next = addClipComment(prev, activeCommentClipId, {
        id: `cc-${Date.now()}`,
        author: displayName,
        text,
        timestamp: formatShortClock(),
      });
      writeClips(next);
      return next;
    });
    setCommentDraft('');
  };

  const handleShareClip = async (
    clip: ClipMetadata,
    event: React.MouseEvent<HTMLButtonElement>,
  ) => {
    event.stopPropagation();
    const outcome = await shareOrCopyLink({
      title: `Mstar · ${clip.title}`,
      text: `${clip.title} — Mstar Clips`,
      url: MSTAR_SHARE_URL,
    });
    if (outcome === 'copied') {
      onToast?.(copy.copied);
    }
  };

  const scrollByStep = (delta: number) => {
    const container = feedRef.current;
    if (!container) return;
    const nextIdx = Math.max(0, Math.min(clips.length - 1, activeIndex + delta));
    setActiveIndex(nextIdx);
    container.scrollTo({
      top: nextIdx * container.clientHeight,
      behavior: 'smooth',
    });
  };

  const handleFeedScroll = () => {
    const container = feedRef.current;
    if (!container || container.clientHeight === 0) return;
    const idx = Math.round(container.scrollTop / container.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < clips.length) {
      setActiveIndex(idx);
    }
  };

  const activeCommentClip = clips.find((c) => c.id === activeCommentClipId) ?? null;

  return (
    <div
      data-testid="clips-screen"
      className="relative h-[calc(100dvh-58px-env(safe-area-inset-bottom))] md:h-dvh w-full bg-[#060A14] overflow-hidden"
    >
      {/* Always-mounted safe Android PWA file input at root of ClipsScreen (sr-only, never display:none) */}
      <input
        id="clip-file-input"
        type="file"
        accept={VIDEO_FILE_ACCEPT}
        onChange={(event) => {
          void handleClipFileChange(event);
        }}
        className="sr-only"
        aria-label={copy.upload}
        data-testid="clip-file-input"
      />

      {/* Single Upload Clip button top-right only with safe top padding (no Mstar top bar overlap) */}
      <div className="pointer-events-none fixed md:absolute top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 z-20 flex items-center justify-end max-w-md mx-auto">
        <label
          htmlFor="clip-file-input"
          data-testid="upload-clip-label"
          className="pointer-events-auto min-h-[38px] px-3.5 rounded-full bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" strokeWidth={2.4} />
          <span>{copy.upload}</span>
        </label>
      </div>

      {/* Desktop quick Up/Down navigation arrows */}
      <div className="hidden md:flex flex-col gap-2 absolute right-6 top-1/2 -translate-y-1/2 z-20">
        <button
          type="button"
          onClick={() => scrollByStep(-1)}
          disabled={activeIndex === 0}
          aria-label={copy.prev}
          className="w-10 h-10 rounded-full bg-[#141F36]/85 hover:bg-[#1A2742] disabled:opacity-35 border border-white/12 text-[#F4F1EA] flex items-center justify-center cursor-pointer"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => scrollByStep(1)}
          disabled={activeIndex >= clips.length - 1}
          aria-label={copy.next}
          className="w-10 h-10 rounded-full bg-[#141F36]/85 hover:bg-[#1A2742] disabled:opacity-35 border border-white/12 text-[#F4F1EA] flex items-center justify-center cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      {/* Vertical full-screen snap feed (swipe up/down) */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        data-testid="clips-feed"
        className="h-full w-full overflow-y-auto snap-y snap-mandatory mstar-scroll [overflow-anchor:none]"
      >
        {clips.map((clip, idx) => {
          const videoUrl = videoUrls[clip.id];
          const isVisible = idx === activeIndex;
          const isPaused = Boolean(pausedById[clip.id]);
          const hasNoAudio = Boolean(noAudioById[clip.id]);
          const hasVideoError = Boolean(errorById[clip.id]);
          const speakerOn = videoUrl
            ? Boolean(domUnmutedById[clip.id])
            : isSoundActive;

          return (
            <article
              key={clip.id}
              ref={(el) => {
                slideRefs.current[clip.id] = el;
              }}
              data-clip-id={clip.id}
              data-testid="clip-slide"
              onClick={() => {
                if (videoUrl) handleClipSurfaceTap(clip.id);
              }}
              className="relative h-full w-full snap-start snap-always flex items-center justify-center bg-[#060A14] overflow-hidden"
            >
              <div className="relative h-full w-full max-w-md mx-auto overflow-hidden bg-[#0B1221]">
                {videoUrl ? (
                  <>
                    <video
                      ref={(el) => {
                        videoRefs.current[clip.id] = el;
                        if (el) {
                          const wantSound =
                            isVisible && soundPrefRef.current && audioUnlockedRef.current;
                          el.volume = 1;
                          el.muted = !wantSound;
                        }
                      }}
                      src={videoUrl}
                      playsInline
                      loop
                      autoPlay={isVisible}
                      onLoadedData={() => {
                        setErrorById((prev) =>
                          prev[clip.id] === false ? prev : { ...prev, [clip.id]: false },
                        );
                      }}
                      onLoadedMetadata={(e) => checkClipAudioTrack(clip.id, e.currentTarget)}
                      onTimeUpdate={(e) => checkClipAudioTrack(clip.id, e.currentTarget)}
                      onError={() => {
                        setErrorById((prev) =>
                          prev[clip.id] === true ? prev : { ...prev, [clip.id]: true },
                        );
                      }}
                      onVolumeChange={(e) => {
                        const unmuted = !e.currentTarget.muted && e.currentTarget.volume > 0;
                        setDomUnmutedById((prev) =>
                          prev[clip.id] === unmuted ? prev : { ...prev, [clip.id]: unmuted },
                        );
                      }}
                      aria-label={isPaused ? copy.play : copy.pause}
                      className="h-full w-full object-cover bg-[#060A14] cursor-pointer"
                      data-testid="clip-video-element"
                    />

                    {/* Subtle sound hint only before first tap when sound pref is ON */}
                    {isVisible && !speakerOn && soundPrefOn && !hasNoAudio && !hasVideoError && (
                      <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full bg-[#0B1221]/80 border border-[#F2C15A]/40 text-xs font-medium text-[#F4F1EA] flex items-center gap-1.5 shadow-lg whitespace-nowrap">
                        <VolumeX className="w-3.5 h-3.5 text-[#F2C15A]" />
                        <span>{copy.tapForSound}</span>
                      </div>
                    )}

                    {/* Swahili error only when the video element fires a real error event */}
                    {isVisible && hasVideoError && (
                      <div
                        role="alert"
                        data-testid="clip-error-notice"
                        className="pointer-events-none absolute top-16 inset-x-4 z-10 rounded-xl bg-[#0B1221]/92 border border-[#F7B267]/45 px-3 py-2 text-xs text-[#F7B267] text-center shadow-lg"
                      >
                        {UNPLAYABLE_MOVIE_MESSAGE_SW}
                      </div>
                    )}

                    {/* Swahili warning when browser cannot play this file's audio track */}
                    {isVisible && hasNoAudio && !hasVideoError && (
                      <div
                        role="status"
                        data-testid="clip-no-audio-notice"
                        className="pointer-events-none absolute top-16 inset-x-4 z-10 rounded-xl bg-[#0B1221]/90 border border-[#F2C15A]/45 px-3 py-2 text-xs text-[#F2C15A] text-center shadow-lg"
                      >
                        {NO_AUDIO_NOTICE_SW}
                      </div>
                    )}

                    {/* Centered play icon badge when user paused via tap */}
                    {isPaused && (
                      <div
                        data-testid="clip-paused-indicator"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
                      >
                        <span className="w-16 h-16 rounded-full bg-[#0B1221]/70 border border-white/20 flex items-center justify-center shadow-xl">
                          <Play className="w-7 h-7 text-[#F2C15A] ml-1" fill="#F2C15A" />
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <img
                    src={clip.posterUrl}
                    alt={clip.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover mstar-cinema-pan opacity-90"
                  />
                )}

                <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#060A14]/92 via-[#060A14]/45 to-transparent pointer-events-none" />

                {/* Clip author & 1-line ellipsis title (hides hash filenames, never overlaps bottom nav or buttons) */}
                <div className="absolute bottom-6 left-4 right-20 z-10 pointer-events-none overflow-hidden">
                  <p className="text-[11px] font-medium text-[#F2C15A] truncate">@{clip.author}</p>
                  <h2
                    data-testid="clip-title"
                    className="text-sm font-medium text-[#F4F1EA] leading-snug truncate"
                  >
                    {formatClipDisplayTitle(clip.title, clip.author)}
                  </h2>
                </div>

                {/* Right-side Reels action rail */}
                <div className="absolute right-3 bottom-6 z-10 flex flex-col items-center gap-3.5">
                  <button
                    type="button"
                    onClick={(event) => handleToggleSound(clip.id, event)}
                    aria-label={speakerOn ? copy.soundOff : copy.soundOn}
                    aria-pressed={speakerOn}
                    data-testid={`clip-sound-toggle-${clip.id}`}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span
                      className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
                        speakerOn
                          ? 'bg-[#F2C15A]/20 border-[#F2C15A]/60 text-[#F2C15A]'
                          : 'bg-[#0B1221]/75 border-white/12 text-[#F4F1EA]'
                      }`}
                    >
                      {speakerOn ? (
                        <Volume2 className="w-4 h-4" />
                      ) : (
                        <VolumeX className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(event) => handleToggleLike(clip.id, event)}
                    aria-label={copy.like}
                    aria-pressed={clip.likedByMe}
                    data-testid={`clip-like-${clip.id}`}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#0B1221]/75 border border-white/12 flex items-center justify-center">
                      <Heart
                        className={`w-4 h-4 ${clip.likedByMe ? 'text-[#F2C15A]' : 'text-[#F4F1EA]'}`}
                        fill={clip.likedByMe ? '#F2C15A' : 'none'}
                      />
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums">{clip.likes}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setActiveCommentClipId(clip.id);
                    }}
                    aria-label={copy.comments}
                    data-testid={`clip-comment-${clip.id}`}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#0B1221]/75 border border-white/12 flex items-center justify-center">
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums">
                      {clip.comments.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(event) => {
                      void handleShareClip(clip, event);
                    }}
                    aria-label={copy.share}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="w-10 h-10 rounded-full bg-[#0B1221]/75 border border-white/12 flex items-center justify-center">
                      <Share2 className="w-4 h-4" />
                    </span>
                  </button>

                  {clip.isUploaded && (
                    <button
                      type="button"
                      onClick={(event) => {
                        void handleDeleteClip(clip.id, event);
                      }}
                      aria-label={copy.delete}
                      data-testid={`clip-delete-${clip.id}`}
                      className="flex flex-col items-center gap-1 text-[#F4F1EA] hover:text-red-300 cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-full bg-[#0B1221]/75 border border-white/12 hover:border-red-400/50 flex items-center justify-center transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Comments Drawer */}
      {activeCommentClip && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[#060A14]/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={copy.comments}
          data-testid="clip-comments-sheet"
          onClick={() => setActiveCommentClipId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#141F36] border border-white/12 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[65dvh] flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#F4F1EA]">
                {copy.comments} ({activeCommentClip.comments.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveCommentClipId(null)}
                aria-label={copy.close}
                className="w-8 h-8 rounded-full bg-white/8 text-[#F4F1EA] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 mstar-scroll">
              {activeCommentClip.comments.length === 0 ? (
                <p className="text-xs text-[#9AA8C4] py-6 text-center">{copy.noComments}</p>
              ) : (
                activeCommentClip.comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#0B1221]/85 border border-white/8 px-3 py-2"
                  >
                    <div className="text-[11px] text-[#9AA8C4]">
                      <span className="font-semibold text-[#F4F1EA]">{c.author}</span> · {c.timestamp}
                    </div>
                    <p className="text-sm text-[#E5E2DA] mt-0.5 break-words">{c.text}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="flex items-center gap-2">
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder={copy.commentPlaceholder}
                maxLength={200}
                data-testid="clip-comment-input"
                className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
              />
              <button
                type="submit"
                aria-label={copy.send}
                data-testid="clip-comment-submit"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
