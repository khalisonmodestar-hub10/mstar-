import { useState } from 'react';
import { Check, Film, Lock, ShieldCheck, Star } from 'lucide-react';
import { UI_COPY } from '../shared/mstarData.ts';
import type { Language, PaymentMethodId } from '../shared/types.ts';
import { GoldStarBadge, GoldStarIcon } from './MstarLogo.tsx';

interface PremiumScreenProps {
  lang: Language;
  displayName: string;
  isPremium: boolean;
  onActivatePremium: (method: PaymentMethodId) => void;
  onCancelPremium: () => void;
  onReturnHome: () => void;
}

export function PremiumScreen({
  lang,
  displayName,
  isPremium,
  onActivatePremium,
  onCancelPremium,
  onReturnHome,
}: PremiumScreenProps) {
  const copy = UI_COPY[lang];
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('mpesa');

  const perks = [
    { icon: Lock, title: copy.perkPrivateTitle, desc: copy.perkPrivateDesc },
    { icon: Film, title: copy.perkMovieTitle, desc: copy.perkMovieDesc },
    { icon: ShieldCheck, title: copy.perkNoAdsTitle, desc: copy.perkNoAdsDesc },
    { icon: Star, title: copy.perkBadgeTitle, desc: copy.perkBadgeDesc },
  ];

  const methods: Array<{ id: PaymentMethodId; label: string }> = [
    { id: 'mpesa', label: copy.payMpesa },
    { id: 'tigopesa', label: copy.payTigo },
    { id: 'airtelmoney', label: copy.payAirtel },
    { id: 'card', label: copy.payCard },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Calm Value Summary */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div>
            <div className="inline-flex items-center gap-2 text-sm font-medium text-[#F2C15A] mb-3">
              <GoldStarIcon className="w-4 h-4" />
              <span>{copy.premiumEyebrow}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F1EA] leading-tight">
              {copy.premiumTitle}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#9AA8C4] leading-relaxed max-w-xl">
              {copy.premiumSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {perks.map((perk) => {
              const Icon = perk.icon;
              return (
                <div
                  key={perk.title}
                  className="rounded-2xl bg-[#141F36] border border-white/8 p-5 flex flex-col gap-2.5"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F2C15A]/14 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#F2C15A]" strokeWidth={1.8} />
                  </div>
                  <h2 className="font-sans text-base font-semibold text-[#F4F1EA]">
                    {perk.title}
                  </h2>
                  <p className="text-sm text-[#9AA8C4] leading-relaxed">
                    {perk.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Preview of gold star badge beside user's name */}
          <div className="rounded-2xl bg-[#101A30] border border-white/8 px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#2F4D7A] flex items-center justify-center text-sm font-semibold text-[#F4F1EA] shrink-0">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#F4F1EA] truncate">
                    {displayName}
                  </span>
                  <GoldStarBadge title={copy.perkBadgeTitle} />
                </div>
                <p className="text-xs text-[#9AA8C4]">{copy.perkBadgeTitle}</p>
              </div>
            </div>
            <span className="text-xs font-medium text-[#F2C15A] whitespace-nowrap shrink-0">
              {copy.priceAmount} {copy.priceUnit}
            </span>
          </div>
        </section>

        {/* Right: Pricing & Activation Card */}
        <section className="lg:col-span-5 rounded-3xl bg-[#141F36] border border-[#F2C15A]/30 p-6 sm:p-7 flex flex-col gap-6">
          <div className="pb-5 border-b border-white/10">
            <p className="text-sm text-[#9AA8C4] mb-1">{copy.premiumEyebrow}</p>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-semibold text-[#F4F1EA] tabular-nums">
                {copy.priceAmount}
              </span>
              <span className="text-sm text-[#9AA8C4]">{copy.priceUnit}</span>
            </div>
          </div>

          {isPremium ? (
            <div className="flex flex-col gap-5">
              <div className="rounded-2xl bg-[#F2C15A]/12 border border-[#F2C15A]/30 p-4 flex items-start gap-3">
                <span className="w-8 h-8 rounded-full bg-[#F2C15A] text-[#0B1221] flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-4 h-4" strokeWidth={2.5} />
                </span>
                <div>
                  <h2 className="font-sans text-base font-semibold text-[#F4F1EA]">
                    {copy.premiumActiveTitle}
                  </h2>
                  <p className="text-sm text-[#C4CEE0] mt-1 leading-relaxed">
                    {copy.premiumActiveBody}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onReturnHome}
                className="w-full min-h-[48px] px-5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-sm font-semibold text-[#0B1221] transition-colors cursor-pointer"
              >
                {copy.premiumReturnRoom}
              </button>

              <button
                type="button"
                onClick={onCancelPremium}
                className="w-full min-h-[44px] px-4 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-medium text-[#9AA8C4] hover:text-[#F4F1EA] transition-colors cursor-pointer"
              >
                {copy.premiumCancelBtn}
              </button>

              <p className="text-xs text-[#9AA8C4] text-center">{copy.premiumManageNote}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <p className="text-sm font-medium text-[#F4F1EA] mb-3">
                  {copy.paymentMethodTitle}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {methods.map((method) => {
                    const active = selectedMethod === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedMethod(method.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                          active
                            ? 'bg-[#F2C15A]/15 border-[#F2C15A] text-[#F4F1EA]'
                            : 'bg-[#0B1221] border-white/10 text-[#9AA8C4] hover:text-[#F4F1EA]'
                        }`}
                      >
                        {method.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onActivatePremium(selectedMethod)}
                className="w-full min-h-[52px] px-5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-sm font-semibold text-[#0B1221] flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1EA]"
              >
                <Star className="w-4 h-4 fill-[#0B1221] text-[#0B1221]" aria-hidden="true" />
                <span>{copy.subscribeBtn}</span>
              </button>

              <p className="text-xs text-[#9AA8C4] text-center leading-relaxed">
                {copy.premiumManageNote}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
