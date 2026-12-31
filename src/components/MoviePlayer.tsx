import { useEffect, useRef, useState } from 'react';
import { Film, FolderOpen, Link2, Plus, X } from 'lucide-react';
import { UI_COPY } from '../shared/mstarData.ts';
import type { Language, MovieDef } from '../shared/types.ts';
import { deriveTitleFromFilename, parseVideoLink } from '../utils/videoSource.ts';

interface MoviePlayerProps {
  movie: MovieDef;
  lang: Language;
  isPremium: boolean;
  onOpenPicker: () => void;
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

export function MoviePlayer({ movie, lang, onOpenPicker }: MoviePlayerProps) {
  const copy = UI_COPY[lang];
  const pCopy = PLAYER_COPY[lang];

  const [media, setMedia] = useState<ActiveMedia>({ kind: 'default' });
  const [menuOpen, setMenuOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkDraft, setLinkDraft] = useState('');
  const [linkError, setLinkError] = useState('');
  const [videoError, setVideoError] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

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
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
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

  // Reset playback error and attempt play when switching to a custom direct/file source
  useEffect(() => {
    setVideoError(false);
    if ((media.kind === 'file' || media.kind === 'direct') && videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch(() => {
        // Browser may require manual play tap inside the native controls
      });
    }
  }, [media]);

  const handleChooseFile = () => {
    setMenuOpen(false);
    setLinkOpen(false);
    setLinkError('');
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    revokeObjectUrl();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setVideoError(false);
    setMedia({
      kind: 'file',
      src: url,
      title: deriveTitleFromFilename(file.name),
    });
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
      setLinkError(result.error === 'empty' ? pCopy.linkEmpty : pCopy.linkInvalid);
      return;
    }

    revokeObjectUrl();
    setLinkError('');
    setVideoError(false);
    setLinkOpen(false);
    setLinkDraft('');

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
      {/* Hidden device video file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label={pCopy.chooseFile}
        data-testid="movie-file-input"
      />

      {/* Compact Top Bar showing active title, room movie picker, and round "+" button */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 border-b border-white/8 bg-[#101A30] rounded-t-2xl">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-sm sm:text-base font-semibold text-[#F4F1EA] leading-tight truncate">
            {activeTitle}
          </h2>
          <p className="text-[11px] text-[#9AA8C4] truncate mt-0.5">
            {activeTag}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {media.kind !== 'default' && (
            <button
              type="button"
              onClick={handleResetMedia}
              aria-label={pCopy.resetVideo}
              title={pCopy.resetVideo}
              className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/16 border border-white/12 text-[#C4CEE0] hover:text-[#F4F1EA] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenPicker}
            aria-label={copy.movieChoose}
            title={copy.movieChoose}
            className="min-h-[36px] px-2.5 sm:px-3 rounded-xl bg-[#0B1221]/85 hover:bg-[#1A2742] border border-white/12 text-xs font-medium text-[#F4F1EA] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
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
              className="w-9 h-9 rounded-full bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] flex items-center justify-center transition-transform active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1EA]"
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
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleChooseFile}
                  className="w-full min-h-[44px] px-3 rounded-xl hover:bg-[#1A2742] text-left text-sm font-medium text-[#F4F1EA] flex items-center gap-2.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
                >
                  <FolderOpen className="w-4 h-4 text-[#F2C15A] shrink-0" />
                  <span className="truncate">{pCopy.chooseFile}</span>
                </button>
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

      {/* Real Video / YouTube Playback Surface */}
      <div className="relative aspect-[16/9] lg:max-h-[340px] w-full bg-[#060A14] overflow-hidden rounded-b-2xl">
        {media.kind === 'youtube' ? (
          <iframe
            key={media.src}
            src={media.src}
            title={media.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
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
            onError={() => {
              if (media.kind !== 'default') {
                setVideoError(true);
              }
            }}
            onLoadedData={() => setVideoError(false)}
            className="w-full h-full object-contain bg-[#060A14]"
            data-testid="movie-video-element"
          />
        )}

        {videoError && media.kind !== 'youtube' && (
          <div
            role="alert"
            className="absolute inset-x-3 top-3 rounded-xl bg-[#0B1221]/92 border border-[#F7B267]/40 px-3.5 py-2.5 text-xs text-[#F7B267] backdrop-blur-sm"
          >
            {pCopy.playbackError}
          </div>
        )}
      </div>
    </section>
  );
}
