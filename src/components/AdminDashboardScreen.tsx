import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clapperboard,
  DoorOpen,
  Film,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import type { Language } from '../shared/types.ts';
import { statsService, type AdminStats } from '../services/statsService.ts';
import { formatResumeTime } from '../utils/continueWatching.ts';
import { changeOwnerPin } from '../utils/ownerMode.ts';

interface AdminDashboardScreenProps {
  lang: Language;
  onBack: () => void;
  onExitAdmin: () => void;
  onDeleteRoom: (roomId: string) => Promise<void> | void;
}

function formatDateShort(timestamp: number, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export function AdminDashboardScreen({
  lang,
  onBack,
  onExitAdmin,
  onDeleteRoom,
}: AdminDashboardScreenProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSuccess, setPinSuccess] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const handleChangePinSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPinError('');
    setPinSuccess('');
    setSavingPin(true);
    try {
      const result = await changeOwnerPin({
        currentPin,
        newPin,
        confirmPin,
      });
      if (!result.ok) {
        setPinError(result.error);
        return;
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinSuccess('PIN imebadilishwa');
    } finally {
      setSavingPin(false);
    }
  };

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const next = await statsService.getStats();
      setStats(next);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadStats();
  }, [loadStats]);

  const handleDelete = async (roomId: string) => {
    setDeletingId(roomId);
    try {
      await onDeleteRoom(roomId);
      await loadStats();
    } finally {
      setDeletingId(null);
    }
  };

  const labels =
    lang === 'sw'
      ? {
          title: 'Admin Dashboard',
          subtitle: 'Takwimu halisi za kifaa hiki',
          back: 'Rudi',
          refresh: 'Onyesha upya',
          exit: 'Toka Admin',
          usersTitle: 'Watumiaji',
          usersEmpty: 'Hakuna jina lililohifadhiwa bado.',
          roomsTitle: 'Vyumba',
          roomsEmpty: 'Hakuna vyumba vilivyotengenezwa bado.',
          publicLabel: 'Wazi',
          privateLabel: 'Binafsi',
          delete: 'Futa',
          created: 'Iliundwa',
          code: 'Code',
          clipsTitle: 'Clips',
          clipsEmpty: 'Hakuna clips zilizopakiwa bado.',
          movieTitle: 'Movie',
          movieEmpty: 'Hakuna movie iliyotazamwa bado.',
          localFile: 'Faili la kifaa',
          stream: 'Movie ya Mstar',
          position: 'Nafasi',
          installsTitle: 'Installs',
          standalone: 'Imesakinishwa (Standalone)',
          browser: 'Kivinjari (Browser)',
          online: 'Online sasa',
        }
      : {
          title: 'Admin Dashboard',
          subtitle: 'Real stats from this device',
          back: 'Back',
          refresh: 'Refresh',
          exit: 'Exit Admin',
          usersTitle: 'Watumiaji',
          usersEmpty: 'No saved usernames yet.',
          roomsTitle: 'Vyumba',
          roomsEmpty: 'No rooms created yet.',
          publicLabel: 'Public',
          privateLabel: 'Private',
          delete: 'Delete',
          created: 'Created',
          code: 'Code',
          clipsTitle: 'Clips',
          clipsEmpty: 'No clips uploaded yet.',
          movieTitle: 'Movie',
          movieEmpty: 'No movie watched yet.',
          localFile: 'Local file',
          stream: 'Mstar movie',
          position: 'Position',
          installsTitle: 'Installs',
          standalone: 'Installed (Standalone)',
          browser: 'Browser',
          online: 'Online now',
        };

  const totalUsers = stats?.totalUsers ?? 0;
  const totalRooms = stats?.totalRooms ?? 0;
  const totalClips = stats?.totalClips ?? 0;
  const isStandalone = stats?.installMode === 'standalone';

  return (
    <div
      data-testid="admin-dashboard-screen"
      className="min-h-[calc(100dvh-60px)] pb-24 md:pb-12 px-4 sm:px-6 lg:px-8 pt-6"
    >
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              data-testid="admin-back-button"
              className="min-h-[40px] px-3 rounded-xl bg-[#141F36] hover:bg-[#1A2742] border border-white/10 text-sm font-medium text-[#F4F1EA] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
            >
              <ArrowLeft className="w-4 h-4 text-[#F2C15A]" />
              <span>{labels.back}</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#F2C15A] shrink-0" />
                <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#F4F1EA] truncate">
                  {labels.title}
                </h1>
              </div>
              <p className="text-xs text-[#9AA8C4] truncate">{labels.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadStats()}
              data-testid="admin-refresh-button"
              className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#F4F1EA] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#F2C15A] ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{labels.refresh}</span>
            </button>
            <button
              type="button"
              onClick={onExitAdmin}
              data-testid="admin-exit-button"
              className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-red-500/15 border border-white/10 text-xs font-medium text-[#C4CEE0] hover:text-red-200 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{labels.exit}</span>
            </button>
          </div>
        </div>

        {/* Summary metric cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-1">
            <span className="text-xs text-[#9AA8C4] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#F2C15A]" />
              {labels.usersTitle}
            </span>
            <span
              data-testid="admin-total-users"
              className="font-display text-2xl font-semibold text-[#F4F1EA]"
            >
              {totalUsers}
            </span>
          </div>

          <div className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-1">
            <span className="text-xs text-[#9AA8C4] flex items-center gap-1.5">
              <DoorOpen className="w-3.5 h-3.5 text-[#F2C15A]" />
              {labels.roomsTitle}
            </span>
            <span
              data-testid="admin-total-rooms"
              className="font-display text-2xl font-semibold text-[#F4F1EA]"
            >
              {totalRooms}
            </span>
          </div>

          <div className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-1">
            <span className="text-xs text-[#9AA8C4] flex items-center gap-1.5">
              <Clapperboard className="w-3.5 h-3.5 text-[#F2C15A]" />
              {labels.clipsTitle}
            </span>
            <span
              data-testid="admin-total-clips"
              className="font-display text-2xl font-semibold text-[#F4F1EA]"
            >
              {totalClips}
            </span>
          </div>

          <div className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-1">
            <span className="text-xs text-[#9AA8C4] flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#F2C15A]" />
              {labels.installsTitle}
            </span>
            <span
              data-testid="admin-install-mode"
              className="text-sm font-semibold text-[#F2C15A] pt-1 leading-tight"
            >
              {isStandalone ? labels.standalone : labels.browser}
            </span>
          </div>
        </div>

        {/* Optional real-time online card when Supabase is wired later */}
        {stats && stats.onlineNow !== null && (
          <div className="rounded-2xl bg-[#141F36] border border-[#F2C15A]/25 p-4 flex items-center justify-between">
            <span className="text-sm text-[#F4F1EA]">{labels.online}</span>
            <span className="font-display text-xl font-semibold text-[#F2C15A]">
              {stats.onlineNow}
            </span>
          </div>
        )}

        {/* Section details */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Watumiaji */}
          <section
            data-testid="admin-section-users"
            className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#F2C15A]" />
                {labels.usersTitle}
              </h2>
              <span className="text-xs font-mono text-[#F2C15A]">{totalUsers}</span>
            </div>

            {stats && stats.usernames.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {stats.usernames.map((name) => (
                  <li
                    key={name}
                    className="px-3 py-2 rounded-xl bg-[#0B1221] border border-white/6 text-sm text-[#F4F1EA]"
                  >
                    {name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#9AA8C4] py-2">{labels.usersEmpty}</p>
            )}
          </section>

          {/* Clips */}
          <section
            data-testid="admin-section-clips"
            className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
                <Clapperboard className="w-4 h-4 text-[#F2C15A]" />
                {labels.clipsTitle}
              </h2>
              <span className="text-xs font-mono text-[#F2C15A]">{totalClips}</span>
            </div>

            {stats && stats.clipNames.length > 0 ? (
              <ul className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                {stats.clipNames.map((clipName, idx) => (
                  <li
                    key={`${clipName}-${idx}`}
                    className="px-3 py-2 rounded-xl bg-[#0B1221] border border-white/6 text-sm text-[#F4F1EA] truncate"
                  >
                    {clipName}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#9AA8C4] py-2">{labels.clipsEmpty}</p>
            )}
          </section>

          {/* Movie */}
          <section
            data-testid="admin-section-movie"
            className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
                <Film className="w-4 h-4 text-[#F2C15A]" />
                {labels.movieTitle}
              </h2>
            </div>

            {stats?.continueWatching ? (
              <div className="px-3.5 py-3 rounded-xl bg-[#0B1221] border border-white/6 flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-[#F4F1EA] truncate">
                  {stats.continueWatching.title}
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9AA8C4]">
                  <span>
                    {labels.position}:{' '}
                    <strong className="font-mono text-[#F2C15A]">
                      {formatResumeTime(stats.continueWatching.positionSec)}
                      {stats.continueWatching.durationSec > 0
                        ? ` / ${formatResumeTime(stats.continueWatching.durationSec)}`
                        : ''}
                    </strong>
                  </span>
                  <span>
                    {stats.continueWatching.isLocalFile ? labels.localFile : labels.stream}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#9AA8C4] py-2">{labels.movieEmpty}</p>
            )}
          </section>

          {/* Installs */}
          <section
            data-testid="admin-section-installs"
            className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#F2C15A]" />
                {labels.installsTitle}
              </h2>
            </div>

            <div className="px-3.5 py-3 rounded-xl bg-[#0B1221] border border-white/6 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#F4F1EA]">
                {isStandalone ? labels.standalone : labels.browser}
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
                  isStandalone
                    ? 'bg-[#F2C15A]/15 text-[#F2C15A]'
                    : 'bg-white/8 text-[#C4CEE0]'
                }`}
              >
                {isStandalone ? 'PWA' : 'WEB'}
              </span>
            </div>
          </section>
        </div>

        {/* Vyumba (full-width list with delete button) */}
        <section
          data-testid="admin-section-rooms"
          className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
              <DoorOpen className="w-4 h-4 text-[#F2C15A]" />
              {labels.roomsTitle}
            </h2>
            <span className="text-xs font-mono text-[#F2C15A]">{totalRooms}</span>
          </div>

          {stats && stats.rooms.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {stats.rooms.map((room) => (
                <div
                  key={room.id}
                  data-testid={`admin-room-row-${room.id}`}
                  className="p-3.5 rounded-xl bg-[#0B1221] border border-white/6 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F4F1EA] truncate">
                        {room.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md ${
                          room.privacy === 'private'
                            ? 'bg-[#F2C15A]/15 text-[#F2C15A]'
                            : 'bg-white/8 text-[#C4CEE0]'
                        }`}
                      >
                        {room.privacy === 'private' ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Globe className="w-3 h-3" />
                        )}
                        {room.privacy === 'private' ? labels.privateLabel : labels.publicLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#9AA8C4]">
                      {room.inviteCode && (
                        <span>
                          {labels.code}:{' '}
                          <strong className="font-mono text-[#F2C15A]">{room.inviteCode}</strong>
                        </span>
                      )}
                      <span>
                        {labels.created}: {formatDateShort(room.createdAt, lang)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="admin-room-delete-button"
                    disabled={deletingId === room.id}
                    onClick={() => void handleDelete(room.id)}
                    className="min-h-[36px] px-3 rounded-xl bg-white/6 hover:bg-red-500/20 border border-white/10 text-xs font-medium text-[#C4CEE0] hover:text-red-200 flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{labels.delete}</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#9AA8C4] py-2">{labels.roomsEmpty}</p>
          )}
        </section>

        {/* Badili PIN */}
        <section
          data-testid="admin-section-change-pin"
          className="rounded-2xl bg-[#141F36] border border-white/8 p-4 flex flex-col gap-3"
        >
          <h2 className="text-sm font-semibold text-[#F4F1EA] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#F2C15A]" />
            <span>Badili PIN</span>
          </h2>

          <form onSubmit={(e) => void handleChangePinSubmit(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="admin-current-pin" className="text-xs text-[#9AA8C4]">
                PIN ya sasa
              </label>
              <input
                id="admin-current-pin"
                data-testid="pin-current-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={currentPin}
                onChange={(e) => {
                  setCurrentPin(e.target.value);
                  if (pinError) setPinError('');
                  if (pinSuccess) setPinSuccess('');
                }}
                className="min-h-[42px] px-3 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] tracking-widest focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="admin-new-pin" className="text-xs text-[#9AA8C4]">
                PIN mpya
              </label>
              <input
                id="admin-new-pin"
                data-testid="pin-new-input"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={newPin}
                onChange={(e) => {
                  setNewPin(e.target.value);
                  if (pinError) setPinError('');
                  if (pinSuccess) setPinSuccess('');
                }}
                className="min-h-[42px] px-3 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] tracking-widest focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="admin-confirm-pin" className="text-xs text-[#9AA8C4]">
                Thibitisha PIN mpya
              </label>
              <input
                id="admin-confirm-pin"
                data-testid="pin-confirm-input"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value);
                  if (pinError) setPinError('');
                  if (pinSuccess) setPinSuccess('');
                }}
                className="min-h-[42px] px-3 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] tracking-widest focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="min-h-[20px]">
                {pinError && (
                  <p data-testid="change-pin-error" role="alert" className="text-xs font-medium text-[#F7B267]">
                    {pinError}
                  </p>
                )}
                {pinSuccess && (
                  <p data-testid="change-pin-success" role="status" className="text-xs font-medium text-[#F2C15A]">
                    {pinSuccess}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={savingPin}
                data-testid="pin-save-button"
                className="min-h-[40px] px-4 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] disabled:opacity-60 text-xs font-semibold text-[#0B1221] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Hifadhi PIN
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
