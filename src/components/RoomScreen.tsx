import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Languages, Lock, Send, Users } from 'lucide-react';
import { MOVIES, UI_COPY } from '../shared/mstarData.ts';
import {
  getMessageDisplayText,
  validateChatMessage,
} from '../shared/mstarLogic.ts';
import type {
  ChatMessage,
  ChatTranslationMode,
  Language,
  MoodDef,
  MovieDef,
  RoomMember,
} from '../shared/types.ts';
import { GoldStarBadge, GoldStarIcon } from './MstarLogo.tsx';
import { MoviePlayer } from './MoviePlayer.tsx';

interface RoomScreenProps {
  lang: Language;
  mood: MoodDef;
  isPrivate: boolean;
  privateName?: string;
  privateCode?: string;
  movie: MovieDef;
  members: RoomMember[];
  messages: ChatMessage[];
  currentUserId: string;
  isPremium: boolean;
  translationMode: ChatTranslationMode;
  translatingIds: Record<string, boolean>;
  translationErrors: Record<string, boolean>;
  wsConnected: boolean;
  onChangeTranslationMode: (mode: ChatTranslationMode) => void;
  onSendMessage: (text: string) => void;
  onBack: () => void;
  onOpenMoviePicker: () => void;
  onOpenPremium: () => void;
  onSelectMovieQuick: (movieId: string) => void;
}

export function RoomScreen({
  lang,
  mood,
  isPrivate,
  privateName,
  privateCode,
  movie,
  members,
  messages,
  currentUserId,
  isPremium,
  translationMode,
  translatingIds,
  translationErrors,
  wsConnected,
  onChangeTranslationMode,
  onSendMessage,
  onBack,
  onOpenMoviePicker,
  onOpenPremium,
  onSelectMovieQuick,
}: RoomScreenProps) {
  const copy = UI_COPY[lang];
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateChatMessage(draft);
    if (!check.ok) {
      setDraftError(copy.chatErrorEmpty);
      return;
    }
    setDraftError('');
    onSendMessage(check.value);
    setDraft('');
  };

  const title = isPrivate && privateName ? privateName : mood.roomTitle[lang];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20 lg:pb-10">
      {/* Compact Room Subheader */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#141F36] hover:bg-[#1A2742] border border-white/8 text-[#F4F1EA] flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
            aria-label={copy.roomBack}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm font-medium hidden sm:inline">{copy.roomBack}</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#F4F1EA] truncate leading-tight">
              {title}
            </h1>
            <p className="text-xs text-[#9AA8C4] truncate tabular-nums">
              {mood.label[lang]} <span aria-hidden="true">·</span> {members.length} {copy.roomCapacitySuffix}
              {privateCode ? (
                <>
                  {' '}<span aria-hidden="true">·</span> {copy.privateCodeLabel}:{' '}
                  <span className="text-[#F2C15A] font-medium tracking-wider">{privateCode}</span>
                </>
              ) : null}
              {' '}<span aria-hidden="true">·</span> {wsConnected ? copy.wsLive : copy.wsOffline}
            </p>
          </div>
        </div>
      </div>

      {/* Main Layout: stacked mobile (movie -> 5 people -> chat), 2-column desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Left column: Movie + 5 people + Sponsor note (non-premium) */}
        <div className="contents lg:col-span-6 xl:col-span-7 lg:flex lg:flex-col lg:gap-4">
          <div className="sticky top-0 lg:top-[68px] z-30 bg-[#0B1221] pt-1 pb-2 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:pt-0 lg:pb-0">
            <MoviePlayer
              movie={movie}
              lang={lang}
              isPremium={isPremium}
              onOpenPicker={onOpenMoviePicker}
            />
          </div>

          {/* 5 People in the Room */}
          <section
            aria-label={copy.roomMembersTitle}
            className="rounded-2xl bg-[#141F36] border border-white/8 p-4"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F1EA]">
                <Users className="w-4 h-4 text-[#F2C15A]" />
                <span>{copy.roomMembersTitle}</span>
              </div>
              <span className="text-xs text-[#9AA8C4] tabular-nums">
                {members.length} {copy.roomCapacitySuffix}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2 sm:gap-3" data-testid="room-members">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-col items-center text-center min-w-0"
                >
                  <div
                    className={`relative w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-sm font-semibold text-[#F4F1EA] shrink-0 ${
                      member.isSelf ? 'ring-2 ring-[#F2C15A]' : 'border border-white/10'
                    }`}
                    style={{ backgroundColor: member.avatarTone }}
                  >
                    {member.avatarInitials}
                    {member.isPremium && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#0B1221] border border-[#F2C15A]/60 flex items-center justify-center"
                        title={copy.perkBadgeTitle}
                      >
                        <GoldStarIcon className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <span className="mt-1.5 text-xs font-medium text-[#F4F1EA] truncate w-full">
                    {member.isSelf ? copy.youLabel : member.name}
                  </span>
                  <span className="text-[11px] text-[#9AA8C4] truncate w-full hidden sm:block">
                    {member.city}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Film switcher row on larger screens */}
          <section
            aria-label={copy.moviePickerTitle}
            className="hidden lg:grid grid-cols-4 gap-2.5"
          >
            {MOVIES.map((m) => {
              const active = m.id === movie.id;
              const locked = m.premiumOnly && !isPremium;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (locked) {
                      onOpenPremium();
                    } else {
                      onSelectMovieQuick(m.id);
                    }
                  }}
                  className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                    active
                      ? 'border-[#F2C15A] bg-[#1A2742]'
                      : 'border-white/8 bg-[#141F36] hover:border-white/25'
                  }`}
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#0B1221] relative">
                    <img
                      src={m.imageUrl}
                      alt={m.title[lang]}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                        locked ? 'opacity-55' : ''
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/85 via-transparent to-transparent" />
                    {locked && (
                      <Lock className="absolute top-2 right-2 w-3.5 h-3.5 text-[#F2C15A]" />
                    )}
                  </div>
                  <div className="p-2">
                    <span className="block text-xs font-medium text-[#F4F1EA] truncate">
                      {m.title[lang]}
                    </span>
                    <span className="block text-[11px] text-[#9AA8C4] truncate">
                      {locked
                        ? copy.movieLockedLabel
                        : active
                          ? copy.movieNowPlaying
                          : m.premiumOnly && isPremium
                            ? copy.movieUnlocked
                            : copy.movieIncluded}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Gentle Sponsor Banner (removed when user has Mstar Premium) */}
          {!isPremium && (
            <aside
              aria-label={copy.adTitle}
              data-testid="room-ad-banner"
              className="rounded-2xl bg-[#101A30] border border-[#F2C15A]/20 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#F2C15A]">{copy.adTitle}</p>
                <p className="text-xs sm:text-sm text-[#C4CEE0] mt-0.5 leading-snug">
                  {copy.adBody}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPremium}
                className="min-h-[40px] px-4 rounded-xl bg-[#F2C15A]/15 hover:bg-[#F2C15A]/25 text-xs font-semibold text-[#F2C15A] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {copy.adCta}
              </button>
            </aside>
          )}
        </div>

        {/* Right column: Live Chat + Auto-translation toggle */}
        <section
          aria-label={copy.chatTitle}
          className="lg:col-span-6 xl:col-span-5 rounded-2xl bg-[#141F36] border border-white/8 flex flex-col h-[500px] sm:h-[540px] lg:h-[calc(100dvh-160px)] lg:min-h-[560px] lg:max-h-[720px] overflow-hidden"
        >
          {/* Chat Header + Auto-translation toggle */}
          <div className="p-4 border-b border-white/8 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#F4F1EA]">
                {copy.chatTitle}
              </h2>
              <span className="flex items-center gap-1.5 text-xs text-[#9AA8C4] whitespace-nowrap">
                <Languages className="w-3.5 h-3.5 text-[#F2C15A]" />
                <span>{copy.translateLabel}</span>
              </span>
            </div>

            {/* Interactive Segmented Translation Control */}
            <div
              role="group"
              aria-label={copy.translateLabel}
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B1221]"
            >
              {(
                [
                  { id: 'original', label: copy.translateOriginal },
                  { id: 'sw', label: copy.translateSw },
                  { id: 'en', label: copy.translateEn },
                ] as const
              ).map((option) => {
                const active = translationMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeTranslationMode(option.id)}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                      active
                        ? 'bg-[#F2C15A] text-[#0B1221] font-semibold'
                        : 'text-[#9AA8C4] hover:text-[#F4F1EA]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#9AA8C4]">
              {translationMode === 'sw'
                ? copy.translateHintSw
                : translationMode === 'en'
                  ? copy.translateHintEn
                  : copy.translateHintOrig}
            </p>
          </div>

          {/* Messages Scroll Area */}
          <div
            className="flex-1 overflow-y-auto px-4 py-4 space-y-4 mstar-scroll"
            data-testid="chat-messages"
          >
            {messages.length === 0 ? (
              <p className="text-sm text-[#9AA8C4] text-center py-8">{copy.chatEmpty}</p>
            ) : (
              messages.map((msg) => {
                const isSelf = msg.senderId === currentUserId;
                const display = getMessageDisplayText(msg, translationMode);
                const isTranslating = Boolean(translatingIds[msg.id]);
                const hasError = Boolean(translationErrors[msg.id]);

                if (msg.isSystem) {
                  return (
                    <div key={msg.id} className="text-center py-1">
                      <p className="text-xs text-[#9AA8C4]">{display.text}</p>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 ${isSelf ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-[#F4F1EA] shrink-0 mt-0.5"
                      style={{ backgroundColor: msg.senderTone }}
                      aria-hidden="true"
                    >
                      {msg.senderInitials}
                    </div>

                    <div
                      className={`max-w-[82%] flex flex-col ${
                        isSelf ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-xs text-[#9AA8C4]">
                        <span className="font-medium text-[#E5E2DA]">
                          {isSelf ? copy.youLabel : msg.senderName}
                        </span>
                        {msg.senderIsPremium && (
                          <GoldStarBadge title={copy.perkBadgeTitle} />
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-[11px]">{msg.timestamp}</span>
                      </div>

                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words ${
                          isSelf
                            ? 'bg-[#F2C15A]/18 text-[#F4F1EA] border border-[#F2C15A]/30 rounded-tr-sm'
                            : 'bg-[#0B1221]/85 text-[#F4F1EA] border border-white/8 rounded-tl-sm'
                        }`}
                      >
                        <p>{display.text}</p>
                        {display.isTranslated && (
                          <p className="mt-1 text-[11px] text-[#F2C15A]/90">
                            {translationMode === 'sw' ? copy.translatedTagSw : copy.translatedTagEn}
                          </p>
                        )}
                        {display.needsTranslation && isTranslating && (
                          <p className="mt-1 text-[11px] text-[#9AA8C4]">
                            {copy.translatingStatus}
                          </p>
                        )}
                        {display.needsTranslation && !isTranslating && hasError && (
                          <p className="mt-1 text-[11px] text-[#F7B267]">
                            {copy.translationFailed}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Chat Composer */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-white/8 bg-[#101A30]/75 flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="mstar-chat-input" className="sr-only">
                {copy.chatPlaceholder}
              </label>
              <input
                id="mstar-chat-input"
                type="text"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (draftError) setDraftError('');
                }}
                placeholder={copy.chatPlaceholder}
                maxLength={400}
                className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#0B1221] border border-white/10 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
              />
              <button
                type="submit"
                aria-label={copy.chatSend}
                className="min-h-[44px] px-4 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{copy.chatSend}</span>
              </button>
            </div>
            {draftError && (
              <p className="text-xs text-[#F7B267] px-1" role="alert">
                {draftError}
              </p>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
