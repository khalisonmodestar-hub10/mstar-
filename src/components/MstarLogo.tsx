import { useId } from 'react';

interface MstarLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function GoldStarIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.4C12.38 2.4 12.73 2.62 12.89 2.97L14.95 7.42C15.09 7.73 15.38 7.94 15.72 7.99L20.58 8.63C21.39 8.74 21.72 9.73 21.12 10.3L17.56 13.68C17.31 13.92 17.2 14.27 17.26 14.6L18.17 19.42C18.32 20.22 17.47 20.84 16.75 20.45L12.46 18.12C12.17 17.96 11.83 17.96 11.54 18.12L7.25 20.45C6.53 20.84 5.68 20.22 5.83 19.42L6.74 14.6C6.8 14.27 6.69 13.92 6.44 13.68L2.88 10.3C2.28 9.73 2.61 8.74 3.42 8.63L8.28 7.99C8.62 7.94 8.91 7.73 9.05 7.42L11.11 2.97C11.27 2.62 11.62 2.4 12 2.4Z"
        fill="#F2C15A"
        stroke="#F7CE72"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GoldStarBadge({ title = 'Mstar Premium' }: { title?: string }) {
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      title={title}
      aria-label={title}
    >
      <GoldStarIcon className="w-3.5 h-3.5" />
    </span>
  );
}

export function MstarLogoMark({ className = 'w-10 h-10' }: { className?: string }) {
  const rawId = useId();
  const id = rawId.replace(/:/g, '');
  const bgId = `mstar-bg-${id}`;
  const glowId = `mstar-glow-${id}`;
  const innerGlowId = `mstar-inner-${id}`;
  const starId = `mstar-star-${id}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#122142" />
          <stop offset="55%" stopColor="#0B1429" />
          <stop offset="100%" stopColor="#070D1D" />
        </linearGradient>
        <radialGradient id={glowId} cx="32" cy="31" r="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE194" stopOpacity="0.62" />
          <stop offset="42%" stopColor="#F2C15A" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#F2C15A" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={innerGlowId} cx="32" cy="31" r="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF4CC" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F2C15A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={starId} x1="32" y1="15" x2="32" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF2BF" />
          <stop offset="45%" stopColor="#F7CA63" />
          <stop offset="100%" stopColor="#DE9D2B" />
        </linearGradient>
      </defs>

      {/* Dark navy night sky background */}
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="18"
        fill={`url(#${bgId})`}
        stroke="#F2C15A"
        strokeOpacity="0.26"
        strokeWidth="1.5"
      />

      {/* Warm golden halo shining at night */}
      <circle cx="32" cy="31" r="24" fill={`url(#${glowId})`} />

      {/* Quiet distant night stars */}
      <circle cx="13.5" cy="14.5" r="1.15" fill="#F4F1EA" fillOpacity="0.5" />
      <circle cx="51" cy="16" r="1" fill="#FFE8A8" fillOpacity="0.55" />
      <circle cx="49.5" cy="48.5" r="0.9" fill="#F4F1EA" fillOpacity="0.4" />

      {/* Soft inner radiance directly behind the star */}
      <circle cx="32" cy="31" r="12" fill={`url(#${innerGlowId})`} />

      {/* Friendly soft-rounded warm gold star */}
      <path
        d="M32 14.5C32.95 14.5 33.8 15.05 34.2 15.9L38.45 24.95C38.68 25.44 39.14 25.78 39.68 25.85L49.56 27.14C51.2 27.35 51.87 29.36 50.65 30.5L43.42 37.31C43.02 37.68 42.84 38.23 42.94 38.77L44.78 48.56C45.09 50.19 43.37 51.44 41.91 50.64L33.15 45.88C32.43 45.49 31.57 45.49 30.85 45.88L22.09 50.64C20.63 51.44 18.91 50.19 19.22 48.56L21.06 38.77C21.16 38.23 20.98 37.68 20.58 37.31L13.35 30.5C12.13 29.36 12.8 27.35 14.44 27.14L24.32 25.85C24.86 25.78 25.32 25.44 25.55 24.95L29.8 15.9C30.2 15.05 31.05 14.5 32 14.5Z"
        fill={`url(#${starId})`}
      />
      {/* Gentle warm highlight on top curve */}
      <path
        d="M32 17.5C32.4 17.5 32.78 17.75 32.95 18.12L35.4 23.6C33.6 25.1 30.6 26.2 27.6 26.6L31.05 18.12C31.22 17.75 31.6 17.5 32 17.5Z"
        fill="#FFF9E0"
        fillOpacity="0.45"
      />
    </svg>
  );
}

export function MstarLogo({ size = 'md', showWordmark = true, className = '' }: MstarLogoProps) {
  const iconSize = size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  const textSize =
    size === 'lg' ? 'text-4xl' : size === 'sm' ? 'text-lg' : 'text-2xl';
  const gap = size === 'lg' ? 'gap-3.5' : size === 'sm' ? 'gap-2' : 'gap-2.5';

  return (
    <div className={`inline-flex items-center ${gap} select-none whitespace-nowrap shrink-0 ${className}`}>
      <MstarLogoMark className={`${iconSize} shrink-0 drop-shadow-[0_0_16px_rgba(242,193,90,0.28)]`} />
      {showWordmark && (
        <span
          className={`font-display font-semibold tracking-tight text-[#F4F1EA] leading-none ${textSize}`}
        >
          Mstar
        </span>
      )}
    </div>
  );
}
