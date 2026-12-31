import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CloudMoon,
  Heart,
  Lock,
  Moon,
  Smile,
  Users,
} from 'lucide-react';
import { HERO_IMAGE_URL, MOODS, UI_COPY } from '../shared/mstarData.ts';
import { validateDisplayName } from '../shared/mstarLogic.ts';
import type { Language, MoodDef, MoodId } from '../shared/types.ts';
import { GoldStarBadge, GoldStarIcon, MstarLogo } from './MstarLogo.tsx';

interface HomeScreenProps {
  lang: Language;
  displayName: string;
  isPremium: boolean;
  onSaveName: (name: string) => void;
  onOpenMoodRoom: (moodId: MoodId) => void;
  onOpenPrivateModal: () => void;
  onOpenPremium: () => void;
}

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
  isPremium,
  onSaveName,
  onOpenMoodRoom,
  onOpenPrivateModal,
  onOpenPremium,
}: HomeScreenProps) {
  const copy = UI_COPY[lang];
  const [nameDraft, setNameDraft] = useState(displayName);
  const [editingName, setEditingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const [heroError, setHeroError] = useState(false);

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateDisplayName(nameDraft);
    if (!res.ok) {
      setNameError(copy.errorNameEmpty);
      return;
    }
    setNameError('');
    onSaveName(res.value);
    setEditingName(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Welcome / Brand Column */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#101A30] p-6 sm:p-7">
            {!heroError && (
              <img
                src={HERO_IMAGE_URL}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/95 via-[#0B1221]/72 to-[#0B1221]/55" />

            <div className="relative z-10">
              <MstarLogo size="md" className="mb-4" />
              <div className="flex items-center gap-2 text-sm text-[#F2C15A] mb-3">
                <span>{copy.greetingEvening}, {displayName}</span>
                {isPremium && <GoldStarBadge title={copy.perkBadgeTitle} />}
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F1EA] leading-tight">
                {copy.homeTitle}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#C4CEE0] leading-relaxed">
                {copy.homeSubtitle}
              </p>

              {/* Inline display name editor */}
              <div className="mt-6 pt-5 border-t border-white/10">
                {!editingName ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="block text-xs text-[#9AA8C4]">{copy.yourNameLabel}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-[#F4F1EA] truncate">
                        <span>{displayName}</span>
                        {isPremium && <GoldStarBadge title={copy.perkBadgeTitle} />}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(displayName);
                        setNameError('');
                        setEditingName(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/14 text-sm font-medium text-[#F4F1EA] whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C15A]"
                    >
                      {lang === 'sw' ? 'Hariri' : 'Edit'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleNameSubmit} className="flex flex-col gap-2">
                    <label htmlFor="mstar-name-input" className="text-xs text-[#9AA8C4]">
                      {copy.yourNameLabel}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="mstar-name-input"
                        type="text"
                        value={nameDraft}
                        onChange={(e) => {
                          setNameDraft(e.target.value);
                          if (nameError) setNameError('');
                        }}
                        placeholder={copy.yourNamePlaceholder}
                        maxLength={28}
                        className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#0B1221]/90 border border-white/15 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] px-4 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-sm font-semibold text-[#0B1221] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>{copy.saveName}</span>
                      </button>
                    </div>
                    {nameError && (
                      <p className="text-xs text-[#F7B267]" role="alert">
                        {nameError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>

          {/* Private room action */}
          <button
            type="button"
            onClick={() => {
              if (isPremium) {
                onOpenPrivateModal();
              } else {
                onOpenPremium();
              }
            }}
            className="w-full min-h-[60px] px-5 py-4 rounded-2xl bg-[#141F36] hover:bg-[#1A2742] border border-white/8 hover:border-[#F2C15A]/40 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C15A]"
          >
            <div className="min-w-0">
              <span className="block text-sm font-semibold text-[#F4F1EA]">
                {copy.openPrivateRoom}
              </span>
              <span className="block text-xs text-[#9AA8C4] mt-0.5">
                {isPremium ? copy.perkPrivateDesc : copy.privateRoomPremiumHint}
              </span>
            </div>
            <span className="shrink-0 w-9 h-9 rounded-full bg-[#F2C15A]/14 flex items-center justify-center">
              {isPremium ? (
                <GoldStarIcon className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4 text-[#F2C15A]" />
              )}
            </span>
          </button>
        </section>

        {/* Five Mood Buttons */}
        <section aria-label={copy.homeTitle} className="lg:col-span-7 flex flex-col gap-3.5">
          {MOODS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              onClick={() => onOpenMoodRoom(mood.id)}
              className="group w-full min-h-[82px] px-5 py-4 rounded-2xl bg-[#141F36] hover:bg-[#1A2742] border border-white/8 hover:border-[#F2C15A]/50 flex items-center justify-between gap-4 text-left transition-all duration-200 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C15A] cursor-pointer"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                  style={{ backgroundColor: mood.accentTint }}
                >
                  <MoodIcon name={mood.iconName} />
                </div>
                <div className="min-w-0">
                  <span className="block text-base sm:text-lg font-semibold text-[#F4F1EA] leading-snug">
                    {mood.label[lang]}
                  </span>
                  <span className="block text-sm text-[#9AA8C4] mt-0.5 leading-snug">
                    {mood.shortDesc[lang]}
                  </span>
                  <span className="block text-xs text-[#9AA8C4]/80 mt-1 tabular-nums">
                    {copy.membersCountLabel} <span aria-hidden="true">·</span> {copy.watchTogether}
                  </span>
                </div>
              </div>

              <span className="flex items-center gap-1.5 text-sm font-semibold text-[#F2C15A] whitespace-nowrap shrink-0 pl-2">
                <span className="hidden sm:inline">{copy.homeCardAction}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}
