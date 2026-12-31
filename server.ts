import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { MOODS, MOVIES, ROOM_COMPANIONS, SEED_MESSAGES, AVATAR_TONES } from './src/shared/mstarData.ts';
import {
  appendUniqueMessage,
  buildRoomRoster,
  detectLikelyLanguage,
  formatShortClock,
  generateRoomCode,
  getInitials,
  mergeMessageTranslation,
  validateChatMessage,
  validatePrivateRoomName,
} from './src/shared/mstarLogic.ts';
import type {
  ChatMessage,
  ClientToServerEvent,
  Language,
  MoodId,
  RoomMember,
  RoomSnapshot,
  ServerToClientEvent,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client
const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

async function translateWithGemini(
  text: string,
  targetLang: Language,
  sourceLang?: Language,
): Promise<{ translatedText: string; sourceLang: Language }> {
  const detected = sourceLang || detectLikelyLanguage(text, targetLang === 'sw' ? 'en' : 'sw');

  if (detected === targetLang && sourceLang) {
    return { translatedText: text, sourceLang: detected };
  }

  if (!ai) {
    throw new Error('Translation service is not configured.');
  }

  const targetName = targetLang === 'sw' ? 'natural everyday Kiswahili' : 'warm natural English';
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `Translate this short chat message into ${targetName}. Return ONLY the translated message with no quotes, labels, or explanation:\n\n${text}`,
    system_instruction:
      'You are a warm, accurate Kiswahili and English translator for a friendly night-time chat app. Keep tone casual, kind, and concise. Never add commentary or quotes.',
    generation_config: {
      thinking_level: 'minimal',
    },
    store: false,
  });

  const output = interaction.output_text?.trim();
  if (!output) {
    throw new Error('Translation returned an empty response.');
  }

  return {
    translatedText: output.replace(/^["']|["']$/g, '').trim(),
    sourceLang: detected,
  };
}

interface InternalRoom {
  roomId: string;
  moodId: MoodId;
  isPrivate: boolean;
  privateName?: string;
  privateCode?: string;
  movieId: string;
  messages: ChatMessage[];
  clients: Map<WebSocket, RoomMember>;
}

const rooms = new Map<string, InternalRoom>();

function getOrCreateMoodRoom(moodId: MoodId): InternalRoom {
  const roomId = `mood-${moodId}`;
  const existing = rooms.get(roomId);
  if (existing) return existing;

  const moodDef = MOODS.find((m) => m.id === moodId) ?? MOODS[0];
  const seeded: InternalRoom = {
    roomId,
    moodId: moodDef.id,
    isPrivate: false,
    movieId: moodDef.defaultMovieId,
    messages: [...SEED_MESSAGES[moodDef.id]],
    clients: new Map(),
  };
  rooms.set(roomId, seeded);
  return seeded;
}

function getOrCreatePrivateRoom(
  roomId: string,
  moodId: MoodId,
  privateName?: string,
  privateCode?: string,
  movieId?: string,
): InternalRoom {
  const existing = rooms.get(roomId);
  if (existing) return existing;

  const moodDef = MOODS.find((m) => m.id === moodId) ?? MOODS[0];
  const welcomeMessage: ChatMessage = {
    id: `priv-welcome-${roomId}`,
    roomId,
    senderId: 'comp-amani',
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
  };

  const created: InternalRoom = {
    roomId,
    moodId: moodDef.id,
    isPrivate: true,
    privateName: privateName || moodDef.roomTitle.en,
    privateCode: privateCode || generateRoomCode(),
    movieId: movieId || moodDef.defaultMovieId,
    messages: [welcomeMessage],
    clients: new Map(),
  };
  rooms.set(roomId, created);
  return created;
}

function buildSnapshot(room: InternalRoom, currentUserId: string): RoomSnapshot {
  const companions = room.isPrivate
    ? []
    : ROOM_COMPANIONS[room.moodId] ?? ROOM_COMPANIONS.lonely;
  const connectedList = Array.from(room.clients.values());
  const members = buildRoomRoster(companions, connectedList, currentUserId, 5);
  return {
    roomId: room.roomId,
    moodId: room.moodId,
    isPrivate: room.isPrivate,
    privateName: room.privateName,
    privateCode: room.privateCode,
    movieId: room.movieId,
    members,
    messages: room.messages.slice(-80),
  };
}

function sendJson(ws: WebSocket, payload: ServerToClientEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastMembers(room: InternalRoom): void {
  const companions = room.isPrivate
    ? []
    : ROOM_COMPANIONS[room.moodId] ?? ROOM_COMPANIONS.lonely;
  const connectedList = Array.from(room.clients.values());

  for (const [socket, member] of room.clients.entries()) {
    const personalized = buildRoomRoster(companions, connectedList, member.id, 5);
    sendJson(socket, {
      type: 'room:members',
      roomId: room.roomId,
      members: personalized,
    });
  }
}

function broadcastToRoom(room: InternalRoom, payload: ServerToClientEvent): void {
  for (const socket of room.clients.keys()) {
    sendJson(socket, payload);
  }
}

function pickAvatarTone(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash)];
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, translationAvailable: Boolean(ai) });
  });

  // Server-side Gemini auto-translation endpoint
  app.post('/api/translate', async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
      const targetLang = req.body?.targetLang === 'sw' || req.body?.targetLang === 'en'
        ? (req.body.targetLang as Language)
        : null;
      const sourceLang = req.body?.sourceLang === 'sw' || req.body?.sourceLang === 'en'
        ? (req.body.sourceLang as Language)
        : undefined;

      const validated = validateChatMessage(rawText);
      if (!validated.ok || !targetLang) {
        res.status(400).json({ error: 'Invalid translation request.' });
        return;
      }

      const result = await translateWithGemini(validated.value, targetLang, sourceLang);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Translation failed.';
      res.status(502).json({ error: message });
    }
  });

  // Fetch current room snapshot via HTTP fallback
  app.get('/api/rooms/:roomId', (req, res) => {
    const roomId = req.params.roomId;
    const moodMatch = MOODS.find((m) => `mood-${m.id}` === roomId);
    const room = moodMatch ? getOrCreateMoodRoom(moodMatch.id) : rooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json(buildSnapshot(room, ''));
  });

  // Create a private room (Premium feature)
  app.post('/api/rooms/private', (req, res) => {
    const nameCheck = validatePrivateRoomName(typeof req.body?.name === 'string' ? req.body.name : '');
    if (!nameCheck.ok) {
      res.status(400).json({ error: 'Please enter a room name with at least 2 characters.' });
      return;
    }
    const requestedMood = MOODS.find((m) => m.id === req.body?.moodId)?.id ?? 'friends';
    const requestedMovie = MOVIES.find((m) => m.id === req.body?.movieId)?.id ?? MOVIES[0].id;
    const code = generateRoomCode();
    const roomId = `priv-${code.toLowerCase()}`;
    const room = getOrCreatePrivateRoom(roomId, requestedMood, nameCheck.value, code, requestedMovie);
    res.status(201).json(buildSnapshot(room, ''));
  });

  // Seed default mood rooms on startup
  for (const mood of MOODS) {
    getOrCreateMoodRoom(mood.id);
  }

  // Mount Vite middleware in dev or serve static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const socketRoomMap = new Map<WebSocket, InternalRoom>();

  function leaveCurrentRoom(ws: WebSocket): void {
    const current = socketRoomMap.get(ws);
    if (!current) return;
    current.clients.delete(ws);
    socketRoomMap.delete(ws);
    broadcastMembers(current);
  }

  wss.on('connection', (ws) => {
    ws.on('message', async (rawData) => {
      let event: ClientToServerEvent;
      try {
        event = JSON.parse(rawData.toString()) as ClientToServerEvent;
      } catch {
        sendJson(ws, { type: 'error', error: 'Invalid message payload.' });
        return;
      }

      if (event.type === 'room:join') {
        leaveCurrentRoom(ws);

        const moodId: MoodId = MOODS.some((m) => m.id === event.moodId)
          ? (event.moodId as MoodId)
          : 'lonely';
        const roomId = event.roomId || `mood-${moodId}`;
        const room = roomId.startsWith('priv-')
          ? getOrCreatePrivateRoom(roomId, moodId, event.privateName, event.privateCode)
          : getOrCreateMoodRoom(moodId);

        const safeName = (event.user?.name || 'Guest').trim().slice(0, 28) || 'Guest';
        const safeId = (event.user?.id || `guest-${Date.now()}`).slice(0, 64);
        const member: RoomMember = {
          id: safeId,
          name: safeName,
          city: (event.user?.city || 'Night Sky').trim().slice(0, 28),
          avatarInitials: getInitials(safeName),
          avatarTone: pickAvatarTone(safeId),
          isPremium: Boolean(event.user?.isPremium),
        };

        room.clients.set(ws, member);
        socketRoomMap.set(ws, room);

        sendJson(ws, {
          type: 'room:state',
          roomId: room.roomId,
          state: buildSnapshot(room, member.id),
        });
        broadcastMembers(room);
        return;
      }

      if (event.type === 'room:leave') {
        leaveCurrentRoom(ws);
        return;
      }

      if (event.type === 'member:update') {
        const room = socketRoomMap.get(ws);
        const existing = room?.clients.get(ws);
        if (!room || !existing || !event.user) return;
        const safeName = (event.user.name || existing.name).trim().slice(0, 28) || existing.name;
        room.clients.set(ws, {
          ...existing,
          name: safeName,
          avatarInitials: getInitials(safeName),
          isPremium: Boolean(event.user.isPremium),
        });
        broadcastMembers(room);
        return;
      }

      if (event.type === 'room:change_movie') {
        const room = socketRoomMap.get(ws);
        if (!room || !event.movieId) return;
        const movie = MOVIES.find((m) => m.id === event.movieId);
        if (!movie) return;
        room.movieId = movie.id;
        broadcastToRoom(room, {
          type: 'room:movie',
          roomId: room.roomId,
          movieId: movie.id,
        });
        return;
      }

      if (event.type === 'chat:send') {
        const room = socketRoomMap.get(ws);
        const member = room?.clients.get(ws);
        if (!room || !member) {
          sendJson(ws, { type: 'error', error: 'Join a room before sending messages.' });
          return;
        }

        const check = validateChatMessage(event.text || '');
        if (!check.ok) {
          sendJson(ws, { type: 'error', error: 'Message cannot be empty.' });
          return;
        }

        const detectedLang = detectLikelyLanguage(check.value, event.originalLang || 'en');
        const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const chatMsg: ChatMessage = {
          id: messageId,
          roomId: room.roomId,
          senderId: member.id,
          senderName: member.name,
          senderInitials: member.avatarInitials,
          senderTone: member.avatarTone,
          senderIsPremium: member.isPremium,
          originalText: check.value,
          originalLang: detectedLang,
          translations: {
            [detectedLang]: check.value,
          },
          timestamp: formatShortClock(),
        };

        room.messages = appendUniqueMessage(room.messages, chatMsg).slice(-80);
        broadcastToRoom(room, {
          type: 'room:message',
          roomId: room.roomId,
          message: chatMsg,
        });

        // Pre-translate into the other language via Gemini when available
        const otherLang: Language = detectedLang === 'sw' ? 'en' : 'sw';
        if (ai) {
          translateWithGemini(check.value, otherLang, detectedLang)
            .then((result) => {
              room.messages = mergeMessageTranslation(
                room.messages,
                messageId,
                otherLang,
                result.translatedText,
              );
              const updated = room.messages.find((m) => m.id === messageId);
              if (updated) {
                broadcastToRoom(room, {
                  type: 'room:message_updated',
                  roomId: room.roomId,
                  message: updated,
                });
              }
            })
            .catch(() => {
              // On-demand /api/translate will surface any explicit error to the user if toggled
            });
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mstar server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mstar server:', err);
  process.exit(1);
});
