import { useState } from 'react';
import { validateDisplayName } from '../shared/mstarLogic.ts';
import type { Language } from '../shared/types.ts';
import { MstarLogo } from './MstarLogo.tsx';

interface UsernameModalProps {
  open: boolean;
  lang: Language;
  initialName?: string;
  onSave: (name: string) => void;
}

const MODAL_COPY = {
  sw: {
    title: 'Jina lako',
    placeholder: 'Andika jina lako',
    save: 'Endelea',
    error: 'Andika jina lako kwanza.',
  },
  en: {
    title: 'Your name',
    placeholder: 'Enter your name',
    save: 'Continue',
    error: 'Enter your name first.',
  },
} as const;

export function UsernameModal({ open, lang, initialName = '', onSave }: UsernameModalProps) {
  const [draft, setDraft] = useState(initialName);
  const [error, setError] = useState('');
  const copy = MODAL_COPY[lang];

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const res = validateDisplayName(draft);
    if (!res.ok) {
      setError(copy.error);
      return;
    }
    setError('');
    onSave(res.value);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-[#060A14]/82 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mstar-username-title"
      data-testid="username-modal"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-3xl bg-[#141F36] border border-white/12 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] flex flex-col gap-4"
      >
        <div className="flex flex-col items-start gap-3">
          <MstarLogo size="sm" />
          <label
            id="mstar-username-title"
            htmlFor="mstar-first-username-input"
            className="font-display text-2xl font-semibold text-[#F4F1EA] leading-tight"
          >
            {copy.title}
          </label>
        </div>

        <input
          id="mstar-first-username-input"
          data-testid="first-username-input"
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError('');
          }}
          placeholder={copy.placeholder}
          maxLength={28}
          autoFocus
          className="w-full min-h-[48px] px-4 rounded-xl bg-[#0B1221] border border-white/15 focus:border-[#F2C15A] text-base text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
        />

        {error && (
          <p className="text-xs text-[#F7B267]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          data-testid="first-username-submit"
          className="w-full min-h-[48px] rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-sm font-semibold text-[#0B1221] cursor-pointer transition-colors"
        >
          {copy.save}
        </button>
      </form>
    </div>
  );
}
