import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CloudMoon,
  Film,
  Heart,
  Moon,
  Play,
  Share2,
  Smile,
  User,
  Users,
} from 'lucide-react';
import { MOODS, MOVIES } from '../shared/mstarData.ts';
import { validateDisplayName } from '../shared/mstarLogic.ts';
import type { Language, MoodDef, MoodId } from '../shared/types.ts';
import {
  formatResumeTime,
  getResumeProgressPct,
  type ContinueWatchingEntry,
} from '../utils/continueWatching.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface HomeScreenProps {
  lang: Language;
  displayName: string;
  continueWatching: ContinueWatchingEntry | null;
  onSaveName: (name: string) => void;
  onOpenMoodRoom: (moodId: MoodId, movieId?: string) => void;
  onContinueWatching: (entry: ContinueWatchingEntry) => void;
  onShareApp: () => void;
}

const HOME_COPY = {
  sw: {
    vyumbaTitle: 'Vyumba',
    movieTitle: 'Movie',
    profileTitle: 'Profile',
    enter: 'Ingia',
    continueTitle: 'Endelea kutazama',
    continueBtn: 'Endelea',
    localFileHint: 'Faili la kifaa',
    watch: 'Tazama',
    nameLabel: 'Jina lako',
    namePlaceholder: 'Andika jina lako',
    edit: 'Hariri',
    save: 'Hifadhi',
    nameError: 'Andika jina lako kwanza.',
    shareApp: 'Shiriki Mstar',
    peopleCount: 'watu 5',
  },
  en: {
    vyumbaTitle: 'Rooms',
    movieTitle: 'Movie',
    profileTitle: 'Profile',
    enter: 'Join',
    continueTitle: 'Continue watching',
    continueBtn: 'Resume',
    localFileHint: 'Device file',
    watch: 'Watch',
    nameLabel: 'Your name',
    namePlaceholder: 'Enter your name',
    edit: 'Edit',
    save: 'Save',
    nameError: 'Enter your name first.',
    shareApp: 'Share Mstar',
    peopleCount: '5 people',
  },
} as const;

function MoodIcon({ name }: { name: MoodDef['iconName'] }) {
  switch (name) {
    case 'heart':
      return <Heart className="w-5 h-5 text-[#F2C15A]" strokeWidth={1.8} />;
    case 'cloudMoon':
      return <CloudMoon className="w-5 h-5 text-[#98B4E8]" strokeWidth={1.8} />;
    case 'moon':
      return <Moon className="w-5 h-5 text-[#B4A9E6]" strokeWidth={1.8} />;
    case 'smile':
      return <Smile className="w-5 h-5 text-[#EEB978]" strokeWidth={1.8} />;
    case 'users':
      return <Users className="w-5 h-5 text-[#88CDC0]" strokeWidth={1.8} />;
  }
}

export function HomeScreen({
  lang,
  displayName,
  continueWatching,
  onSaveName,
  onOpenMoodRoom,
  onContinueWatching,
  onShareApp,
}: HomeScreenProps) {
  const copy = HOME_COPY[lang];
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(displayName);
  const [nameError, setNameError] = useState('');

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateDisplayName(nameDraft);
    if (!res.ok) {
      setNameError(copy.nameError);
      return;
    }
    setNameError('');
    onSaveName(res.value);
    setEditingName(false);
  };

  const progressPct = continueWatching
    ? getResumeProgressPct(continueWatching.positionSec, continueWatching.durationSec)
    : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Section 1: Vyumba */}
        <section
          aria-labelledby="home-section-vyumba"
          data-testid="home-section-vyumba"
          className="lg:col-span-7 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h1
              id="home-section-vyumba"
              className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F1EA]"
            >
              {copy.vyumbaTitle}
            </h1>
            <span className="text-xs text-[#9AA8C4]">{copy.peopleCount}</span>
          </div>

          <div className="flex flex-col gap-2.5">
            {MOODS.map((mood) => (
              <button
                key={mood.id}
                type="button"
                onClick={() => onOpenMoodRoom(mood.id)}
                data-testid={`room-card-${mood.id}`}
                className="group w-full min-h-[68px] px-4 py-3.5 rounded-2xl bg-[#141F36] hover:bg-[#1A2742] border border-white/8 hover:border-[#F2C15A]/50 flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C15A] cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{ backgroundColor: mood.accentTint }}
                  >
                    <MoodIcon name={mood.iconName} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-base font-semibold text-[#F4F1EA] truncate">
                      {mood.roomTitle[lang]}
                    </span>
                    <span className="block text-xs text-[#9AA8C4] truncate">
                      {mood.label[lang]}
                    </span>
                  </div>
                </div>

                <span className="flex items-center gap-1 text-xs font-semibold text-[#F2C15A] whitespace-nowrap shrink-0">
                  <span>{copy.enter}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Right column: Movie & Profile */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Section 2: Movie */}
          <section
            aria-labelledby="home-section-movie"
            data-testid="home-section-movie"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center gap-2 px-1">
              <Film className="w-4 h-4 text-[#F2C15A]" />
              <h2
                id="home-section-movie"
                className="font-display text-xl sm:text-2xl font-semibold text-[#F4F1EA]"
              >
                {copy.movieTitle}
              </h2>
            </div>

            {continueWatching && (
              <button
                type="button"
                onClick={() => onContinueWatching(continueWatching)}
                data-testid="continue-watching-card"
                className="w-full p-4 rounded-2xl bg-[#141F36] hover:bg-[#1A2742] border border-[#F2C15A]/35 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="block text-[11px] font-semibold text-[#F2C15A]">
                      {copy.continueTitle}
                    </span>
                    <span
                      data-testid="continue-watching-title"
                      className="block text-sm sm:text-base font-semibold text-[#F4F1EA] truncate mt-0.5"
                    >
                      {continueWatching.title}
                    </span>
                    <span
                      data-testid="continue-watching-time"
                      className="block text-xs text-[#9AA8C4] mt-0.5 tabular-nums"
                    >
                      {continueWatching.isLocalFile ? `${copy.localFileHint} · ` : ''}
                      {formatResumeTime(continueWatching.positionSec)}
                      {continueWatching.durationSec > 0
                        ? ` / ${formatResumeTime(continueWatching.durationSec)}`
                        : ''}
                    </span>
                  </div>
                  <span className="min-h-[38px] px-3 rounded-xl bg-[#F2C15A] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <Play className="w-3.5 h-3.5" fill="currentColor" />
                    <span>{copy.continueBtn}</span>
                  </span>
                </div>
                {continueWatching.durationSec > 0 && (
                  <div className="mt-3 h-1.5 w-full rounded-full bg-[#0B1221] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#F2C15A]"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}
              </button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {MOVIES.map((movie) => {
                const targetMood =
                  MOODS.find((m) => m.defaultMovieId === movie.id)?.id ?? 'lonely';
                return (
                  <button
                    key={movie.id}
                    type="button"
                    onClick={() => onOpenMoodRoom(targetMood, movie.id)}
                    className="group relative overflow-hidden rounded-2xl border border-white/8 hover:border-[#F2C15A]/45 bg-[#141F36] text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#0B1221]">
                      <img
                        src={movie.imageUrl}
                        alt={movie.title[lang]}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F4F1EA] truncate">
                        {movie.title[lang]}
                      </span>
                      <Play className="w-3 h-3 text-[#F2C15A] shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 3: Profile */}
          <section
            aria-labelledby="home-section-profile"
            data-testid="home-section-profile"
            className="flex flex-col gap-3"
          >
            <div className="flex items-center gap-2 px-1">
              <User className="w-4 h-4 text-[#F2C15A]" />
              <h2
                id="home-section-profile"
                className="font-display text-xl sm:text-2xl font-semibold text-[#F4F1EA]"
              >
                {copy.profileTitle}
              </h2>
            </div>

            <div className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-4">
              {!editingName ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="block text-xs text-[#9AA8C4]">{copy.nameLabel}</span>
                    <span
                      data-testid="profile-username"
                      className="block text-base font-semibold text-[#F4F1EA] truncate mt-0.5"
                    >
                      {displayName}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="profile-edit-name-button"
                    onClick={() => {
                      setNameDraft(displayName);
                      setNameError('');
                      setEditingName(true);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-[#F4F1EA] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {copy.edit}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleNameSubmit} className="flex flex-col gap-2">
                  <label htmlFor="mstar-profile-name-input" className="text-xs text-[#9AA8C4]">
                    {copy.nameLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="mstar-profile-name-input"
                      data-testid="profile-name-input"
                      type="text"
                      value={nameDraft}
                      onChange={(e) => {
                        setNameDraft(e.target.value);
                        if (nameError) setNameError('');
                      }}
                      placeholder={copy.namePlaceholder}
                      maxLength={28}
                      autoFocus
                      className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl bg-[#0B1221] border border-white/15 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="profile-save-name-button"
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-xs font-semibold text-[#0B1221] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{copy.save}</span>
                    </button>
                  </div>
                  {nameError && (
                    <p className="text-xs text-[#F7B267]" role="alert">
                      {nameError}
                    </p>
                  )}
                </form>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-white/8">
                <PWAInstallButton lang={lang} className="flex-1 min-w-[140px]" />
                <button
                  type="button"
                  onClick={onShareApp}
                  data-testid="share-mstar-button"
                  className="flex-1 min-w-[140px] min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-sm font-semibold text-[#F4F1EA] flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
                >
                  <Share2 className="w-4 h-4 text-[#F2C15A]" />
                  <span>{copy.shareApp}</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
