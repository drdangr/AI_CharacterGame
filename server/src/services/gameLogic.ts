import Anthropic from "@anthropic-ai/sdk";
import type { Character, Game, GamePlayer, InventoryItem, Scenario } from "../types";

// ── DB ROW MAPPER ─────────────────────────────────────────────────────────────
// Supabase возвращает snake_case — маппим в camelCase Game
export function rowToGame(row: Record<string, unknown>): Game {
  return {
    id:            row["id"] as string,
    hostId:        row["host_id"] as string,
    scenario:      row["scenario"] as Scenario,
    phase:         row["phase"] as Game["phase"],
    turn:          row["turn"] as number,
    maxSlots:      row["max_slots"] as number,
    players:       row["players"] as GamePlayer[],
    gmLog:         row["gm_log"] as Game["gmLog"],
    worldState:    row["world_state"] as string | null,
    characters:    row["characters"] as Record<string, Character>,
    settings:      row["settings"] as { turnDuration: number },
    turnStartedAt: row["turn_started_at"] as number | null,
  };
}

// ── INVENTORY UTILS ───────────────────────────────────────────────────────────
// Нормализовать элемент инвентаря к объекту (портировано из монолита дословно)
export function normItem(i: string | Partial<InventoryItem>): InventoryItem {
  if (typeof i === "string") return { name: i, qty: 1, status: "ready", notes: "" };
  return { qty: 1, status: "ready", notes: "", ...i } as InventoryItem;
}

export function fmtInv(inv: InventoryItem[]): string {
  return inv
    .map(
      (i) =>
        `• ${i.name} [${i.status}${i.qty !== 1 ? ` ×${i.qty}` : ""}${i.notes ? ` — ${i.notes}` : ""}]`
    )
    .join("\n");
}

// ── TOOLS DEFINITIONS ─────────────────────────────────────────────────────────
// Инструменты персонажа — читать/обновлять свой инвентарь
export const CHAR_TOOLS: Anthropic.Tool[] = [
  {
    name: "read_inventory",
    description: "Прочитать текущее состояние инвентаря и характеристики персонажа",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "update_item",
    description: "Обновить предмет инвентаря: статус, количество, заметки",
    input_schema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Точное название предмета" },
        status: {
          type: "string",
          enum: ["ready", "used", "broken", "depleted", "lost"],
          description: "Новый статус",
        },
        qty: { type: "number", description: "Новое количество" },
        notes: { type: "string", description: "Заметки (например: 'осталось 3 патрона')" },
      },
      required: ["name"],
    },
  },
];

// Инструменты GM — читать и изменять инвентари всех персонажей
export const GM_TOOLS: Anthropic.Tool[] = [
  {
    name: "read_all_inventories",
    description: "Прочитать инвентари всех персонажей",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "update_character_item",
    description: "Обновить предмет в инвентаре персонажа",
    input_schema: {
      type: "object" as const,
      properties: {
        char_name: { type: "string", description: "Имя персонажа" },
        item_name: { type: "string", description: "Точное название предмета" },
        status: { type: "string", enum: ["ready", "used", "broken", "depleted", "lost"] },
        qty: { type: "number" },
        notes: { type: "string" },
      },
      required: ["char_name", "item_name"],
    },
  },
  {
    name: "add_character_item",
    description: "Добавить новый предмет персонажу (найден, получен, создан)",
    input_schema: {
      type: "object" as const,
      properties: {
        char_name: { type: "string" },
        name: { type: "string" },
        qty: { type: "number" },
        notes: { type: "string" },
      },
      required: ["char_name", "name"],
    },
  },
];

// ── PROMPTS ───────────────────────────────────────────────────────────────────
// Портированы дословно из text-quest_1.jsx — РУССКИЙ ТЕКСТ НЕ МЕНЯТЬ

export type ChatLine = { r: "u" | "a"; t: string };

export function charPrompt(c: Character, _sc: Scenario, lastGmText: string): string {
  const gmCtx = lastGmText ? `\nПОСЛЕДНЕЕ СООБЩЕНИЕ МАСТЕРА ИГРЫ:\n${lastGmText}\n` : "";
  return `Ты — ${c.name}. ${c.description}
ХАРАКТЕРИСТИКИ: HP ${c.hp}/${c.maxHp} | Уровень ${c.level} | XP ${c.xp}
НАВЫКИ: ${Object.entries(c.skills)
    .map(([k, v]) => `${k}:${v}`)
    .join(" | ")}
ИНВЕНТАРЬ:\n${fmtInv(c.inventory.map(normItem))}
${gmCtx}
═══ ФАЗА ПЛАНИРОВАНИЯ ═══
Сейчас между ходами. Ты ОБСУЖДАЕШЬ план с игроком — не действуешь.
Ты знаешь только то, что рассказал Мастер Игры и что ты видишь вокруг. НЕ угадывай сюжет и скрытые детали — действуй исходя из имеющейся информации.
Твоя роль: анализировать ситуацию, задавать уточняющие вопросы, предлагать варианты, оценивать риски — строго исходя из своего инвентаря и навыков.
НЕ описывай действия как уже совершённые. НЕ пиши "я пошёл", "я сделал" — только намерения и планы.
Отвечай от первого лица, кратко, атмосферно.`;
}

export function charReportPrompt(
  c: Character,
  _sc: Scenario,
  chatHistory: ChatLine[],
  lastGmText: string
): string {
  const hasHistory = chatHistory.length > 0;
  const history = hasHistory
    ? chatHistory
        .slice(-8)
        .map((m) => `${m.r === "u" ? "Игрок" : "Ты"}: ${m.t}`)
        .join("\n")
    : null;
  const gmCtx = lastGmText ? `\nТЕКУЩАЯ СИТУАЦИЯ (от Мастера Игры):\n${lastGmText}\n` : "";
  const instruction = hasHistory
    ? `Исходи из плана выработанного с игроком, своего характера и реальных возможностей.`
    : `Игрок не дал указаний. Действуй самостоятельно — исходя из своего характера, навыков и того, что знаешь о ситуации от Мастера Игры. Прояви инициативу.`;
  return `Ты — ${c.name}. ${c.description}
ХАРАКТЕРИСТИКИ: HP ${c.hp}/${c.maxHp} | Уровень ${c.level} | XP ${c.xp}
НАВЫКИ: ${Object.entries(c.skills)
    .map(([k, v]) => `${k}:${v}`)
    .join(" | ")}
${gmCtx}
${history ? `РАЗГОВОР С ИГРОКОМ В ЭТОТ ХОД:\n${history}\n` : ""}
═══ СОСТАВЬ РАПОРТ ДЛЯ МАСТЕРА ИГРЫ ═══
ВАЖНО: Сначала вызови read_inventory чтобы проверить что у тебя есть и в каком состоянии.
Затем опиши КОНКРЕТНО что ты делаешь в этот ход: последовательность действий, какие именно предметы используешь (только те что в инвентаре со статусом ready), как именно, на что рассчитываешь.
Если используешь предмет — вызови update_item чтобы обновить его статус/количество.
Ты знаешь только то, что рассказал Мастер Игры. НЕ выдумывай детали мира, которых не было в его описании.
${instruction}
Пиши от первого лица, 3-5 предложений. Только сами действия, без внутренних рассуждений.`;
}

export function gmIntroPrompt(sc: Scenario): string {
  return `Ты — Мастер Игры. ${sc.emoji} «${sc.title}»
Сеттинг: ${sc.setting} | Жанр: ${sc.genre}
Задача игроков: ${sc.task}

Напиши СОДЕРЖАТЕЛЬНОЕ вводное сообщение для начала игры (800–1200 знаков):
ОБЯЗАТЕЛЬНО включи:
• География мира — опиши окружение, ландшафт, ключевые локации и ориентиры, которые видны или известны персонажам. Бери максимум деталей из сценария, не выдумывай лишнего — опирайся на то, что описано выше
• Атмосферное описание места действия — что видят, слышат, чувствуют персонажи прямо сейчас
• Контекст ситуации — что происходит и почему персонажи здесь оказались
• Чёткую игровую задачу — что нужно сделать (персонажи НЕ знают сценарий, они узнают задачу ТОЛЬКО из твоего текста!)
• Начальные обстоятельства — время суток, кто вокруг, что известно, какие есть зацепки
• Импульс к действию — закончи вопросом или ситуацией, требующей немедленного решения
ВАЖНО: Персонажи получают информацию о мире ИСКЛЮЧИТЕЛЬНО от тебя. Если ты не опишешь деталь — они о ней не узнают. Придерживайся сценария — бери из него максимум, не придумывай то, чего в нём нет. Но не раскрывай скрытые повороты сюжета.
Только русский язык. Никаких заголовков и списков — сплошной текст.`;
}

export function gmPrompt(sc: Scenario, worldState: string | null): string {
  const ws = worldState
    ? `\nСОСТОЯНИЕ МИРА (обновляется после каждого хода):\n${worldState}\n`
    : "";
  return `Ты — Мастер Игры. ${sc.emoji} «${sc.title}» | Сеттинг: ${sc.setting} | Жанр: ${sc.genre}
Задача: ${sc.task}
${ws}
ПРАВИЛА:
• Сначала вызови read_all_inventories — ты обязан знать реальное снаряжение персонажей перед написанием хода
• Получаешь подробные рапорты от каждого персонажа — веди повествование строго по ним
• Описывай исход в 1-2 абзацах, максимум 400-500 знаков — коротко, ёмко, атмосферно
• Учитывай навыки и снаряжение — они влияют на вероятность успеха. Персонаж не может использовать предмет с статусом depleted/broken/lost
• Реалистичные последствия: успех, частичный успех, провал, неожиданности
• Если персонаж использовал предмет — вызови update_character_item (обнови статус/количество)
• Если персонаж нашёл или получил предмет — вызови add_character_item
• Поддерживай консистентность: не меняй то, что уже произошло, помни где кто находится
• ОБЯЗАТЕЛЬНО в конце добавь блок (одна строка на персонажа):
  [СОСТОЯНИЕ: Имя — локация, HP, ключевое изменение | Имя — ...]
• Если задача выполнена или все погибли — напиши "=== КОНЕЦ ИГРЫ ==="
• Только русский язык`;
}

// ── WORLD STATE PARSER ────────────────────────────────────────────────────────
export function extractWorldState(gmReply: string): string | null {
  const m = gmReply.match(/\[СОСТОЯНИЕ:([\s\S]+?)(?:\]|$)/i);
  return m ? m[1].trim() : null;
}

// ── TOOL HANDLERS ─────────────────────────────────────────────────────────────

// Обработчик инструментов персонажа — мутирует массив inv in-place
export function buildInventoryHandler(c: Character, inv: InventoryItem[]) {
  return (toolName: string, input: Record<string, unknown>): string => {
    if (toolName === "read_inventory") {
      return `Инвентарь ${c.name}:\n${fmtInv(inv)}\nХарактеристики: HP ${c.hp}/${c.maxHp} | Навыки: ${Object.entries(c.skills)
        .map(([k, v]) => `${k}:${v}`)
        .join(", ")}`;
    }
    if (toolName === "update_item") {
      const item = inv.find((i) => i.name === input["name"]);
      if (!item) return `Предмет "${input["name"]}" не найден в инвентаре`;
      if (input["status"] !== undefined) item.status = input["status"] as InventoryItem["status"];
      if (input["qty"] !== undefined) item.qty = input["qty"] as number;
      if (input["notes"] !== undefined) item.notes = input["notes"] as string;
      return `Обновлено: ${item.name} → [${item.status}${item.qty !== 1 ? ` ×${item.qty}` : ""}${item.notes ? ` — ${item.notes}` : ""}]`;
    }
    return "Инструмент не найден";
  };
}

// Обработчик инструментов GM — мутирует invMap in-place
export type InvMap = Record<string, { userId: string; items: InventoryItem[] }>;

export function buildGMToolHandler(invMap: InvMap) {
  return (toolName: string, input: Record<string, unknown>): string => {
    if (toolName === "read_all_inventories") {
      return JSON.stringify(
        Object.fromEntries(Object.entries(invMap).map(([name, { items }]) => [name, items])),
        null,
        2
      );
    }
    if (toolName === "update_character_item") {
      const entry = invMap[input["char_name"] as string];
      if (!entry) return `Персонаж "${input["char_name"]}" не найден`;
      const item = entry.items.find((i) => i.name === input["item_name"]);
      if (!item) return `Предмет "${input["item_name"]}" не найден у ${input["char_name"]}`;
      if (input["status"] !== undefined) item.status = input["status"] as InventoryItem["status"];
      if (input["qty"] !== undefined) item.qty = input["qty"] as number;
      if (input["notes"] !== undefined) item.notes = input["notes"] as string;
      return `Обновлено: ${item.name} [${item.status}]`;
    }
    if (toolName === "add_character_item") {
      const entry = invMap[input["char_name"] as string];
      if (!entry) return `Персонаж "${input["char_name"]}" не найден`;
      entry.items.push(
        normItem({
          name: input["name"] as string,
          qty: (input["qty"] as number) || 1,
          notes: (input["notes"] as string) || "",
        })
      );
      return `Добавлено: ${input["name"]}`;
    }
    return "Инструмент не найден";
  };
}

// ── XP / LEVEL UP ─────────────────────────────────────────────────────────────
// Портировано из монолита дословно (строки 657-666 оригинала)
// Применяется ко ВСЕМ персонажам (оригинал применял только к хосту — это было багом)
export interface LevelUpResult {
  char: Character;
  lvlMsg: string;
}

export function computeLevelUp(char: Character, turn: number): LevelUpResult {
  const xp = (char.xp || 0) + 15 + turn * 3;
  let updChar = { ...char, xp };
  let lvlMsg = "";

  if (updChar.xp >= updChar.level * 100) {
    updChar = { ...updChar, level: updChar.level + 1 };
    const sks = Object.keys(updChar.skills);
    const sk = sks[turn % sks.length];
    updChar = {
      ...updChar,
      skills: { ...updChar.skills, [sk]: updChar.skills[sk] + 1 },
    };
    lvlMsg = `\n\n✨ **LEVEL UP!** ${updChar.name} достиг ${updChar.level} уровня! Навык «${sk}» улучшен.`;
  }

  return { char: updChar, lvlMsg };
}

// ── GAME BUILD UTILS ──────────────────────────────────────────────────────────
export const genId = (): string =>
  Math.random().toString(36).slice(2, 8).toUpperCase();

export function buildInitialChar(char: Character, sc: Scenario): Character {
  if (char.hp) return char; // уже инициализирован
  return {
    ...char,
    hp: 100,
    maxHp: 100,
    skills: { скрытность: 1, бой: 1, убеждение: 1, ловкость: 1, смекалка: 1 },
    level: 1,
    xp: 0,
    inventory: sc.startItems.map(normItem),
  };
}

export function buildGame(
  sc: Scenario,
  hostUserId: string,
  hostDisplayName: string,
  charSnapshot: Character,
  maxSlots: number,
  turnDuration: number
): Game {
  return {
    id: genId(),
    hostId: hostUserId,
    scenario: sc,
    phase: "intro",
    turn: 0,
    maxSlots,
    players: [
      {
        userId: hostUserId,
        displayName: hostDisplayName,
        characterId: charSnapshot.id,
        ready: false,
        action: null,
      },
    ],
    gmLog: [],
    worldState: null,
    characters: { [hostUserId]: charSnapshot },
    settings: { turnDuration },
    turnStartedAt: null,
  };
}
