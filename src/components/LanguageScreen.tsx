import { useState } from 'react';
import { HERO_IMAGE_URL, UI_COPY } from '../shared/mstarData.ts';
import type { Language } from '../shared/types.ts';
import { MstarLogo, GoldStarIcon } from './MstarLogo.tsx';

interface LanguageScreenProps {
  currentLang: Language;
  onSelectLanguage: (lang: Language) => void;
}

export function LanguageScreen({ currentLang, onSelectLanguage }: LanguageScreenProps) {
  const [heroError, setHeroError] = useState(false);
  const copy = UI_COPY[currentLang];

  return (
    <main className="min-h-dvh flex items-center justify-center px-5 py-10 lg:px-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        {/* Serene night sky visual panel */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-3xl border border-white/10 bg-[#101A30] min-h-[240px] sm:min-h-[300px] lg:min-h-[500px] flex flex-col justify-end">
          {!heroError ? (
            <img
              src={HERO_IMAGE_URL}
              alt="Calm navy night sky over quiet ocean water with a warm golden star"
              referrerPolicy="no-referrer"
              onError={() => setHeroError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-b from-[#0E1930] via-[#132342] to-[#0B1221]" />
          )}

          {/* Measured contrast scrim */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1221]/92 via-[#0B1221]/35 to-transparent" />

          {/* Subtle ambient stars */}
          <div className="absolute inset-0 pointer-events-none opacity-60" aria-hidden="true">
            <span className="mstar-star-twinkle absolute top-[18%] left-[20%] w-1 h-1 rounded-full bg-[#F4F1EA]" />
            <span
              className="mstar-star-twinkle absolute top-[26%] right-[24%] w-1 h-1 rounded-full bg-[#F7CE72]"
              style={{ animationDelay: '1.6s' }}
            />
            <span
              className="mstar-star-twinkle absolute top-[14%] right-[40%] w-0.5 h-0.5 rounded-full bg-[#F4F1EA]"
              style={{ animationDelay: '2.9s' }}
            />
          </div>

          <div className="relative z-10 p-6 sm:p-8 lg:p-10">
            <MstarLogo size="lg" className="mb-4" />
            <p className="text-base sm:text-lg text-[#E5E2DA] max-w-md leading-relaxed">
              {currentLang === 'sw'
                ? 'A calm place to find friendly company at night.'
                : 'Mahali tulivu pa kupata marafiki usiku chini ya nyota.'}
            </p>
            <p className="mt-3 text-sm text-[#9AA8C4]">
              Kiswahili <span aria-hidden="true">·</span> English
            </p>
          </div>
        </div>

        {/* Language choice controls */}
        <section
          aria-labelledby="language-heading"
          className="lg:col-span-5 flex flex-col justify-center py-2 lg:py-8"
        >
          <div className="mb-8">
            <p className="text-sm font-medium text-[#F2C15A] mb-2">
              {currentLang === 'sw' ? 'Choose your language' : 'Chagua lugha yako'}
            </p>
            <h1
              id="language-heading"
              className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F1EA] leading-tight"
            >
              {copy.langPickerTitle}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#9AA8C4] leading-relaxed">
              {copy.langPickerSubtitle}
            </p>
          </div>

          <div className="flex flex-col gap-3.5">
            <button
              type="button"
              onClick={() => onSelectLanguage('sw')}
              className="group w-full min-h-[68px] px-6 py-4 rounded-2xl bg-[#141F36] hover:bg-[#1A2742] border border-white/10 hover:border-[#F2C15A]/60 text-left flex items-center justify-between gap-4 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C15A] cursor-pointer"
            >
              <div>
                <span className="block text-lg font-semibold text-[#F4F1EA]">
                  Kiswahili
                </span>
                <span className="block text-sm text-[#9AA8C4] mt-0.5">
                  Endelea kwa Kiswahili
                </span>
              </div>
              <span className="w-10 h-10 rounded-full bg-[#F2C15A]/14 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <GoldStarIcon className="w-5 h-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectLanguage('en')}
              className="group w-full min-h-[68px] px-6 py-4 rounded-2xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-left flex items-center justify-between gap-4 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1EA] cursor-pointer"
            >
              <div>
                <span className="block text-lg font-semibold text-[#0B1221]">
                  English
                </span>
                <span className="block text-sm text-[#0B1221]/80 mt-0.5">
                  Continue in English
                </span>
              </div>
              <span className="text-base font-semibold text-[#0B1221] pr-1 whitespace-nowrap shrink-0">
                →
              </span>
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
