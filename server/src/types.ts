// Shared TypeScript types — mirrors the Supabase DB schema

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
  [key: string]: number; // позволяет динамическое обращение через skills[sk]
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
  playCount?: number;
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
  characters: Record<string, Character>; // keyed by userId
  settings: { turnDuration: number };
  turnStartedAt: number | null;
}

// Express request extension
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
      };
    }
  }
}
