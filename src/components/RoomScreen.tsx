import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Languages, Lock, RefreshCw, ScrollText, Send, Users } from 'lucide-react';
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
import {
  MAX_LOG_ENTRIES,
  appendLogEntry,
  detectKeyboardTransition,
  type LogCategory,
  type RoomLogEntry,
} from '../utils/roomLogger.ts';
import { GoldStarBadge, GoldStarIcon } from './MstarLogo.tsx';
import { MoviePlayer } from './MoviePlayer.tsx';
import { RoomLogPanel } from './RoomLogPanel.tsx';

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
  isOnline?: boolean;
  isCheckingNetwork?: boolean;
  onRetryNetwork?: () => void;
  onChangeTranslationMode: (mode: ChatTranslationMode) => void;
  onSendMessage: (text: string) => void;
  onBack: () => void;
  onOpenMoviePicker: () => void;
  onOpenPremium: () => void;
  onSelectMovieQuick: (movieId: string) => void;
  isOwner?: boolean;
  onExitOwner?: () => void;
}

const LOG_BUTTON_LABEL: Record<Language, string> = {
  sw: 'Log',
  en: 'Log',
};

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
  isOnline = true,
  isCheckingNetwork = false,
  onRetryNetwork,
  onChangeTranslationMode,
  onSendMessage,
  onBack,
  onOpenMoviePicker,
  onOpenPremium,
  onSelectMovieQuick,
  isOwner = false,
  onExitOwner,
}: RoomScreenProps) {
  const copy = UI_COPY[lang];
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const [logEntries, setLogEntries] = useState<RoomLogEntry[]>([]);
  const [isMobileLayout, setIsMobileLayout] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : true,
  );
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number | null;
    offsetTop: number;
  }>({ height: null, offsetTop: 0 });
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const logIdRef = useRef(1);
  const inputFocusedRef = useRef(false);
  const baselineHeightRef = useRef<number>(0);
  const prevHeightRef = useRef<number>(0);
  const prevWidthRef = useRef<number>(0);
  const keyboardOpenRef = useRef(false);
  const prevMembersRef = useRef<Map<string, RoomMember> | null>(null);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());
  const recentlySentTextsRef = useRef<string[]>([]);
  const roomCode = privateCode || mood.id;

  const appendLog = useCallback(
    (category: LogCategory, message: string) => {
      if (!isOwner) return;
      const id = logIdRef.current++;
      setLogEntries((prev) =>
        appendLogEntry(prev, { id, category, message }, MAX_LOG_ENTRIES),
      );
    },
    [isOwner],
  );

  // Immediately clear and hide log panel when exiting owner mode
  useEffect(() => {
    if (!isOwner) {
      setLogOpen(false);
      setLogEntries([]);
      prevMembersRef.current = null;
      seenMessageIdsRef.current.clear();
      recentlySentTextsRef.current = [];
    }
  }, [isOwner]);

  const handleClearLog = useCallback(() => {
    setLogEntries([]);
  }, []);

  const handleExitOwner = useCallback(() => {
    setLogOpen(false);
    setLogEntries([]);
    onExitOwner?.();
  }, [onExitOwner]);

  // Track mobile (< 1024px) breakpoint cleanly so desktop layout never receives mobile viewport styles
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileLayout(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  // Prevent background document scroll while inside the fixed mobile room view
  useEffect(() => {
    if (!isMobileLayout) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileLayout]);

  // Monitor visualViewport API (with 100dvh CSS fallback) for Android keyboard open/close
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;

    const getWidth = () => Math.round(vv ? vv.width : window.innerWidth);
    const getHeight = () => Math.round(vv ? vv.height : window.innerHeight);
    const getOffsetTop = () => Math.round(vv ? vv.offsetTop : 0);

    const initWidth = getWidth();
    const initHeight = getHeight();
    prevWidthRef.current = initWidth;
    prevHeightRef.current = initHeight;
    baselineHeightRef.current = initHeight;
    setViewportMetrics({ height: initHeight, offsetTop: getOffsetTop() });

    const handleViewportUpdate = () => {
      const nextWidth = getWidth();
      const nextHeight = getHeight();
      const nextOffsetTop = getOffsetTop();
      const prevHeight = prevHeightRef.current;

      // Orientation change or desktop window width resize resets the baseline height
      if (Math.abs(nextWidth - prevWidthRef.current) > 80) {
        prevWidthRef.current = nextWidth;
        baselineHeightRef.current = nextHeight;
        prevHeightRef.current = nextHeight;
        keyboardOpenRef.current = false;
        setIsKeyboardOpen(false);
        setViewportMetrics({ height: nextHeight, offsetTop: nextOffsetTop });
        return;
      }

      const result = detectKeyboardTransition({
        baselineHeight: baselineHeightRef.current,
        prevHeight,
        nextHeight,
        wasOpen: keyboardOpenRef.current,
        isInputFocused: inputFocusedRef.current,
      });

      baselineHeightRef.current = result.nextBaselineHeight;
      prevHeightRef.current = nextHeight;
      setViewportMetrics({ height: nextHeight, offsetTop: nextOffsetTop });

      if (result.isOpen !== keyboardOpenRef.current) {
        keyboardOpenRef.current = result.isOpen;
        setIsKeyboardOpen(result.isOpen);
      }

      if (result.logMessage) {
        appendLog('keyboard', result.logMessage);
        if (result.event === 'opened') {
          window.requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
          });
        }
      }
    };

    if (vv) {
      vv.addEventListener('resize', handleViewportUpdate);
      vv.addEventListener('scroll', handleViewportUpdate);
    }
    window.addEventListener('resize', handleViewportUpdate);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', handleViewportUpdate);
        vv.removeEventListener('scroll', handleViewportUpdate);
      }
      window.removeEventListener('resize', handleViewportUpdate);
    };
  }, [appendLog]);

  // Log room code on join / switch (owner mode only)
  useEffect(() => {
    if (!isOwner) return;
    const label = isPrivate && privateName ? `${privateName} (${roomCode})` : roomCode;
    appendLog(
      'room',
      `Room code: ${roomCode} | name="${label}" | mode=${isPrivate ? 'private' : 'public'} | ws=${wsConnected ? 'connected' : 'offline'}`,
    );
    return () => {
      appendLog('room', `Left room: ${roomCode}`);
    };
  }, [isOwner, roomCode, isPrivate, privateName, appendLog]);

  // Log WebSocket connection transitions (owner mode only)
  const prevWsRef = useRef<boolean>(wsConnected);
  useEffect(() => {
    if (!isOwner) {
      prevWsRef.current = wsConnected;
      return;
    }
    if (prevWsRef.current !== wsConnected) {
      prevWsRef.current = wsConnected;
      appendLog('room', `Connection status: ${wsConnected ? 'connected' : 'offline'} (room=${roomCode})`);
    }
  }, [isOwner, wsConnected, roomCode, appendLog]);

  // Log members joining and leaving (owner mode only)
  useEffect(() => {
    if (!isOwner) return;
    const currentMap = new Map<string, RoomMember>();
    for (const member of members) {
      currentMap.set(member.id, member);
    }

    const prevMap = prevMembersRef.current;
    if (prevMap === null) {
      for (const member of members) {
        const who = member.isSelf ? `${member.name} (you)` : member.name;
        appendLog('member', `User joined: ${who} (${member.city}) [id=${member.id}]`);
      }
    } else {
      for (const [id, member] of currentMap) {
        if (!prevMap.has(id)) {
          const who = member.isSelf ? `${member.name} (you)` : member.name;
          appendLog('member', `User joined: ${who} (${member.city}) [id=${id}]`);
        }
      }
      for (const [id, member] of prevMap) {
        if (!currentMap.has(id)) {
          const who = member.isSelf ? `${member.name} (you)` : member.name;
          appendLog('member', `User left: ${who} [id=${id}]`);
        }
      }
    }

    prevMembersRef.current = currentMap;
  }, [isOwner, members, appendLog]);

  // Log every chat message received (owner mode only)
  useEffect(() => {
    if (!isOwner) return;
    const seen = seenMessageIdsRef.current;
    for (const msg of messages) {
      if (seen.has(msg.id)) continue;
      seen.add(msg.id);

      const text = msg.originalText;
      if (msg.senderId === currentUserId) {
        const sentIdx = recentlySentTextsRef.current.indexOf(text);
        if (sentIdx !== -1) {
          recentlySentTextsRef.current.splice(sentIdx, 1);
          continue;
        }
        appendLog('chat', `Message sent (synced): You: "${text}"`);
      } else if (msg.isSystem) {
        appendLog('chat', `System message: "${text}"`);
      } else {
        appendLog('chat', `Message received: ${msg.senderName}: "${text}"`);
      }
    }
  }, [isOwner, messages, currentUserId, appendLog]);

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
    recentlySentTextsRef.current.push(check.value);
    appendLog('chat', `Message sent: You: "${check.value}"`);
    onSendMessage(check.value);
    setDraft('');
  };

  const title = isPrivate && privateName ? privateName : mood.roomTitle[lang];

  const mobileShellStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!isMobileLayout) return undefined;
    return {
      height: viewportMetrics.height ? `${viewportMetrics.height}px` : '100dvh',
      top: `${viewportMetrics.offsetTop}px`,
    };
  }, [isMobileLayout, viewportMetrics.height, viewportMetrics.offsetTop]);

  return (
    <>
      <div
        style={mobileShellStyle}
        data-testid="room-screen-shell"
        data-keyboard-open={isKeyboardOpen ? 'true' : 'false'}
        className="fixed inset-x-0 z-40 h-[100dvh] flex flex-col bg-[#0B1221] overflow-hidden px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:static lg:inset-auto lg:z-auto lg:h-auto lg:overflow-visible lg:block lg:max-w-6xl lg:mx-auto lg:px-8 lg:pt-4 lg:pb-10"
      >
        {/* Compact Room Subheader */}
        <div
          className={`shrink-0 flex items-center justify-between gap-2 ${
            isKeyboardOpen ? 'mb-1.5 lg:mb-4' : 'mb-2 lg:mb-4'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              className={`rounded-xl bg-[#141F36] hover:bg-[#1A2742] border border-white/8 text-[#F4F1EA] flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                isKeyboardOpen
                  ? 'min-h-[36px] min-w-[36px] px-2 lg:min-h-[44px] lg:min-w-[44px] lg:px-3'
                  : 'min-h-[40px] min-w-[40px] px-2.5 lg:min-h-[44px] lg:min-w-[44px] lg:px-3'
              }`}
              aria-label={copy.roomBack}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm font-medium hidden sm:inline">{copy.roomBack}</span>
            </button>
            <div className="min-w-0">
              <h1
                className={`font-display font-semibold text-[#F4F1EA] truncate leading-tight ${
                  isKeyboardOpen ? 'text-base lg:text-2xl' : 'text-lg sm:text-xl lg:text-2xl'
                }`}
              >
                {title}
              </h1>
              <p
                className={`text-[11px] sm:text-xs text-[#9AA8C4] truncate tabular-nums ${
                  isKeyboardOpen ? 'hidden lg:block' : 'block'
                }`}
              >
                {mood.label[lang]} <span aria-hidden="true">·</span> {members.length} {copy.roomCapacitySuffix}
                {privateCode ? (
                  <>
                    {' '}<span aria-hidden="true">·</span> {copy.privateCodeLabel}:{' '}
                    <span className="text-[#F2C15A] font-medium tracking-wider">{privateCode}</span>
                  </>
                ) : null}
                {' '}<span aria-hidden="true">·</span>{' '}
                <span data-testid="room-network-status">
                  {isOnline ? copy.wsLive : copy.wsOffline}
                </span>
              </p>
            </div>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              data-testid="room-log-button"
              aria-label={LOG_BUTTON_LABEL[lang]}
              className={`rounded-xl bg-[#141F36] hover:bg-[#1A2742] border border-white/12 text-[#F2C15A] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                isKeyboardOpen ? 'min-h-[34px] px-2.5 lg:min-h-[40px] lg:px-3' : 'min-h-[36px] px-2.5 lg:min-h-[40px] lg:px-3'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>{LOG_BUTTON_LABEL[lang]}</span>
              {logEntries.length > 0 && (
                <span className="text-[10px] font-mono tabular-nums text-[#C4CEE0]">
                  {logEntries.length}
                </span>
              )}
            </button>
          )}
        </div>

        {!isOnline && onRetryNetwork && (
          <div
            role="status"
            aria-live="polite"
            data-testid="room-offline-banner"
            className={`shrink-0 flex items-center justify-between gap-2 rounded-xl bg-[#141F36] border border-[#F2C15A]/30 px-3 py-1.5 ${
              isKeyboardOpen ? 'mb-1.5 lg:mb-3' : 'mb-2 lg:mb-3'
            }`}
          >
            <span className="text-xs font-medium text-[#F4F1EA] whitespace-nowrap">
              {copy.wsOffline}
            </span>
            <button
              type="button"
              onClick={onRetryNetwork}
              disabled={isCheckingNetwork}
              data-testid="room-offline-retry-button"
              className="min-h-[30px] px-3 rounded-lg bg-[#F2C15A] hover:bg-[#F7CE72] disabled:opacity-60 text-[#0B1221] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#F4F1EA]"
            >
              <RefreshCw className={`w-3 h-3 ${isCheckingNetwork ? 'animate-spin' : ''}`} />
              <span>{copy.networkRetry}</span>
            </button>
          </div>
        )}

        {/* Main Layout: viewport-fitted flex column on mobile (sticky player -> chat), 2-column desktop */}
        <div className="flex-1 min-h-0 flex flex-col gap-2 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
          {/* Left column: Movie + 5 people + Sponsor note (non-premium) */}
          <div className="contents lg:col-span-6 xl:col-span-7 lg:flex lg:flex-col lg:gap-4">
            <div className="sticky top-0 lg:top-[68px] z-30 shrink-0 bg-[#0B1221]">
              <MoviePlayer
                movie={movie}
                lang={lang}
                isPremium={isPremium}
                onOpenPicker={onOpenMoviePicker}
                compact={isMobileLayout && isKeyboardOpen}
                onLog={isOwner ? appendLog : undefined}
              />
            </div>

            {/* 5 People in the Room (hidden on mobile while keyboard is open so video + chat stay visible) */}
            <section
              aria-label={copy.roomMembersTitle}
              className={`rounded-2xl bg-[#141F36] border border-white/8 shrink-0 ${
                isKeyboardOpen ? 'hidden lg:block lg:p-4' : 'px-3 py-2 lg:p-4'
              }`}
            >
              <div className="hidden lg:flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F1EA]">
                  <Users className="w-4 h-4 text-[#F2C15A]" />
                  <span>{copy.roomMembersTitle}</span>
                </div>
                <span className="text-xs text-[#9AA8C4] tabular-nums">
                  {members.length} {copy.roomCapacitySuffix}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:gap-3" data-testid="room-members">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col items-center text-center min-w-0"
                  >
                    <div
                      className={`relative w-9 h-9 lg:w-12 lg:h-12 rounded-full flex items-center justify-center text-xs lg:text-sm font-semibold text-[#F4F1EA] shrink-0 ${
                        member.isSelf ? 'ring-2 ring-[#F2C15A]' : 'border border-white/10'
                      }`}
                      style={{ backgroundColor: member.avatarTone }}
                    >
                      {member.avatarInitials}
                      {member.isPremium && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 lg:w-4 lg:h-4 rounded-full bg-[#0B1221] border border-[#F2C15A]/60 flex items-center justify-center"
                          title={copy.perkBadgeTitle}
                        >
                          <GoldStarIcon className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-[11px] lg:text-xs font-medium text-[#F4F1EA] truncate w-full">
                      {member.isSelf ? copy.youLabel : member.name}
                    </span>
                    <span className="text-[11px] text-[#9AA8C4] truncate w-full hidden lg:block">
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

            {/* Gentle Sponsor Banner (removed when user has Mstar Premium; hidden on mobile when keyboard is open) */}
            {!isPremium && (
              <aside
                aria-label={copy.adTitle}
                data-testid="room-ad-banner"
                className={`rounded-2xl bg-[#101A30] border border-[#F2C15A]/20 shrink-0 ${
                  isKeyboardOpen
                    ? 'hidden lg:flex lg:flex-row lg:items-center lg:justify-between lg:gap-3 lg:px-4 lg:py-3.5'
                    : 'px-3 py-2 lg:px-4 lg:py-3.5 flex items-center justify-between gap-2.5'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[11px] lg:text-xs font-medium text-[#F2C15A] truncate">
                    {copy.adTitle}
                  </p>
                  <p className="hidden lg:block text-sm text-[#C4CEE0] mt-0.5 leading-snug">
                    {copy.adBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenPremium}
                  className="min-h-[32px] lg:min-h-[40px] px-3 lg:px-4 rounded-xl bg-[#F2C15A]/15 hover:bg-[#F2C15A]/25 text-[11px] lg:text-xs font-semibold text-[#F2C15A] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {copy.adCta}
                </button>
              </aside>
            )}
          </div>

          {/* Right column: Live Chat + Auto-translation toggle */}
          <section
            aria-label={copy.chatTitle}
            className="flex-1 min-h-0 lg:flex-none lg:col-span-6 xl:col-span-5 rounded-2xl bg-[#141F36] border border-white/8 flex flex-col lg:h-[calc(100dvh-160px)] lg:min-h-[560px] lg:max-h-[720px] overflow-hidden"
          >
            {/* Chat Header + Auto-translation toggle */}
            <div
              className={`shrink-0 border-b border-white/8 flex flex-col ${
                isKeyboardOpen ? 'px-2.5 py-1.5 gap-1.5 lg:p-4 lg:gap-3' : 'px-3 py-2.5 gap-2 lg:p-4 lg:gap-3'
              }`}
            >
              <div
                className={`items-center justify-between gap-2 ${
                  isKeyboardOpen ? 'hidden lg:flex' : 'flex'
                }`}
              >
                <h2 className="font-display font-semibold text-[#F4F1EA] whitespace-nowrap text-base lg:text-lg">
                  {copy.chatTitle}
                </h2>
                <span className="flex items-center gap-1.5 text-[11px] lg:text-xs text-[#9AA8C4] whitespace-nowrap">
                  <Languages className="w-3.5 h-3.5 text-[#F2C15A]" />
                  <span>{copy.translateLabel}</span>
                </span>
              </div>

              {/* Interactive Segmented Translation Control */}
              <div
                role="group"
                aria-label={copy.translateLabel}
                className="grid grid-cols-3 gap-1 p-0.5 lg:p-1 rounded-xl bg-[#0B1221]"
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
                      className={`rounded-lg text-[11px] lg:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A] ${
                        isKeyboardOpen ? 'min-h-[28px] px-1.5 lg:min-h-[36px] lg:px-2' : 'min-h-[32px] px-2 lg:min-h-[36px]'
                      } ${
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

              <p
                className={`text-[11px] text-[#9AA8C4] ${
                  isKeyboardOpen ? 'hidden lg:block' : 'hidden sm:block'
                }`}
              >
                {translationMode === 'sw'
                  ? copy.translateHintSw
                  : translationMode === 'en'
                    ? copy.translateHintEn
                    : copy.translateHintOrig}
              </p>
            </div>

            {/* Messages Scroll Area */}
            <div
              className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 lg:px-4 lg:py-4 space-y-2.5 lg:space-y-4 mstar-scroll"
              data-testid="chat-messages"
            >
              {messages.length === 0 ? (
                <p className="text-sm text-[#9AA8C4] text-center py-6">{copy.chatEmpty}</p>
              ) : (
                messages.map((msg) => {
                  const isSelf = msg.senderId === currentUserId;
                  const display = getMessageDisplayText(msg, translationMode);
                  const isTranslating = Boolean(translatingIds[msg.id]);
                  const hasError = Boolean(translationErrors[msg.id]);

                  if (msg.isSystem) {
                    return (
                      <div key={msg.id} className="text-center py-0.5">
                        <p className="text-xs text-[#9AA8C4]">{display.text}</p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-2 lg:gap-2.5 ${isSelf ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <div
                        className="w-7 h-7 lg:w-8 lg:h-8 rounded-full flex items-center justify-center text-[11px] lg:text-xs font-semibold text-[#F4F1EA] shrink-0 mt-0.5"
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
                        <div className="flex items-center gap-1.5 mb-0.5 lg:mb-1 text-[11px] lg:text-xs text-[#9AA8C4]">
                          <span className="font-medium text-[#E5E2DA]">
                            {isSelf ? copy.youLabel : msg.senderName}
                          </span>
                          {msg.senderIsPremium && (
                            <GoldStarBadge title={copy.perkBadgeTitle} />
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-[10px] lg:text-[11px]">{msg.timestamp}</span>
                        </div>

                        <div
                          className={`rounded-2xl px-3 py-2 lg:px-3.5 lg:py-2.5 text-sm leading-snug lg:leading-relaxed break-words ${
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

            {/* Chat Composer pinned directly above keyboard */}
            <form
              onSubmit={handleSend}
              className="shrink-0 p-2 lg:p-3 border-t border-white/8 bg-[#101A30]/95 flex flex-col gap-1"
            >
              <div className="flex items-center gap-2">
                <label htmlFor="mstar-chat-input" className="sr-only">
                  {copy.chatPlaceholder}
                </label>
                <input
                  id="mstar-chat-input"
                  type="text"
                  value={draft}
                  onFocus={() => {
                    inputFocusedRef.current = true;
                    window.requestAnimationFrame(() => {
                      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
                    });
                  }}
                  onBlur={() => {
                    inputFocusedRef.current = false;
                  }}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (draftError) setDraftError('');
                  }}
                  placeholder={copy.chatPlaceholder}
                  maxLength={400}
                  className="flex-1 min-w-0 min-h-[42px] lg:min-h-[44px] px-3.5 rounded-xl bg-[#0B1221] border border-white/10 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label={copy.chatSend}
                  className="min-h-[42px] lg:min-h-[44px] px-3.5 lg:px-4 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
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

      {/* Live Debug Log Panel (owner mode only; sibling so opening/closing never unmounts MoviePlayer) */}
      {isOwner && (
        <RoomLogPanel
          open={logOpen}
          lang={lang}
          roomLabel={roomCode}
          entries={logEntries}
          onClear={handleClearLog}
          onClose={() => setLogOpen(false)}
          onExitOwner={handleExitOwner}
        />
      )}
    </>
  );
}
