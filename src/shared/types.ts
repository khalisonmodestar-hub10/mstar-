export type Language = 'sw' | 'en';

export type MoodId = 'lonely' | 'thoughts' | 'sleep' | 'laugh' | 'friends';

export type ChatTranslationMode = 'original' | 'sw' | 'en';

export type AppScreen = 'language' | 'home' | 'room' | 'user-room' | 'clips' | 'premium' | 'admin';

export type PaymentMethodId = 'mpesa' | 'tigopesa' | 'airtelmoney' | 'card';

export interface LocalizedText {
  sw: string;
  en: string;
}

export interface MoodDef {
  id: MoodId;
  label: LocalizedText;
  shortDesc: LocalizedText;
  roomTitle: LocalizedText;
  defaultMovieId: string;
  accentTint: string;
  iconName: 'heart' | 'cloudMoon' | 'moon' | 'smile' | 'users';
}

export type AmbienceKind = 'ocean' | 'rain' | 'campfire' | 'train';

export interface MovieDef {
  id: string;
  title: LocalizedText;
  synopsis: LocalizedText;
  durationSec: number;
  imageUrl: string;
  ambience: AmbienceKind;
  premiumOnly: boolean;
  year: number;
}

export interface RoomMember {
  id: string;
  name: string;
  city: string;
  avatarInitials: string;
  avatarTone: string;
  isPremium: boolean;
  isSelf?: boolean;
  isCompanion?: boolean;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderInitials: string;
  senderTone: string;
  senderIsPremium: boolean;
  originalText: string;
  originalLang: Language;
  translations: Partial<Record<Language, string>>;
  timestamp: string;
  isSystem?: boolean;
}

export interface PrivateRoomInfo {
  id: string;
  name: string;
  moodId: MoodId;
  movieId: string;
  code: string;
  ownerName: string;
}

export interface RoomSnapshot {
  roomId: string;
  moodId: MoodId;
  isPrivate: boolean;
  privateName?: string;
  privateCode?: string;
  movieId: string;
  members: RoomMember[];
  messages: ChatMessage[];
}

export interface ServerToClientEvent {
  type: 'room:state' | 'room:message' | 'room:message_updated' | 'room:members' | 'room:movie' | 'error';
  roomId?: string;
  state?: RoomSnapshot;
  message?: ChatMessage;
  members?: RoomMember[];
  movieId?: string;
  error?: string;
}

export interface ClientToServerEvent {
  type: 'room:join' | 'room:leave' | 'chat:send' | 'room:change_movie' | 'member:update';
  roomId?: string;
  moodId?: MoodId;
  privateName?: string;
  privateCode?: string;
  user?: {
    id: string;
    name: string;
    city: string;
    isPremium: boolean;
    preferredLang: Language;
  };
  text?: string;
  originalLang?: Language;
  movieId?: string;
}
