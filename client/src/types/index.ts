// Shared TypeScript types (mirrors server/src/types.ts)

export type InventoryStatus = "ready" | "used" | "broken" | "depleted" | "lost";

export interface InventoryItem {
  name: string;
  qty: number;
  status: InventoryStatus;
  notes: string;
}

export interface CharacterSkills {
  скрытность: number;
  бой: number;
  убеждение: number;
  ловкость: number;
  смекалка: number;
  [key: string]: number;
}

export interface Character {
  id: string;
  userId?: string;
  name: string;
  description: string;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  skills: CharacterSkills;
  inventory: InventoryItem[];
}

export type ScenarioStatus = "local" | "public";

export interface Scenario {
  id: string;
  title: string;
  emoji: string;
  setting: string;
  genre: string;
  task: string;
  startItems: string[];
  color: string;
  isCustom?: boolean;
  userId?: string | null;
  status?: ScenarioStatus;
  authorName?: string;
  playCount?: number;
  likesCount?: number;
  commentsCount?: number;
  likedByMe?: boolean;
}

export interface ScenarioLike {
  id: string;
  scenarioId: string;
  userId: string;
  displayName: string;
  createdAt: string;
}

export interface ScenarioComment {
  id: string;
  scenarioId: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
}

export interface GamePlayer {
  userId: string;
  displayName: string;
  characterId: string;
  ready: boolean;
  action: string | null;
}

export type GamePhase = "intro" | "planning" | "resolving" | "ended";

export interface Game {
  id: string;
  hostId: string;
  scenario: Scenario;
  phase: GamePhase;
  turn: number;
  maxSlots: number;
  players: GamePlayer[];
  gmLog: Array<{ turn: number; text: string }>;
  worldState: string | null;
  characters: Record<string, Character>;
  settings: { turnDuration: number };
  turnStartedAt: number | null;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

// Чат между игроком и персонажем (только локальный стейт)
export interface ChatLine {
  r: "u" | "a"; // user | assistant
  t: string;    // text
}

