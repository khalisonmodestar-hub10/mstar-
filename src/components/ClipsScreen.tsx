import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Send,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { formatShortClock } from '../shared/mstarLogic.ts';
import type { Language } from '../shared/types.ts';
import {
  addClipComment,
  deriveClipTitle,
  readClips,
  toggleClipLike,
  writeClips,
  type ClipMetadata,
} from '../utils/clipsStorage.ts';
import { MSTAR_SHARE_URL, shareOrCopyLink } from '../utils/share.ts';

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
    uploadedNote: 'Faili limehifadhiwa kwa jina. Chagua tena kucheza baada ya kufunga app.',
    close: 'Funga',
    prev: 'Juu',
    next: 'Chini',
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
    uploadedNote: 'Clip name saved. Re-select the video file after reloading to play.',
    close: 'Close',
    prev: 'Previous',
    next: 'Next',
  },
} as const;

export function ClipsScreen({ lang, displayName, onToast }: ClipsScreenProps) {
  const copy = COPY[lang];
  const [clips, setClips] = useState<ClipMetadata[]>(() => readClips());
  const [sessionUrls, setSessionUrls] = useState<Record<string, string>>({});
  const [activeCommentClipId, setActiveCommentClipId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current = [];
    };
  }, []);

  const handleClipFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      input.value = '';
      return;
    }

    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    input.value = '';

    const newClip: ClipMetadata = {
      id: `clip-${Date.now()}`,
      title: deriveClipTitle(file.name),
      author: displayName,
      isUploaded: true,
      likes: 0,
      likedByMe: false,
      comments: [],
      createdAt: Date.now(),
    };

    setSessionUrls((prev) => ({ ...prev, [newClip.id]: url }));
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

  const handleToggleLike = (clipId: string) => {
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

  const handleShareClip = async (clip: ClipMetadata) => {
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
      className="relative h-[calc(100dvh-110px)] md:h-[calc(100dvh-60px)] w-full bg-[#060A14] overflow-hidden"
    >
      {/* Always-mounted safe Android PWA file input at root of ClipsScreen (sr-only, never display:none) */}
      <input
        id="clip-file-input"
        type="file"
        accept="video/*,.mp4,.mkv,.mov,.webm"
        onChange={handleClipFileChange}
        className="sr-only"
        aria-label={copy.upload}
        data-testid="clip-file-input"
      />

      {/* Top Overlay: Title + native Upload Clip label */}
      <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 max-w-md mx-auto">
        <span className="font-display text-lg font-semibold text-[#F4F1EA] drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          {copy.title}
        </span>

        <label
          htmlFor="clip-file-input"
          data-testid="upload-clip-label"
          className="min-h-[40px] px-3.5 rounded-full bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap shrink-0"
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
        className="h-full w-full overflow-y-auto snap-y snap-mandatory mstar-scroll"
      >
        {clips.map((clip) => {
          const videoUrl = sessionUrls[clip.id];
          return (
            <article
              key={clip.id}
              data-testid="clip-slide"
              className="relative h-full w-full snap-start snap-always flex items-center justify-center bg-[#060A14]"
            >
              <div className="relative h-full w-full max-w-md mx-auto overflow-hidden bg-[#0B1221]">
                {videoUrl ? (
                  <video
                    src={videoUrl}
                    controls
                    playsInline
                    loop
                    autoPlay
                    muted
                    className="h-full w-full object-cover bg-[#060A14]"
                    data-testid="clip-video-element"
                  />
                ) : clip.posterUrl ? (
                  <img
                    src={clip.posterUrl}
                    alt={clip.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover mstar-cinema-pan opacity-90"
                  />
                ) : (
                  <div className="h-full w-full bg-[#101A30] flex flex-col items-center justify-center p-6 text-center gap-3">
                    <p className="font-display text-xl font-semibold text-[#F4F1EA]">
                      {clip.title}
                    </p>
                    <p className="text-xs text-[#9AA8C4] max-w-xs">{copy.uploadedNote}</p>
                    <label
                      htmlFor="clip-file-input"
                      className="min-h-[40px] px-4 rounded-xl bg-[#F2C15A] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{copy.upload}</span>
                    </label>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#060A14]/92 via-[#060A14]/45 to-transparent pointer-events-none" />

                {/* Clip title & author */}
                <div className="absolute bottom-5 left-4 right-20 z-10">
                  <p className="text-xs font-medium text-[#F2C15A]">@{clip.author}</p>
                  <h2 className="font-display text-lg font-semibold text-[#F4F1EA] leading-snug">
                    {clip.title}
                  </h2>
                </div>

                {/* Right-side Reels action rail */}
                <div className="absolute right-3 bottom-6 z-10 flex flex-col items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(clip.id)}
                    aria-label={copy.like}
                    aria-pressed={clip.likedByMe}
                    data-testid={`clip-like-${clip.id}`}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#0B1221]/75 border border-white/12 flex items-center justify-center">
                      <Heart
                        className={`w-5 h-5 ${clip.likedByMe ? 'text-[#F2C15A]' : 'text-[#F4F1EA]'}`}
                        fill={clip.likedByMe ? '#F2C15A' : 'none'}
                      />
                    </span>
                    <span className="text-xs font-semibold tabular-nums">{clip.likes}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveCommentClipId(clip.id)}
                    aria-label={copy.comments}
                    data-testid={`clip-comment-${clip.id}`}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#0B1221]/75 border border-white/12 flex items-center justify-center">
                      <MessageCircle className="w-5 h-5" />
                    </span>
                    <span className="text-xs font-semibold tabular-nums">
                      {clip.comments.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void handleShareClip(clip);
                    }}
                    aria-label={copy.share}
                    className="flex flex-col items-center gap-1 text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#0B1221]/75 border border-white/12 flex items-center justify-center">
                      <Share2 className="w-5 h-5" />
                    </span>
                  </button>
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
