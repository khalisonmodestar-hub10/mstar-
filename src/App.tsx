import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe, Home, MessageCircle, Star } from 'lucide-react';
import { MOODS, MOVIES, ROOM_COMPANIONS, SEED_MESSAGES, UI_COPY } from './shared/mstarData.ts';
import {
  appendUniqueMessage,
  buildRoomRoster,
  detectLikelyLanguage,
  formatShortClock,
  generateRoomCode,
  getInitials,
  getMessageDisplayText,
  mergeMessageTranslation,
} from './shared/mstarLogic.ts';
import type {
  AppScreen,
  ChatMessage,
  ChatTranslationMode,
  ClientToServerEvent,
  Language,
  MoodId,
  RoomMember,
  ServerToClientEvent,
} from './shared/types.ts';
import { HomeScreen } from './components/HomeScreen.tsx';
import { LanguageScreen } from './components/LanguageScreen.tsx';
import { OfflineBanner } from './components/OfflineBanner.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { GoldStarBadge, MstarLogo } from './components/MstarLogo.tsx';
import { MoviePickerModal, PrivateRoomModal } from './components/Modals.tsx';
import { PremiumScreen } from './components/PremiumScreen.tsx';
import { RoomScreen } from './components/RoomScreen.tsx';
import { useNetworkStatus } from './hooks/useNetworkStatus.ts';
import {
  OWNER_LONG_PRESS_MS,
  checkOwnerPin,
  readOwnerMode,
  writeOwnerMode,
} from './utils/ownerMode.ts';

const STORAGE_KEYS = {
  lang: 'mstar_lang',
  langChosen: 'mstar_lang_chosen',
  name: 'mstar_display_name',
  userId: 'mstar_user_id',
  premium: 'mstar_is_premium',
};

function getInitialUserId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.userId);
    if (existing) return existing;
    const created = `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(STORAGE_KEYS.userId, created);
    return created;
  } catch {
    return `user-${Math.random().toString(36).slice(2, 9)}`;
  }
}

export default function App() {
  const [userId] = useState<string>(() => getInitialUserId());

  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.lang);
      return saved === 'sw' || saved === 'en' ? saved : 'sw';
    } catch {
      return 'sw';
    }
  });

  const [screen, setScreen] = useState<AppScreen>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'home';
      const chosen = localStorage.getItem(STORAGE_KEYS.langChosen);
      return chosen === '1' ? 'home' : 'language';
    } catch {
      return 'language';
    }
  });

  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.name) || 'Lina';
    } catch {
      return 'Lina';
    }
  });

  const [isPremium, setIsPremium] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.premium) === '1';
    } catch {
      return false;
    }
  });

  const [isOwner, setIsOwner] = useState<boolean>(() => readOwnerMode());
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  // Active room state
  const [activeMoodId, setActiveMoodId] = useState<MoodId>('lonely');
  const [activeRoomId, setActiveRoomId] = useState<string>('mood-lonely');
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [privateRoomName, setPrivateRoomName] = useState<string | undefined>(undefined);
  const [privateRoomCode, setPrivateRoomCode] = useState<string | undefined>(undefined);
  const [activeMovieId, setActiveMovieId] = useState<string>(MOODS[0].defaultMovieId);
  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>(SEED_MESSAGES.lonely);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>(() =>
    buildRoomRoster(
      ROOM_COMPANIONS.lonely,
      [
        {
          id: userId,
          name: displayName,
          city: 'Night Sky',
          avatarInitials: getInitials(displayName),
          avatarTone: '#3A526B',
          isPremium,
          isSelf: true,
        },
      ],
      userId,
      5,
    ),
  );

  // Translation state
  const [translationMode, setTranslationMode] = useState<ChatTranslationMode>('original');
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [translationErrors, setTranslationErrors] = useState<Record<string, boolean>>({});

  // Modals & toast
  const [moviePickerOpen, setMoviePickerOpen] = useState(false);
  const [privateModalOpen, setPrivateModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Live WebSocket connection & real origin reachability ping
  const [wsConnected, setWsConnected] = useState(false);
  const {
    isOnline: isNetworkOnline,
    isChecking: isCheckingNetwork,
    checkNow: retryNetworkCheck,
  } = useNetworkStatus();
  const wsRef = useRef<WebSocket | null>(null);
  const activeRoomRef = useRef<{
    roomId: string;
    moodId: MoodId;
    privateName?: string;
    privateCode?: string;
  }>({
    roomId: 'mood-lonely',
    moodId: 'lonely',
  });

  const copy = UI_COPY[lang];
  const activeMood = useMemo(
    () => MOODS.find((m) => m.id === activeMoodId) ?? MOODS[0],
    [activeMoodId],
  );
  const activeMovie = useMemo(
    () => MOVIES.find((m) => m.id === activeMovieId) ?? MOVIES[0],
    [activeMovieId],
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const sendWs = useCallback((payload: ClientToServerEvent) => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  // Connect WebSocket once and keep active room synced
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (closed) {
          ws.close();
          return;
        }
        setWsConnected(true);
        const current = activeRoomRef.current;
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: current.roomId,
            moodId: current.moodId,
            privateName: current.privateName,
            privateCode: current.privateCode,
            user: {
              id: userId,
              name: displayName,
              city: lang === 'sw' ? 'Usiku' : 'Night Sky',
              isPremium,
              preferredLang: lang,
            },
          } satisfies ClientToServerEvent),
        );
      };

      ws.onmessage = (event) => {
        let data: ServerToClientEvent;
        try {
          data = JSON.parse(event.data) as ServerToClientEvent;
        } catch {
          return;
        }

        if (data.type === 'room:state' && data.state) {
          if (data.state.roomId !== activeRoomRef.current.roomId) return;
          setActiveMovieId(data.state.movieId);
          setRoomMembers(data.state.members);
          setRoomMessages(data.state.messages);
          return;
        }

        if (data.type === 'room:members' && data.members && data.roomId === activeRoomRef.current.roomId) {
          setRoomMembers(data.members);
          return;
        }

        if (data.type === 'room:movie' && data.movieId && data.roomId === activeRoomRef.current.roomId) {
          setActiveMovieId(data.movieId);
          return;
        }

        if (
          (data.type === 'room:message' || data.type === 'room:message_updated') &&
          data.message &&
          data.roomId === activeRoomRef.current.roomId
        ) {
          const incoming = data.message;
          setRoomMessages((prev) => appendUniqueMessage(prev, incoming));
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2400);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    }

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
    // Initial connection lifecycle; dynamic profile updates flow via member:update below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Keep server room member synced when user edits name or toggles Premium
  useEffect(() => {
    setRoomMembers((prev) =>
      prev.map((m) =>
        m.isSelf || m.id === userId
          ? {
              ...m,
              name: displayName,
              avatarInitials: getInitials(displayName),
              isPremium,
            }
          : m,
      ),
    );
    sendWs({
      type: 'member:update',
      user: {
        id: userId,
        name: displayName,
        city: lang === 'sw' ? 'Usiku' : 'Night Sky',
        isPremium,
        preferredLang: lang,
      },
    });
  }, [displayName, isPremium, lang, sendWs, userId]);

  // On-demand Gemini translation when switching to Kiswahili or English mode
  useEffect(() => {
    if (translationMode === 'original') return;
    const targetLang = translationMode;

    const pending = roomMessages.filter((msg) => {
      const display = getMessageDisplayText(msg, targetLang);
      return display.needsTranslation && !translatingIds[msg.id] && !translationErrors[msg.id];
    });

    if (pending.length === 0) return;

    pending.forEach((msg) => {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
      fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.originalText,
          sourceLang: msg.originalLang,
          targetLang,
        }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('Translation failed');
          return res.json() as Promise<{ translatedText: string }>;
        })
        .then((data) => {
          if (data.translatedText) {
            setRoomMessages((prev) =>
              mergeMessageTranslation(prev, msg.id, targetLang, data.translatedText),
            );
          }
        })
        .catch(() => {
          setTranslationErrors((prev) => ({ ...prev, [msg.id]: true }));
        })
        .finally(() => {
          setTranslatingIds((prev) => {
            const next = { ...prev };
            delete next[msg.id];
            return next;
          });
        });
    });
  }, [roomMessages, translationMode, translatingIds, translationErrors]);

  const handleSelectLanguage = (nextLang: Language) => {
    setLang(nextLang);
    try {
      localStorage.setItem(STORAGE_KEYS.lang, nextLang);
      localStorage.setItem(STORAGE_KEYS.langChosen, '1');
    } catch {
      // Ignore storage errors
    }
    setScreen('home');
  };

  const handleToggleLanguage = () => {
    const nextLang: Language = lang === 'sw' ? 'en' : 'sw';
    setLang(nextLang);
    try {
      localStorage.setItem(STORAGE_KEYS.lang, nextLang);
      localStorage.setItem(STORAGE_KEYS.langChosen, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveName = (nextName: string) => {
    setDisplayName(nextName);
    try {
      localStorage.setItem(STORAGE_KEYS.name, nextName);
    } catch {
      // Ignore storage errors
    }
  };

  const handleOpenMoodRoom = (moodId: MoodId) => {
    const moodDef = MOODS.find((m) => m.id === moodId) ?? MOODS[0];
    const roomId = `mood-${moodId}`;
    setActiveMoodId(moodId);
    setActiveRoomId(roomId);
    setIsPrivateRoom(false);
    setPrivateRoomName(undefined);
    setPrivateRoomCode(undefined);
    setActiveMovieId(moodDef.defaultMovieId);
    setTranslationErrors({});
    setRoomMessages(SEED_MESSAGES[moodId]);
    setRoomMembers(
      buildRoomRoster(
        ROOM_COMPANIONS[moodId],
        [
          {
            id: userId,
            name: displayName,
            city: lang === 'sw' ? 'Usiku' : 'Night Sky',
            avatarInitials: getInitials(displayName),
            avatarTone: '#3A526B',
            isPremium,
            isSelf: true,
          },
        ],
        userId,
        5,
      ),
    );
    activeRoomRef.current = { roomId, moodId };
    sendWs({
      type: 'room:join',
      roomId,
      moodId,
      user: {
        id: userId,
        name: displayName,
        city: lang === 'sw' ? 'Usiku' : 'Night Sky',
        isPremium,
        preferredLang: lang,
      },
    });
    setScreen('room');
  };

  const handleCreatePrivateRoom = async (payload: {
    name: string;
    moodId: MoodId;
    movieId: string;
  }) => {
    let code = generateRoomCode();
    let roomId = `priv-${code.toLowerCase()}`;

    try {
      const res = await fetch('/api/rooms/private', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const snapshot = (await res.json()) as { roomId: string; privateCode?: string };
        roomId = snapshot.roomId;
        code = snapshot.privateCode || code;
      }
    } catch {
      // Fallback to local room code if offline
    }

    setActiveMoodId(payload.moodId);
    setActiveRoomId(roomId);
    setIsPrivateRoom(true);
    setPrivateRoomName(payload.name);
    setPrivateRoomCode(code);
    setActiveMovieId(payload.movieId);
    setTranslationErrors({});
    setRoomMessages([
      {
        id: `priv-welcome-${roomId}`,
        roomId,
        senderId: 'mstar',
        senderName: 'Mstar',
        senderInitials: 'MS',
        senderTone: '#2F4D7A',
        senderIsPremium: true,
        originalText: 'Welcome to your private night room. Share the room code with close friends.',
        originalLang: 'en',
        translations: {
          sw: 'Karibu kwenye chumba chako binafsi cha usiku. Shiriki namba ya chumba na marafiki wa karibu.',
          en: 'Welcome to your private night room. Share the room code with close friends.',
        },
        timestamp: formatShortClock(),
        isSystem: true,
      },
    ]);
    setRoomMembers([
      {
        id: userId,
        name: displayName,
        city: lang === 'sw' ? 'Usiku' : 'Night Sky',
        avatarInitials: getInitials(displayName),
        avatarTone: '#3A526B',
        isPremium,
        isSelf: true,
      },
    ]);

    activeRoomRef.current = {
      roomId,
      moodId: payload.moodId,
      privateName: payload.name,
      privateCode: code,
    };

    sendWs({
      type: 'room:join',
      roomId,
      moodId: payload.moodId,
      privateName: payload.name,
      privateCode: code,
      user: {
        id: userId,
        name: displayName,
        city: lang === 'sw' ? 'Usiku' : 'Night Sky',
        isPremium,
        preferredLang: lang,
      },
    });
    setScreen('room');
  };

  const handleSendMessage = (text: string) => {
    const sent = sendWs({
      type: 'chat:send',
      roomId: activeRoomId,
      text,
      originalLang: lang,
    });

    if (!sent) {
      const detectedLang = detectLikelyLanguage(text, lang);
      const localMsg: ChatMessage = {
        id: `local-${Date.now()}`,
        roomId: activeRoomId,
        senderId: userId,
        senderName: displayName,
        senderInitials: getInitials(displayName),
        senderTone: '#3A526B',
        senderIsPremium: isPremium,
        originalText: text,
        originalLang: detectedLang,
        translations: { [detectedLang]: text },
        timestamp: formatShortClock(),
      };
      setRoomMessages((prev) => appendUniqueMessage(prev, localMsg));
    }
  };

  const handleChangeMovie = (movieId: string) => {
    const target = MOVIES.find((m) => m.id === movieId);
    if (!target) return;
    if (target.premiumOnly && !isPremium) {
      setScreen('premium');
      return;
    }
    setActiveMovieId(movieId);
    sendWs({
      type: 'room:change_movie',
      roomId: activeRoomId,
      movieId,
    });
  };

  const handleChangeTranslationMode = (mode: ChatTranslationMode) => {
    setTranslationErrors({});
    setTranslationMode(mode);
  };

  const handleActivatePremium = () => {
    setIsPremium(true);
    try {
      localStorage.setItem(STORAGE_KEYS.premium, '1');
    } catch {
      // Ignore storage errors
    }
    setToast(copy.premiumWelcomeBanner);
  };

  const handleCancelPremium = () => {
    setIsPremium(false);
    try {
      localStorage.setItem(STORAGE_KEYS.premium, '0');
    } catch {
      // Ignore storage errors
    }
  };

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearLongPress();
    };
  }, [clearLongPress]);

  const handleLogoPointerDown = () => {
    longPressFiredRef.current = false;
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressFiredRef.current = true;
      setPinDraft('');
      setPinPromptOpen(true);
    }, OWNER_LONG_PRESS_MS);
  };

  const handleLogoClick = () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    setScreen('home');
  };

  const handlePinSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (checkOwnerPin(pinDraft)) {
      writeOwnerMode(true);
      setIsOwner(true);
    }
    setPinDraft('');
    setPinPromptOpen(false);
  };

  const handleExitOwner = useCallback(() => {
    writeOwnerMode(false);
    setIsOwner(false);
  }, []);

  if (screen === 'language') {
    return (
      <LanguageScreen
        currentLang={lang}
        onSelectLanguage={handleSelectLanguage}
      />
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[#0B1221] text-[#F4F1EA]">
      {/* Compact Top Bar (<= 52px mobile, clean 3-zone contract desktop, notch-safe in standalone PWA) */}
      <header className="sticky top-0 z-30 pt-safe bg-[#0B1221]/90 backdrop-blur-md border-b border-white/8">
        <div className="max-w-6xl mx-auto h-[52px] sm:h-[60px] px-4 sm:px-6 lg:px-8 px-safe flex items-center justify-between gap-3 sm:gap-6">
          <button
            type="button"
            onClick={handleLogoClick}
            onPointerDown={handleLogoPointerDown}
            onPointerUp={clearLongPress}
            onPointerLeave={clearLongPress}
            onPointerCancel={clearLongPress}
            onContextMenu={(event) => {
              if (longPressTimerRef.current !== null || longPressFiredRef.current) {
                event.preventDefault();
              }
            }}
            data-testid="mstar-header-logo"
            className="flex items-center cursor-pointer whitespace-nowrap shrink-0 select-none touch-manipulation focus-visible:outline-2 focus-visible:outline-[#F2C15A] rounded-lg"
            aria-label={copy.brand}
          >
            <MstarLogo size="sm" />
          </button>

          {/* Desktop concise text navigation */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setScreen('home')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                screen === 'home' ? 'text-[#F2C15A]' : 'text-[#C4CEE0] hover:text-[#F4F1EA]'
              }`}
            >
              {copy.navHome}
            </button>
            <button
              type="button"
              onClick={() => setScreen('room')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                screen === 'room' ? 'text-[#F2C15A]' : 'text-[#C4CEE0] hover:text-[#F4F1EA]'
              }`}
            >
              {copy.navRoom}
            </button>
            <button
              type="button"
              onClick={() => setScreen('premium')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                screen === 'premium' ? 'text-[#F2C15A]' : 'text-[#C4CEE0] hover:text-[#F4F1EA]'
              }`}
            >
              <span>{copy.navPremium}</span>
              {isPremium && <GoldStarBadge title={copy.perkBadgeTitle} />}
            </button>
          </nav>

          {/* PWA Install & Language Toggle Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={handleToggleLanguage}
              aria-label={copy.switchLang}
              className="min-h-[38px] px-2.5 sm:px-3.5 rounded-xl bg-[#141F36] hover:bg-[#1A2742] border border-white/10 text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C15A]"
            >
              <Globe className="w-3.5 h-3.5 text-[#F2C15A]" />
              <span>{lang === 'sw' ? 'SW / EN' : 'EN / SW'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {screen === 'home' && (
          <HomeScreen
            lang={lang}
            displayName={displayName}
            isPremium={isPremium}
            onSaveName={handleSaveName}
            onOpenMoodRoom={handleOpenMoodRoom}
            onOpenPrivateModal={() => setPrivateModalOpen(true)}
            onOpenPremium={() => setScreen('premium')}
          />
        )}

        {screen === 'room' && (
          <RoomScreen
            lang={lang}
            mood={activeMood}
            isPrivate={isPrivateRoom}
            privateName={privateRoomName}
            privateCode={privateRoomCode}
            movie={activeMovie}
            members={roomMembers}
            messages={roomMessages}
            currentUserId={userId}
            isPremium={isPremium}
            translationMode={translationMode}
            translatingIds={translatingIds}
            translationErrors={translationErrors}
            wsConnected={wsConnected}
            isOnline={isNetworkOnline}
            isCheckingNetwork={isCheckingNetwork}
            onRetryNetwork={() => {
              void retryNetworkCheck();
            }}
            onChangeTranslationMode={handleChangeTranslationMode}
            onSendMessage={handleSendMessage}
            onBack={() => setScreen('home')}
            onOpenMoviePicker={() => setMoviePickerOpen(true)}
            onOpenPremium={() => setScreen('premium')}
            onSelectMovieQuick={handleChangeMovie}
            isOwner={isOwner}
            onExitOwner={handleExitOwner}
          />
        )}

        {screen === 'premium' && (
          <PremiumScreen
            lang={lang}
            displayName={displayName}
            isPremium={isPremium}
            onActivatePremium={handleActivatePremium}
            onCancelPremium={handleCancelPremium}
            onReturnHome={() => setScreen('home')}
          />
        )}
      </main>

      {/* Quiet desktop footer */}
      <footer className="hidden md:block border-t border-white/6 py-5">
        <div className="max-w-6xl mx-auto px-8 flex items-center justify-between text-xs text-[#9AA8C4]">
          <span>{copy.footerNote}</span>
          <span>Kiswahili <span aria-hidden="true">·</span> English</span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (58px -> combined with 52px header = 13.0% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[58px] pb-safe bg-[#0B1221]/92 backdrop-blur-md border-t border-white/10 grid grid-cols-3 items-center"
      >
        <button
          type="button"
          onClick={() => setScreen('home')}
          className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer transition-colors ${
            screen === 'home' ? 'text-[#F2C15A]' : 'text-[#9AA8C4]'
          }`}
        >
          <Home className="w-5 h-5" strokeWidth={screen === 'home' ? 2.2 : 1.7} />
          <span className="text-[10px] font-medium whitespace-nowrap">{copy.navHome}</span>
        </button>

        <button
          type="button"
          onClick={() => setScreen('room')}
          className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer transition-colors ${
            screen === 'room' ? 'text-[#F2C15A]' : 'text-[#9AA8C4]'
          }`}
        >
          <MessageCircle className="w-5 h-5" strokeWidth={screen === 'room' ? 2.2 : 1.7} />
          <span className="text-[10px] font-medium whitespace-nowrap">{copy.navRoom}</span>
        </button>

        <button
          type="button"
          onClick={() => setScreen('premium')}
          className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer transition-colors ${
            screen === 'premium' ? 'text-[#F2C15A]' : 'text-[#9AA8C4]'
          }`}
        >
          <Star
            className="w-5 h-5"
            strokeWidth={screen === 'premium' ? 2.2 : 1.7}
            fill={screen === 'premium' || isPremium ? '#F2C15A' : 'none'}
          />
          <span className="text-[10px] font-medium whitespace-nowrap">{copy.navPremium}</span>
        </button>
      </nav>

      {/* Modals */}
      <MoviePickerModal
        open={moviePickerOpen}
        lang={lang}
        currentMovieId={activeMovieId}
        isPremium={isPremium}
        onSelectMovie={handleChangeMovie}
        onGoPremium={() => setScreen('premium')}
        onClose={() => setMoviePickerOpen(false)}
      />

      <PrivateRoomModal
        open={privateModalOpen}
        lang={lang}
        onCreate={handleCreatePrivateRoom}
        onClose={() => setPrivateModalOpen(false)}
      />

      {/* Offline notice (only when origin HEAD ping truly fails) */}
      {!isNetworkOnline && screen !== 'room' && (
        <OfflineBanner
          lang={lang}
          isChecking={isCheckingNetwork}
          onRetry={() => {
            void retryNetworkCheck();
          }}
        />
      )}

      {/* Quiet confirmation toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1A2742] border border-[#F2C15A]/40 text-sm text-[#F4F1EA] shadow-lg whitespace-nowrap flex items-center gap-2"
        >
          <GoldStarBadge title={copy.perkBadgeTitle} />
          <span>{toast}</span>
        </div>
      )}

      {/* Hidden PIN prompt (no hints or owner wording) */}
      {pinPromptOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#060A14]/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="PIN"
            data-testid="pin-prompt-dialog"
            onClick={() => {
              setPinDraft('');
              setPinPromptOpen(false);
            }}
          >
            <form
              onSubmit={handlePinSubmit}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-[260px] rounded-2xl bg-[#141F36] border border-white/12 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.6)] flex flex-col gap-3"
            >
              <label htmlFor="mstar-pin-input" className="text-xs font-medium text-[#C4CEE0]">
                PIN
              </label>
              <input
                id="mstar-pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                value={pinDraft}
                onChange={(event) => setPinDraft(event.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] tracking-widest focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPinDraft('');
                    setPinPromptOpen(false);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-[#C4CEE0] cursor-pointer"
                >
                  {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="min-h-[36px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-xs font-semibold text-[#0B1221] cursor-pointer"
                >
                  OK
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
}
