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
  userId?: string;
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

// Пресетные сценарии — константы в клиенте, не хранятся в БД
export const PRESET_SCENARIOS: Scenario[] = [
  {
    id: "wild_west", emoji: "🤠", title: "Золото Дикого Запада",
    setting: "Дикий Запад, 1882 год", genre: "Экстракшен",
    task: "В городок Дёрт-Крик едет конвой Wells Fargo с золотом. Похитите груз из охраняемого банка и доберитесь до точки выхода на северной окраине до прихода подкрепления.",
    startItems: ["Кольт 1873 (6 патронов)", "Лассо", "Фляга с виски"],
    color: "#3a2010",
  },
  {
    id: "space", emoji: "🚀", title: "Орбитальный Взлом",
    setting: "Орбитальная станция «Гермес-7», 2387 год", genre: "Sci-fi",
    task: "На станции хранится квантовый ИИ-чип стоимостью в триллион кредитов. Похитите его и доберитесь до стыковочного отсека до прихода патруля.",
    startItems: ["Плазменный резак", "Голо-декой", "Нейросканер"],
    color: "#0a1a2a",
  },
  {
    id: "dungeon", emoji: "⚔️", title: "Логово Дракона",
    setting: "Средневековое фэнтези, подземелье Громового Пика", genre: "Данжн",
    task: "Дракон Скарол спит на горе сокровищ. Унесите хоть что-нибудь ценное и выберитесь живыми из пещеры.",
    startItems: ["Короткий меч", "Факел ×3", "Верёвка 10м", "Зелье лечения"],
    color: "#1a1010",
  },
  {
    id: "heist", emoji: "🎭", title: "Ограбление Оперы",
    setting: "Париж, 1923 год", genre: "Стелс",
    task: "В сейфе директора парижской оперы хранится легендарный бриллиант «Слеза Марии». Вечером премьеры — идеальное прикрытие. Возьмите камень и исчезните до антракта.",
    startItems: ["Смокинг/Вечернее платье", "Отмычки", "Флакон хлороформа"],
    color: "#1a1020",
  },
];
