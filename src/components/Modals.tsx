import { useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { MOODS, MOVIES, UI_COPY } from '../shared/mstarData.ts';
import { validatePrivateRoomName } from '../shared/mstarLogic.ts';
import type { Language, MoodId } from '../shared/types.ts';
import { GoldStarIcon } from './MstarLogo.tsx';

interface MoviePickerModalProps {
  open: boolean;
  lang: Language;
  currentMovieId: string;
  isPremium: boolean;
  onSelectMovie: (movieId: string) => void;
  onGoPremium: () => void;
  onClose: () => void;
}

export function MoviePickerModal({
  open,
  lang,
  currentMovieId,
  isPremium,
  onSelectMovie,
  onGoPremium,
  onClose,
}: MoviePickerModalProps) {
  const copy = UI_COPY[lang];
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#060A14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movie-picker-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl bg-[#141F36] border border-white/10 p-5 sm:p-6 max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="movie-picker-title"
              className="font-display text-xl font-semibold text-[#F4F1EA]"
            >
              {copy.moviePickerTitle}
            </h2>
            <p className="text-sm text-[#9AA8C4] mt-1">{copy.moviePickerSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="w-10 h-10 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#F4F1EA] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {MOVIES.map((movie) => {
            const active = movie.id === currentMovieId;
            const locked = movie.premiumOnly && !isPremium;

            return (
              <div
                key={movie.id}
                className={`rounded-2xl border overflow-hidden flex flex-col bg-[#0B1221]/80 ${
                  active ? 'border-[#F2C15A]' : 'border-white/10'
                }`}
              >
                <div className="relative aspect-[16/9] bg-[#101A30] overflow-hidden">
                  <img
                    src={movie.imageUrl}
                    alt={movie.title[lang]}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${locked ? 'opacity-60' : ''}`}
                  />
                  {locked && (
                    <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#0B1221]/85 flex items-center justify-center">
                      <Lock className="w-3.5 h-3.5 text-[#F2C15A]" />
                    </div>
                  )}
                </div>
                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F4F1EA]">
                      {movie.title[lang]}
                    </h3>
                    <p className="text-xs text-[#9AA8C4] mt-0.5 line-clamp-2">
                      {movie.synopsis[lang]}
                    </p>
                  </div>
                  <div className="mt-auto pt-2">
                    {locked ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onGoPremium();
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#F2C15A]/15 hover:bg-[#F2C15A]/25 text-xs font-semibold text-[#F2C15A] cursor-pointer transition-colors"
                      >
                        {copy.movieUnlockBtn}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMovie(movie.id);
                          onClose();
                        }}
                        className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#F2C15A] text-[#0B1221]'
                            : 'bg-white/10 hover:bg-white/18 text-[#F4F1EA]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        <span>{active ? copy.movieNowPlaying : copy.movieChoose}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface PrivateRoomModalProps {
  open: boolean;
  lang: Language;
  onCreate: (payload: { name: string; moodId: MoodId; movieId: string }) => void;
  onClose: () => void;
}

export function PrivateRoomModal({ open, lang, onCreate, onClose }: PrivateRoomModalProps) {
  const copy = UI_COPY[lang];
  const [name, setName] = useState('');
  const [moodId, setMoodId] = useState<MoodId>('friends');
  const [movieId, setMovieId] = useState<string>(MOVIES[0].id);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePrivateRoomName(name);
    if (!check.ok) {
      setError(copy.errorRoomName);
      return;
    }
    setError('');
    onCreate({ name: check.value, moodId, movieId });
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#060A14]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="private-room-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#141F36] border border-white/10 p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#F2C15A] mb-1">
              <GoldStarIcon className="w-3.5 h-3.5" />
              <span>{copy.premiumEyebrow}</span>
            </div>
            <h2
              id="private-room-title"
              className="font-display text-xl font-semibold text-[#F4F1EA]"
            >
              {copy.privateModalTitle}
            </h2>
            <p className="text-sm text-[#9AA8C4] mt-1">{copy.privateModalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="w-10 h-10 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#F4F1EA] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="private-room-name" className="block text-xs font-medium text-[#C4CEE0] mb-1.5">
              {copy.privateNameLabel}
            </label>
            <input
              id="private-room-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder={copy.privateNamePlaceholder}
              maxLength={40}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
            />
            {error && (
              <p className="mt-1 text-xs text-[#F7B267]" role="alert">
                {error}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="private-room-mood" className="block text-xs font-medium text-[#C4CEE0] mb-1.5">
              {copy.privateMoodLabel}
            </label>
            <select
              id="private-room-mood"
              value={moodId}
              onChange={(e) => setMoodId(e.target.value as MoodId)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] focus:outline-none"
            >
              {MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label[lang]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="private-room-movie" className="block text-xs font-medium text-[#C4CEE0] mb-1.5">
              {copy.movieChoose}
            </label>
            <select
              id="private-room-movie"
              value={movieId}
              onChange={(e) => setMovieId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] focus:outline-none"
            >
              {MOVIES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title[lang]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-white/8 hover:bg-white/14 text-sm font-medium text-[#F4F1EA] cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-sm font-semibold text-[#0B1221] cursor-pointer"
            >
              {copy.privateCreateBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
