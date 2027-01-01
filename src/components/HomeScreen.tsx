import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CloudMoon,
  Film,
  Globe,
  Heart,
  Lock,
  Moon,
  Play,
  Plus,
  Share2,
  Smile,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import {
  getCoverOption,
  isValidSixDigitCode,
  type UserRoom,
} from '../services/roomsService.ts';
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
  userRooms: UserRoom[];
  continueWatching: ContinueWatchingEntry | null;
  onSaveName: (name: string) => void;
  onOpenMoodRoom: (moodId: MoodId, movieId?: string) => void;
  onOpenCreateRoom: () => void;
  onOpenUserRoom: (room: UserRoom) => void;
  onJoinByCode: (code: string) => Promise<boolean>;
  onShareUserRoom: (room: UserRoom) => void;
  onDeleteUserRoom: (roomId: string) => void;
  onContinueWatching: (entry: ContinueWatchingEntry) => void;
  onShareApp: () => void;
  onOpenAdmin?: () => void;
}

const HOME_COPY = {
  sw: {
    vyumbaTitle: 'Vyumba',
    myRoomsTitle: 'Vyumba Vyangu',
    createRoomBtn: 'Tengeneza Chumba',
    joinCodeLabel: 'Jiunge kwa Code',
    joinCodePlaceholder: '123456',
    joinBtn: 'Jiunge',
    joinCodeInvalid: 'Weka code ya tarakimu 6.',
    joinCodeNotFound: 'Code haikupatikana.',
    open: 'Fungua',
    share: 'Shiriki',
    del: 'Futa',
    publicTag: 'Wazi',
    privateTag: 'Binafsi',
    movieTitle: 'Movie',
    profileTitle: 'Profile',
    enter: 'Ingia',
    continueTitle: 'Endelea kutazama',
    continueBtn: 'Endelea',
    localFileHint: 'Faili la kifaa',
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
    myRoomsTitle: 'My Rooms',
    createRoomBtn: 'Create Room',
    joinCodeLabel: 'Join by Code',
    joinCodePlaceholder: '123456',
    joinBtn: 'Join',
    joinCodeInvalid: 'Enter a 6-digit code.',
    joinCodeNotFound: 'Code not found.',
    open: 'Open',
    share: 'Share',
    del: 'Delete',
    publicTag: 'Public',
    privateTag: 'Private',
    movieTitle: 'Movie',
    profileTitle: 'Profile',
    enter: 'Join',
    continueTitle: 'Continue watching',
    continueBtn: 'Resume',
    localFileHint: 'Device file',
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
  userRooms,
  continueWatching,
  onSaveName,
  onOpenMoodRoom,
  onOpenCreateRoom,
  onOpenUserRoom,
  onJoinByCode,
  onShareUserRoom,
  onDeleteUserRoom,
  onContinueWatching,
  onShareApp,
  onOpenAdmin,
}: HomeScreenProps) {
  const copy = HOME_COPY[lang];
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(displayName);
  const [nameError, setNameError] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');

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

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '').slice(0, 6);
    if (!isValidSixDigitCode(cleaned)) {
      setJoinError(copy.joinCodeInvalid);
      return;
    }
    setJoinError('');
    const ok = await onJoinByCode(cleaned);
    if (ok) {
      setJoinCode('');
    } else {
      setJoinError(copy.joinCodeNotFound);
    }
  };

  const progressPct = continueWatching
    ? getResumeProgressPct(continueWatching.positionSec, continueWatching.durationSec)
    : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Section 1: Vyumba (+ Tengeneza Chumba, Jiunge kwa Code, Vyumba Vyangu) */}
        <section
          aria-labelledby="home-section-vyumba"
          data-testid="home-section-vyumba"
          className="lg:col-span-7 flex flex-col gap-3.5"
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <h1
              id="home-section-vyumba"
              className="font-display text-2xl sm:text-3xl font-semibold text-[#F4F1EA]"
            >
              {copy.vyumbaTitle}
            </h1>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              data-testid="create-room-open-button"
              className="min-h-[38px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" strokeWidth={2.4} />
              <span>{copy.createRoomBtn}</span>
            </button>
          </div>

          {/* Join private room by 6-digit code */}
          <form
            onSubmit={handleJoinSubmit}
            className="rounded-2xl bg-[#141F36] border border-white/8 p-3 flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-2">
              <label
                htmlFor="join-room-code-input"
                className="text-xs font-medium text-[#C4CEE0] whitespace-nowrap shrink-0"
              >
                {copy.joinCodeLabel}
              </label>
              <input
                id="join-room-code-input"
                data-testid="join-code-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (joinError) setJoinError('');
                }}
                placeholder={copy.joinCodePlaceholder}
                className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm font-mono tracking-widest text-[#F4F1EA] placeholder:text-[#9AA8C4]/60 focus:outline-none"
              />
              <button
                type="submit"
                data-testid="join-code-submit"
                className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-semibold text-[#F4F1EA] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {copy.joinBtn}
              </button>
            </div>
            {joinError && (
              <p className="text-xs text-[#F7B267] px-1" role="alert">
                {joinError}
              </p>
            )}
          </form>

          {/* Vyumba Vyangu (user-created rooms) */}
          {userRooms.length > 0 && (
            <div
              data-testid="my-rooms-section"
              className="flex flex-col gap-2"
            >
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F2C15A] px-1">
                {copy.myRoomsTitle}
              </h2>
              {userRooms.map((room) => {
                const cover = getCoverOption(room.coverColor);
                return (
                  <div
                    key={room.id}
                    data-testid={`user-room-card-${room.id}`}
                    className="rounded-2xl border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{ background: cover.gradient }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cover.hex }}
                          aria-hidden="true"
                        />
                        <span className="text-sm sm:text-base font-semibold text-[#F4F1EA] truncate">
                          {room.name}
                        </span>
                      </div>
                      {room.description && (
                        <p className="text-xs text-[#E5E2DA]/80 truncate mt-0.5">
                          {room.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#E5E2DA]/85">
                        <span className="inline-flex items-center gap-1">
                          {room.privacy === 'private' ? (
                            <Lock className="w-3 h-3 text-[#F2C15A]" />
                          ) : (
                            <Globe className="w-3 h-3 text-[#F2C15A]" />
                          )}
                          {room.privacy === 'private' ? copy.privateTag : copy.publicTag}
                        </span>
                        {room.privacy === 'private' && room.inviteCode && (
                          <span className="font-mono font-semibold text-[#F2C15A]">
                            {room.inviteCode}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenUserRoom(room)}
                        data-testid="my-room-open-button"
                        className="min-h-[36px] px-3 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-xs font-semibold cursor-pointer"
                      >
                        {copy.open}
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareUserRoom(room)}
                        aria-label={copy.share}
                        title={copy.share}
                        data-testid="my-room-share-button"
                        className="w-9 h-9 rounded-xl bg-[#0B1221]/65 hover:bg-[#0B1221]/85 border border-white/12 text-[#F4F1EA] flex items-center justify-center cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[#F2C15A]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteUserRoom(room.id)}
                        aria-label={copy.del}
                        title={copy.del}
                        data-testid="my-room-delete-button"
                        className="w-9 h-9 rounded-xl bg-[#0B1221]/65 hover:bg-[#4A1E24] border border-white/12 text-[#F4F1EA] flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#F7B267]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Existing 5 Mood Rooms */}
          <div className="flex flex-col gap-2.5">
            {MOODS.map((mood) => (
              <button
                key={mood.id}
                type="button"
                onClick={() => onOpenMoodRoom(mood.id)}
                data-testid={`room-card-${mood.id}`}
                className="group w-full min-h-[66px] px-4 py-3 rounded-2xl bg-[#141F36] hover:bg-[#1A2742] border border-white/8 hover:border-[#F2C15A]/50 flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C15A] cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                    style={{ backgroundColor: mood.accentTint }}
                  >
                    <MoodIcon name={mood.iconName} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm sm:text-base font-semibold text-[#F4F1EA] truncate">
                      {mood.roomTitle[lang]}
                    </span>
                    <span className="block text-xs text-[#9AA8C4] truncate">
                      {mood.label[lang]} · {copy.peopleCount}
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

              {onOpenAdmin && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    data-testid="profile-admin-link"
                    onClick={onOpenAdmin}
                    className="text-xs font-medium text-[#9AA8C4] hover:text-[#F2C15A] transition-colors cursor-pointer px-1 py-0.5 rounded focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
                  >
                    Admin
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
