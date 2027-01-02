import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Globe, Lock, Send, Share2, Users } from 'lucide-react';
import { useMobileKeyboardViewport } from '../hooks/useMobileKeyboardViewport.ts';
import {
  getCoverOption,
  mergeUniqueMessages,
  roomsService,
  type RoomPresenceMember,
  type UserRoom,
  type UserRoomMessage,
} from '../services/roomsService.ts';
import type { Language, MovieDef } from '../shared/types.ts';
import { MoviePlayer, type WatchProgressPayload } from './MoviePlayer.tsx';

interface UserRoomScreenProps {
  room: UserRoom;
  movie: MovieDef;
  lang: Language;
  userId: string;
  displayName: string;
  onBack: () => void;
  onOpenMoviePicker: () => void;
  onShareRoom: (room: UserRoom) => void;
  onWatchProgress?: (payload: WatchProgressPayload) => void;
}

const COPY = {
  sw: {
    back: 'Rudi',
    share: 'Shiriki',
    publicTag: 'Wazi',
    privateTag: 'Binafsi',
    codeLabel: 'Code',
    memberSingular: 'mtu',
    memberPlural: 'watu',
    hostBadge: 'Mwenyeji',
    chatTitle: 'Gumzo la chumba',
    chatPlaceholder: 'Andika ujumbe…',
    chatEmpty: 'Hakuna ujumbe bado. Anzisha mazungumzo hapa.',
    send: 'Tuma',
  },
  en: {
    back: 'Back',
    share: 'Share',
    publicTag: 'Public',
    privateTag: 'Private',
    codeLabel: 'Code',
    memberSingular: 'member',
    memberPlural: 'members',
    hostBadge: 'Host',
    chatTitle: 'Room chat',
    chatPlaceholder: 'Write a message…',
    chatEmpty: 'No messages yet. Start chatting here.',
    send: 'Send',
  },
} as const;

export function UserRoomScreen({
  room,
  movie,
  lang,
  userId,
  displayName,
  onBack,
  onOpenMoviePicker,
  onShareRoom,
  onWatchProgress,
}: UserRoomScreenProps) {
  const copy = COPY[lang];
  const cover = getCoverOption(room.coverColor);
  const [messages, setMessages] = useState<UserRoomMessage[]>([]);
  const [presenceMembers, setPresenceMembers] = useState<RoomPresenceMember[]>(() => [
    { id: userId, name: displayName, joinedAt: Date.now(), isSelf: true },
  ]);
  const [draft, setDraft] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollChatToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = chatScrollRef.current;
    if (!el) return;
    if (behavior === 'smooth' && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const {
    isMobileLayout,
    isKeyboardOpen,
    viewportHeight,
    mobileShellStyle,
    setInputFocused,
  } = useMobileKeyboardViewport({
    onKeyboardOpened: () => {
      scrollChatToBottom('auto');
    },
  });

  // Ensure latest message stays in view after the shrunk container height commits
  useEffect(() => {
    if (!isMobileLayout) return;
    if (isKeyboardOpen) {
      window.scrollTo(0, 0);
      scrollChatToBottom('auto');
    }
  }, [isMobileLayout, isKeyboardOpen, viewportHeight, scrollChatToBottom]);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);

    void (async () => {
      const loaded = await roomsService.loadRoomMessages(room.id, displayName);
      if (!cancelled) {
        setMessages(loaded);
      }
    })();

    const unsubscribeMessages = roomsService.subscribeRoomMessages(
      room.id,
      (incoming) => {
        if (!cancelled) {
          setMessages((prev) => mergeUniqueMessages(prev, incoming));
        }
      },
      displayName,
    );

    const unsubscribePresence = roomsService.subscribeRoomPresence(
      room.id,
      { id: userId, name: displayName },
      (nextMembers) => {
        if (!cancelled) {
          setPresenceMembers(nextMembers);
        }
      },
    );

    return () => {
      cancelled = true;
      unsubscribeMessages();
      unsubscribePresence();
    };
  }, [room.id, userId, displayName]);

  useEffect(() => {
    scrollChatToBottom('smooth');
  }, [messages.length, scrollChatToBottom]);

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      const saved = await roomsService.sendRoomMessage(room.id, displayName, text);
      setMessages((prev) => mergeUniqueMessages(prev, saved));
    } catch {
      // Exact Supabase error is already logged and shown via toast; preserve draft so user can retry
      setDraft(text);
    }
  };

  return (
    <div
      style={mobileShellStyle}
      data-testid="user-room-screen"
      data-keyboard-open={isKeyboardOpen ? 'true' : 'false'}
      className={`fixed inset-x-0 z-40 h-[100dvh] flex flex-col bg-[#0B1221] overflow-hidden px-3 lg:static lg:inset-auto lg:z-auto lg:h-auto lg:overflow-visible lg:block lg:max-w-6xl lg:mx-auto lg:px-8 lg:pt-4 lg:pb-10 ${
        isKeyboardOpen
          ? 'pt-[max(0.25rem,env(safe-area-inset-top))] pb-[max(0.25rem,env(safe-area-inset-bottom))]'
          : 'pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]'
      }`}
    >
      {/* Room Header with cover color accent */}
      <div
        className={`shrink-0 rounded-2xl border border-white/10 flex items-center justify-between gap-2.5 lg:p-4 lg:mb-4 ${
          isKeyboardOpen ? 'px-2.5 py-1.5 mb-1.5' : 'p-3 sm:p-3.5 mb-2'
        }`}
        style={{ background: cover.gradient }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label={copy.back}
            className={`rounded-xl bg-[#0B1221]/65 hover:bg-[#0B1221]/85 border border-white/12 text-[#F4F1EA] flex items-center gap-1.5 shrink-0 cursor-pointer ${
              isKeyboardOpen
                ? 'min-h-[34px] px-2 lg:min-h-[38px] lg:px-3'
                : 'min-h-[38px] px-2.5 sm:px-3'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-xs font-medium hidden sm:inline">{copy.back}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1
                className={`font-display font-semibold text-[#F4F1EA] truncate ${
                  isKeyboardOpen ? 'text-base lg:text-xl' : 'text-lg sm:text-xl'
                }`}
              >
                {room.name}
              </h1>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: cover.hex }}
                aria-hidden="true"
              />
            </div>
            <div
              className={`flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-[#E5E2DA]/85 mt-0.5 ${
                isKeyboardOpen ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                {room.privacy === 'private' ? (
                  <Lock className="w-3 h-3 text-[#F2C15A]" />
                ) : (
                  <Globe className="w-3 h-3 text-[#F2C15A]" />
                )}
                {room.privacy === 'private' ? copy.privateTag : copy.publicTag}
              </span>
              {room.privacy === 'private' && room.inviteCode && (
                <span data-testid="user-room-code" className="font-mono font-semibold text-[#F2C15A]">
                  {copy.codeLabel}: {room.inviteCode}
                </span>
              )}
              <span className="inline-flex items-center gap-1 tabular-nums" data-testid="user-room-member-count">
                <Users className="w-3 h-3" />
                {presenceMembers.length} {presenceMembers.length === 1 ? copy.memberSingular : copy.memberPlural}
              </span>
              {room.hostName && (
                <span className="text-[#F2C15A]/90">{copy.hostBadge}: {room.hostName}</span>
              )}
            </div>
            {room.description && (
              <p
                className={`text-xs text-[#E5E2DA]/75 truncate mt-0.5 ${
                  isKeyboardOpen ? 'hidden lg:block' : 'block'
                }`}
              >
                {room.description}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onShareRoom(room)}
          data-testid="user-room-share-button"
          aria-label={copy.share}
          className={`rounded-xl bg-[#0B1221]/65 hover:bg-[#0B1221]/85 border border-white/12 text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            isKeyboardOpen
              ? 'min-h-[34px] px-2.5 lg:min-h-[38px] lg:px-3'
              : 'min-h-[38px] px-3'
          }`}
        >
          <Share2 className="w-3.5 h-3.5 text-[#F2C15A]" />
          <span className="hidden sm:inline">{copy.share}</span>
        </button>
      </div>

      {/* Main Layout: viewport-fitted flex column on mobile (sticky player -> shrinking chat), 2-column desktop */}
      <div className="flex-1 min-h-0 flex flex-col gap-2 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <div className="sticky top-0 lg:top-[68px] z-30 shrink-0 bg-[#0B1221] lg:col-span-7">
          <MoviePlayer
            movie={movie}
            lang={lang}
            isPremium={false}
            onOpenPicker={onOpenMoviePicker}
            compact={isMobileLayout && isKeyboardOpen}
            showHostControls
            onWatchProgress={onWatchProgress}
          />
        </div>

        <section
          aria-label={copy.chatTitle}
          className="flex-1 min-h-0 lg:flex-none lg:col-span-5 rounded-2xl bg-[#141F36] border border-white/8 flex flex-col lg:h-[460px] overflow-hidden"
        >
          <div
            className={`shrink-0 border-b border-white/8 ${
              isKeyboardOpen ? 'hidden lg:block px-4 py-3' : 'px-3.5 py-2.5 lg:px-4 lg:py-3'
            }`}
          >
            <h2 className="font-display text-base font-semibold text-[#F4F1EA]">
              {copy.chatTitle}
            </h2>
          </div>

          <div
            ref={chatScrollRef}
            data-testid="user-room-messages"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 lg:p-3.5 space-y-2.5 mstar-scroll"
          >
            {messages.length === 0 ? (
              <p className="text-xs text-[#9AA8C4] text-center py-6">{copy.chatEmpty}</p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isSelf ? 'items-end' : 'items-start'}`}
                >
                  <div className="text-[11px] text-[#9AA8C4] mb-0.5">
                    <span className="font-medium text-[#E5E2DA]">{msg.senderName}</span> · {msg.timestamp}
                  </div>
                  <p
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm text-[#F4F1EA] break-words ${
                      msg.isSelf
                        ? 'rounded-tr-sm bg-[#F2C15A]/18 border border-[#F2C15A]/30'
                        : 'rounded-tl-sm bg-[#0B1221]/85 border border-white/8'
                    }`}
                  >
                    {msg.text}
                  </p>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="shrink-0 p-2 lg:p-2.5 border-t border-white/8 bg-[#101A30] flex items-center gap-2"
          >
            <input
              type="text"
              value={draft}
              onFocus={() => {
                setInputFocused(true);
                window.requestAnimationFrame(() => {
                  if (isMobileLayout) window.scrollTo(0, 0);
                  scrollChatToBottom('auto');
                });
              }}
              onBlur={() => {
                setInputFocused(false);
              }}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={copy.chatPlaceholder}
              maxLength={300}
              data-testid="user-room-chat-input"
              className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl bg-[#0B1221] border border-white/10 focus:border-[#F2C15A] text-sm text-[#F4F1EA] placeholder:text-[#9AA8C4]/70 focus:outline-none"
            />
            <button
              type="submit"
              aria-label={copy.send}
              data-testid="user-room-chat-send"
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-[#0B1221] text-sm font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
