import { useEffect, useState } from 'react';
import { Globe, Lock, X } from 'lucide-react';
import {
  ROOM_COVER_COLORS,
  type CreateRoomInput,
  type RoomPrivacy,
} from '../services/roomsService.ts';
import type { Language } from '../shared/types.ts';

interface CreateUserRoomModalProps {
  open: boolean;
  lang: Language;
  hostName: string;
  onCreate: (input: CreateRoomInput) => Promise<void> | void;
  onClose: () => void;
}

const MODAL_COPY = {
  sw: {
    title: 'Tengeneza Chumba',
    nameLabel: 'Jina la chumba',
    namePlaceholder: 'Mfano: Usiku wa Sinema',
    descLabel: 'Maelezo',
    descPlaceholder: 'Maelezo mafupi (hiari)',
    colorLabel: 'Rangi ya jalada',
    privacyLabel: 'Aina ya chumba',
    publicLabel: 'Wazi',
    privateLabel: 'Binafsi',
    privateHint: 'Chumba binafsi kitapewa code ya tarakimu 6.',
    cancel: 'Ghairi',
    create: 'Tengeneza',
    errName: 'Andika jina (angalau herufi 2).',
  },
  en: {
    title: 'Create Room',
    nameLabel: 'Room name',
    namePlaceholder: 'e.g. Movie Night',
    descLabel: 'Description',
    descPlaceholder: 'Short note (optional)',
    colorLabel: 'Cover color',
    privacyLabel: 'Privacy',
    publicLabel: 'Public',
    privateLabel: 'Private',
    privateHint: 'Private rooms get a 6-digit invite code.',
    cancel: 'Cancel',
    create: 'Create',
    errName: 'Enter a name (at least 2 characters).',
  },
} as const;

export function CreateUserRoomModal({
  open,
  lang,
  hostName,
  onCreate,
  onClose,
}: CreateUserRoomModalProps) {
  const copy = MODAL_COPY[lang];
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverColor, setCoverColor] = useState<string>(ROOM_COVER_COLORS[0].id);
  const [privacy, setPrivacy] = useState<RoomPrivacy>('public');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError(copy.errName);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onCreate({
        name: trimmed,
        description: description.trim(),
        coverColor,
        privacy,
        hostName,
      });
      setName('');
      setDescription('');
      setCoverColor(ROOM_COVER_COLORS[0].id);
      setPrivacy('public');
      onClose();
    } catch (err) {
      const message =
        err instanceof Error && err.message === 'ROOM_NAME_TOO_SHORT'
          ? copy.errName
          : err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string' && (err as { message: string }).message.trim()
            ? (err as { message: string }).message.trim()
            : copy.errName;
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#060A14]/82 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-user-room-title"
      data-testid="create-room-modal"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#141F36] border border-white/12 p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_24px_60px_rgba(0,0,0,0.6)] flex flex-col gap-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="create-user-room-title"
            className="font-display text-xl font-semibold text-[#F4F1EA]"
          >
            {copy.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.cancel}
            className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-[#F4F1EA] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label htmlFor="user-room-name" className="block text-xs font-medium text-[#C4CEE0] mb-1.5">
            {copy.nameLabel}
          </label>
          <input
            id="user-room-name"
            data-testid="create-room-name-input"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            placeholder={copy.namePlaceholder}
            maxLength={40}
            autoFocus
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
          />
          {error && (
            <p className="mt-1 text-xs text-[#F7B267]" role="alert">
              {error}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="user-room-desc" className="block text-xs font-medium text-[#C4CEE0] mb-1.5">
            {copy.descLabel}
          </label>
          <textarea
            id="user-room-desc"
            data-testid="create-room-desc-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={copy.descPlaceholder}
            maxLength={120}
            rows={2}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none resize-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-[#C4CEE0] mb-2">{copy.colorLabel}</span>
          <div className="flex items-center gap-2.5" role="radiogroup" aria-label={copy.colorLabel}>
            {ROOM_COVER_COLORS.map((color) => {
              const selected = coverColor === color.id;
              return (
                <button
                  key={color.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={color.label[lang]}
                  data-testid={`cover-color-${color.id}`}
                  onClick={() => setCoverColor(color.id)}
                  className={`w-10 h-10 rounded-full border-2 transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F4F1EA] ${
                    selected ? 'border-[#F4F1EA] scale-110' : 'border-transparent hover:scale-105'
                  }`}
                  style={{ background: color.gradient, boxShadow: `inset 0 0 0 2px ${color.hex}` }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#C4CEE0] mb-2">{copy.privacyLabel}</span>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B1221]">
            <button
              type="button"
              aria-pressed={privacy === 'public'}
              data-testid="privacy-public-button"
              onClick={() => setPrivacy('public')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                privacy === 'public'
                  ? 'bg-[#F2C15A] text-[#0B1221]'
                  : 'text-[#C4CEE0] hover:text-[#F4F1EA]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{copy.publicLabel}</span>
            </button>
            <button
              type="button"
              aria-pressed={privacy === 'private'}
              data-testid="privacy-private-button"
              onClick={() => setPrivacy('private')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                privacy === 'private'
                  ? 'bg-[#F2C15A] text-[#0B1221]'
                  : 'text-[#C4CEE0] hover:text-[#F4F1EA]'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{copy.privateLabel}</span>
            </button>
          </div>
          {privacy === 'private' && (
            <p className="mt-1.5 text-[11px] text-[#F2C15A]">{copy.privateHint}</p>
          )}
        </div>

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[46px] rounded-xl bg-white/8 hover:bg-white/14 text-sm font-medium text-[#F4F1EA] cursor-pointer"
          >
            {copy.cancel}
          </button>
          <button
            type="submit"
            disabled={submitting}
            data-testid="create-room-submit-button"
            className="flex-1 min-h-[46px] rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] disabled:opacity-60 text-sm font-semibold text-[#0B1221] cursor-pointer"
          >
            {copy.create}
          </button>
        </div>
      </form>
    </div>
  );
}
