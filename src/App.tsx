import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Analytics } from '@vercel/analytics/react';
import { Clapperboard, Globe, Home, MessageCircle } from 'lucide-react';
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
import { AdminDashboardScreen } from './components/AdminDashboardScreen.tsx';
import { ClipsScreen } from './components/ClipsScreen.tsx';
import { CreateUserRoomModal } from './components/CreateUserRoomModal.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { LanguageScreen } from './components/LanguageScreen.tsx';
import { GoldStarBadge, MstarLogo } from './components/MstarLogo.tsx';
import { MoviePickerModal, PrivateRoomModal } from './components/Modals.tsx';
import { type WatchProgressPayload } from './components/MoviePlayer.tsx';
import { PremiumScreen } from './components/PremiumScreen.tsx';
import { RoomScreen } from './components/RoomScreen.tsx';
import { UserRoomScreen } from './components/UserRoomScreen.tsx';
import { UsernameModal } from './components/UsernameModal.tsx';
import {
  roomsService,
  type CreateRoomInput,
  type UserRoom,
} from './services/roomsService.ts';
import { useNetworkStatus } from './hooks/useNetworkStatus.ts';
import { trackEvent } from './utils/analytics.ts';
import {
  readContinueWatching,
  writeContinueWatching,
  type ContinueWatchingEntry,
} from './utils/continueWatching.ts';
import {
  OWNER_LONG_PRESS_MS,
  verifyOwnerPin,
  writeOwnerMode,
} from './utils/ownerMode.ts';
import {
  buildRoomInviteUrl,
  getRoomSlug,
  resolveRoomInvite,
} from './utils/roomInvite.ts';
import { MSTAR_SHARE_URL, shareOrCopyLink } from './utils/share.ts';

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

function getInitialRoomInvite() {
  try {
    const params = new URLSearchParams(window.location.search);
    return resolveRoomInvite(params.get('room'));
  } catch {
    return null;
  }
}

function getHasSavedName(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_KEYS.name)?.trim());
  } catch {
    return false;
  }
}

export default function App() {
  const [userId] = useState<string>(() => getInitialUserId());
  const initialInviteRef = useRef(getInitialRoomInvite());
  const initialMoodId: MoodId = initialInviteRef.current?.moodId ?? 'lonely';
  const initialMoodDef = MOODS.find((m) => m.id === initialMoodId) ?? MOODS[0];
  const initialMovieId = initialInviteRef.current?.movieId ?? initialMoodDef.defaultMovieId;

  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.lang);
      return saved === 'sw' || saved === 'en' ? saved : 'sw';
    } catch {
      return 'sw';
    }
  });

  const [screen, setScreen] = useState<AppScreen>(() => {
    if (initialInviteRef.current) return 'room';
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'home';
      const chosen = localStorage.getItem(STORAGE_KEYS.langChosen);
      return chosen === '1' ? 'home' : 'language';
    } catch {
      return 'language';
    }
  });

  const [hasSavedName, setHasSavedName] = useState<boolean>(() => getHasSavedName());

  const [displayName, setDisplayName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.name)?.trim() || 'Mgeni';
    } catch {
      return 'Mgeni';
    }
  });

  const [continueWatching, setContinueWatching] = useState<ContinueWatchingEntry | null>(() =>
    readContinueWatching(),
  );

  // User-created watch rooms (via swappable roomsService data layer)
  const [userRooms, setUserRooms] = useState<UserRoom[]>([]);
  const [activeUserRoom, setActiveUserRoom] = useState<UserRoom | null>(null);
  const [createRoomModalOpen, setCreateRoomModalOpen] = useState(false);

  const [isPremium, setIsPremium] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.premium) === '1';
    } catch {
      return false;
    }
  });

  const [isOwner, setIsOwner] = useState<boolean>(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinError, setPinError] = useState('');
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  // Active room state (initializes straight to invited room when /?room=... is present)
  const [activeMoodId, setActiveMoodId] = useState<MoodId>(initialMoodId);
  const [activeRoomId, setActiveRoomId] = useState<string>(`mood-${initialMoodId}`);
  const [isPrivateRoom, setIsPrivateRoom] = useState(false);
  const [privateRoomName, setPrivateRoomName] = useState<string | undefined>(undefined);
  const [privateRoomCode, setPrivateRoomCode] = useState<string | undefined>(undefined);
  const [activeMovieId, setActiveMovieId] = useState<string>(initialMovieId);
  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>(SEED_MESSAGES[initialMoodId]);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>(() =>
    buildRoomRoster(
      ROOM_COMPANIONS[initialMoodId],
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
  const [toastNonce, setToastNonce] = useState(0);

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
    roomId: `mood-${initialMoodId}`,
    moodId: initialMoodId,
  });

  // Track room_opened when landing directly via a /?room=... invite link
  useEffect(() => {
    if (initialInviteRef.current) {
      trackEvent('room_opened', {
        room: getRoomSlug(initialMoodId, initialMovieId),
        source: 'invite_link',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Show exact Supabase error message in toast whenever a Supabase operation fails
  useEffect(() => {
    return roomsService.onError((message) => {
      setToast(message);
      setToastNonce((n) => n + 1);
    });
  }, []);

  // Load user-created rooms and handle /?code=123456 or /?uroom=<id> deep links
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await roomsService.listRooms();
      if (cancelled) return;
      setUserRooms(loaded);

      try {
        const params = new URLSearchParams(window.location.search);
        const targetCode = params.get('code') || params.get('uroom');
        if (targetCode) {
          const found = await roomsService.joinRoom(targetCode);
          if (!cancelled && found) {
            setActiveUserRoom(found);
            setScreen('user-room');
            trackEvent('room_opened', {
              room: found.id,
              isPrivate: found.privacy === 'private',
              source: 'invite_code',
            });
          }
        }
      } catch {
        // Ignore malformed query params
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  const wasOnlineRef = useRef<boolean>(true);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(t);
  }, [toast, toastNonce]);

  useEffect(() => {
    if (wasOnlineRef.current && !isNetworkOnline) {
      setToast('Hakuna mtandao');
    }
    wasOnlineRef.current = isNetworkOnline;
  }, [isNetworkOnline]);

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
    const trimmed = nextName.trim();
    if (!trimmed) return;
    setDisplayName(trimmed);
    setHasSavedName(true);
    try {
      localStorage.setItem(STORAGE_KEYS.name, trimmed);
    } catch {
      // Ignore storage errors
    }
  };

  const handleWatchProgress = useCallback(
    (payload: WatchProgressPayload) => {
      const saved = writeContinueWatching({
        title: payload.title,
        movieId: payload.movieId,
        roomMoodId: activeRoomRef.current.moodId,
        positionSec: payload.positionSec,
        durationSec: payload.durationSec,
        isLocalFile: payload.isLocalFile,
        updatedAt: Date.now(),
      });
      if (saved) {
        setContinueWatching(saved);
      }
    },
    [],
  );

  const handleShareApp = useCallback(async () => {
    const outcome = await shareOrCopyLink({
      title: 'Mstar',
      text:
        lang === 'sw'
          ? 'Njoo tutazame movie na kupiga stori pamoja kwenye Mstar.'
          : 'Come watch a movie and chat together on Mstar.',
      url: MSTAR_SHARE_URL,
    });
    if (outcome === 'copied') {
      setToast(lang === 'sw' ? 'Link imenakiliwa' : 'Link copied');
    }
  }, [lang]);

  const handleCreateUserRoom = useCallback(async (input: CreateRoomInput) => {
    const created = await roomsService.createRoom(input);
    const updated = await roomsService.listRooms();
    setUserRooms(updated);
    setActiveUserRoom(created);
    trackEvent('room_opened', {
      room: created.id,
      isPrivate: created.privacy === 'private',
    });
    setScreen('user-room');
    setToast(
      created.privacy === 'private' && created.inviteCode
        ? lang === 'sw'
          ? `Code: ${created.inviteCode}`
          : `Code: ${created.inviteCode}`
        : lang === 'sw'
          ? 'Chumba kimeundwa'
          : 'Room created',
    );
  }, [lang]);

  const handleOpenUserRoom = useCallback((room: UserRoom) => {
    setActiveUserRoom(room);
    trackEvent('room_opened', {
      room: room.id,
      isPrivate: room.privacy === 'private',
    });
    setScreen('user-room');
  }, []);

  const handleJoinByCode = useCallback(async (code: string): Promise<boolean> => {
    const found = await roomsService.joinRoom(code);
    if (!found) return false;
    setActiveUserRoom(found);
    trackEvent('room_opened', {
      room: found.id,
      isPrivate: found.privacy === 'private',
      source: 'code_join',
    });
    setScreen('user-room');
    return true;
  }, []);

  const handleShareUserRoom = useCallback(
    async (room: UserRoom) => {
      const origin = window.location.origin;
      const url =
        room.privacy === 'private' && room.inviteCode
          ? `${origin}/?code=${encodeURIComponent(room.inviteCode)}`
          : `${origin}/?uroom=${encodeURIComponent(room.id)}`;
      const codeNote =
        room.privacy === 'private' && room.inviteCode ? ` (Code: ${room.inviteCode})` : '';
      const outcome = await shareOrCopyLink({
        title: `Mstar · ${room.name}`,
        text:
          lang === 'sw'
            ? `Jiunge kwenye chumba "${room.name}"${codeNote}`
            : `Join room "${room.name}"${codeNote}`,
        url,
      });
      if (outcome === 'copied') {
        setToast(
          room.privacy === 'private' && room.inviteCode
            ? `Link & Code ${room.inviteCode} zimenakiliwa`
            : lang === 'sw'
              ? 'Link imenakiliwa'
              : 'Link copied',
        );
      }
    },
    [lang],
  );

  const handleDeleteUserRoom = useCallback(
    async (roomId: string) => {
      const removed = await roomsService.deleteRoom(roomId);
      if (!removed) return;
      const updated = await roomsService.listRooms();
      setUserRooms(updated);
      if (activeUserRoom?.id === roomId) {
        setActiveUserRoom(null);
        setScreen((prev) => (prev === 'user-room' ? 'home' : prev));
      }
      setToast(lang === 'sw' ? 'Chumba kimefutwa' : 'Room deleted');
    },
    [activeUserRoom, lang],
  );

  const handleShareRoom = useCallback(async () => {
    const slug = getRoomSlug(activeMoodId, activeMovieId);
    const url = buildRoomInviteUrl(window.location.origin, slug);
    const outcome = await shareOrCopyLink({
      title: `Mstar · ${activeMood.roomTitle[lang]}`,
      text:
        lang === 'sw'
          ? `Ingia chumba cha ${activeMood.roomTitle[lang]} kwenye Mstar.`
          : `Join ${activeMood.roomTitle[lang]} on Mstar.`,
      url,
    });
    if (outcome === 'copied') {
      setToast(lang === 'sw' ? 'Link ya chumba imenakiliwa' : 'Room link copied');
    }
  }, [activeMood, activeMoodId, activeMovieId, lang]);

  const handleOpenMoodRoom = (moodId: MoodId, overrideMovieId?: string) => {
    const moodDef = MOODS.find((m) => m.id === moodId) ?? MOODS[0];
    const targetMovieId = overrideMovieId ?? moodDef.defaultMovieId;
    const roomId = `mood-${moodId}`;
    setActiveMoodId(moodId);
    setActiveRoomId(roomId);
    setIsPrivateRoom(false);
    setPrivateRoomName(undefined);
    setPrivateRoomCode(undefined);
    setActiveMovieId(targetMovieId);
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
    const movieDef = MOVIES.find((m) => m.id === targetMovieId);
    if (movieDef) {
      const saved = writeContinueWatching({
        title: movieDef.title[lang],
        movieId: movieDef.id,
        roomMoodId: moodId,
        positionSec:
          continueWatching?.movieId === movieDef.id ? continueWatching.positionSec : 0,
        durationSec: movieDef.durationSec,
        isLocalFile: false,
        updatedAt: Date.now(),
      });
      if (saved) setContinueWatching(saved);
    }
    trackEvent('room_opened', {
      room: getRoomSlug(moodId, targetMovieId),
      isPrivate: false,
    });
    setScreen('room');
  };

  const handleContinueWatching = (entry: ContinueWatchingEntry) => {
    handleOpenMoodRoom(entry.roomMoodId, entry.movieId);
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
    setActiveMovieId(movieId);
    const saved = writeContinueWatching({
      title: target.title[lang],
      movieId: target.id,
      roomMoodId: activeMoodId,
      positionSec: 0,
      durationSec: target.durationSec,
      isLocalFile: false,
      updatedAt: Date.now(),
    });
    if (saved) setContinueWatching(saved);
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

  const openPinPrompt = useCallback(() => {
    setPinDraft('');
    setPinError('');
    setPinPromptOpen(true);
  }, []);

  const handleLogoPointerDown = () => {
    longPressFiredRef.current = false;
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressFiredRef.current = true;
      openPinPrompt();
    }, OWNER_LONG_PRESS_MS);
  };

  const handleLogoClick = () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    setScreen('home');
  };

  useEffect(() => {
    // Always start locked on fresh load; Owner mode/Room Log requires PIN in this session
    writeOwnerMode(false);
  }, []);

  const handlePinSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const ok = await verifyOwnerPin(pinDraft);
    if (ok) {
      setIsOwner(true);
      setAdminUnlocked(true);
      setPinDraft('');
      setPinError('');
      setPinPromptOpen(false);
      setScreen('admin');
      return;
    }
    setPinError('PIN siyo sahihi');
  };

  const handleExitOwner = useCallback(() => {
    writeOwnerMode(false);
    setIsOwner(false);
    setAdminUnlocked(false);
    setScreen((prev) => (prev === 'admin' ? 'home' : prev));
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
      {/* Compact Top Bar (hidden on Clips page for full-screen video without overlap) */}
      {screen !== 'clips' && (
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

          {/* Desktop concise text navigation (Premium hidden until payments are ready) */}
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
                screen === 'room' || screen === 'user-room'
                  ? 'text-[#F2C15A]'
                  : 'text-[#C4CEE0] hover:text-[#F4F1EA]'
              }`}
            >
              {copy.navRoom}
            </button>
            <button
              type="button"
              onClick={() => setScreen('clips')}
              data-testid="nav-clips-desktop"
              className="whitespace-nowrap shrink-0 cursor-pointer transition-colors text-[#C4CEE0] hover:text-[#F4F1EA]"
            >
              Clips
            </button>
          </nav>

          {/* Language Toggle Control */}
          <div className="flex items-center gap-2 shrink-0">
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
      )}

      {/* Main Content */}
      <main className="flex-1">
        {screen === 'home' && (
          <HomeScreen
            lang={lang}
            displayName={displayName}
            userRooms={userRooms}
            continueWatching={continueWatching}
            onSaveName={handleSaveName}
            onOpenMoodRoom={handleOpenMoodRoom}
            onOpenCreateRoom={() => setCreateRoomModalOpen(true)}
            onOpenUserRoom={handleOpenUserRoom}
            onJoinByCode={handleJoinByCode}
            onShareUserRoom={(room) => {
              void handleShareUserRoom(room);
            }}
            onDeleteUserRoom={(id) => {
              void handleDeleteUserRoom(id);
            }}
            onContinueWatching={handleContinueWatching}
            onShareApp={() => {
              void handleShareApp();
            }}
            onOpenAdmin={openPinPrompt}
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
            onOpenPremium={() => setScreen('home')}
            onSelectMovieQuick={handleChangeMovie}
            onShareRoom={() => {
              void handleShareRoom();
            }}
            onWatchProgress={handleWatchProgress}
            isOwner={isOwner && adminUnlocked}
            onExitOwner={handleExitOwner}
          />
        )}

        {screen === 'user-room' && activeUserRoom && (
          <UserRoomScreen
            room={activeUserRoom}
            movie={activeMovie}
            lang={lang}
            displayName={displayName}
            onBack={() => setScreen('home')}
            onOpenMoviePicker={() => setMoviePickerOpen(true)}
            onShareRoom={(room) => {
              void handleShareUserRoom(room);
            }}
            onWatchProgress={handleWatchProgress}
          />
        )}

        {screen === 'clips' && (
          <ClipsScreen
            lang={lang}
            displayName={displayName}
            onToast={(msg) => setToast(msg)}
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

        {screen === 'admin' && adminUnlocked && (
          <AdminDashboardScreen
            lang={lang}
            onBack={() => setScreen('home')}
            onExitAdmin={handleExitOwner}
            onDeleteRoom={handleDeleteUserRoom}
          />
        )}
      </main>

      {/* Quiet desktop footer */}
      {screen !== 'clips' && (
        <footer className="hidden md:block border-t border-white/6 py-5">
          <div className="max-w-6xl mx-auto px-8 flex items-center justify-between text-xs text-[#9AA8C4]">
            <span>{copy.footerNote}</span>
            <span>Kiswahili <span aria-hidden="true">·</span> English</span>
          </div>
        </footer>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (Nyumbani · Chumba · Clips) */}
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
            screen === 'room' || screen === 'user-room' ? 'text-[#F2C15A]' : 'text-[#9AA8C4]'
          }`}
        >
          <MessageCircle
            className="w-5 h-5"
            strokeWidth={screen === 'room' || screen === 'user-room' ? 2.2 : 1.7}
          />
          <span className="text-[10px] font-medium whitespace-nowrap">{copy.navRoom}</span>
        </button>

        <button
          type="button"
          onClick={() => setScreen('clips')}
          data-testid="nav-clips-mobile"
          className={`flex flex-col items-center justify-center h-full gap-0.5 cursor-pointer transition-colors ${
            screen === 'clips' ? 'text-[#F2C15A]' : 'text-[#9AA8C4]'
          }`}
        >
          <Clapperboard className="w-5 h-5" strokeWidth={screen === 'clips' ? 2.2 : 1.7} />
          <span className="text-[10px] font-medium whitespace-nowrap">Clips</span>
        </button>
      </nav>

      {/* Modals */}
      <CreateUserRoomModal
        open={createRoomModalOpen}
        lang={lang}
        hostName={displayName}
        onCreate={handleCreateUserRoom}
        onClose={() => setCreateRoomModalOpen(false)}
      />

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

      {/* Small top-center temporary toast (auto-hides in 3s, never covers chat input/messages) */}
      {toast && (
        <div
          role="status"
          data-testid="app-toast"
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100vw-2rem)] px-3 py-1.5 rounded-2xl bg-[#1A2742]/95 border border-[#F2C15A]/45 text-xs font-medium text-[#F4F1EA] shadow-lg text-center break-words flex items-center gap-1.5 pointer-events-none"
        >
          <GoldStarBadge title={copy.perkBadgeTitle} />
          <span>{toast}</span>
        </div>
      )}

      {/* Owner PIN prompt */}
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
              setPinError('');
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
                data-testid="pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                value={pinDraft}
                onChange={(event) => {
                  setPinDraft(event.target.value);
                  if (pinError) setPinError('');
                }}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B1221] border border-white/12 focus:border-[#F2C15A] text-sm text-[#F4F1EA] tracking-widest focus:outline-none"
              />
              {pinError && (
                <p
                  data-testid="pin-error"
                  role="alert"
                  className="text-xs font-medium text-[#F7B267]"
                >
                  {pinError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPinDraft('');
                    setPinError('');
                    setPinPromptOpen(false);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-medium text-[#C4CEE0] cursor-pointer"
                >
                  {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="pin-submit-button"
                  className="min-h-[36px] px-3.5 rounded-xl bg-[#F2C15A] hover:bg-[#F7CE72] text-xs font-semibold text-[#0B1221] cursor-pointer"
                >
                  OK
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
      {/* First-visit username prompt ("Jina lako") */}
      <UsernameModal
        open={!hasSavedName}
        lang={lang}
        onSave={handleSaveName}
      />

      {/* Vercel Analytics */}
      <Analytics />
    </div>
  );
}
