import { describe, it, expect, vi } from "vitest";
import {
  normItem,
  fmtInv,
  extractWorldState,
  computeLevelUp,
  buildInventoryHandler,
  buildGMToolHandler,
  charPrompt,
  charReportPrompt,
  gmIntroPrompt,
  gmPrompt,
} from "./gameLogic";
import type { Character, InventoryItem, Scenario } from "../types";

// ── Фикстуры ──────────────────────────────────────────────────────────────────
const mockChar: Character = {
  id: "char-1",
  name: "Джек",
  description: "Бывший шериф",
  hp: 80,
  maxHp: 100,
  level: 2,
  xp: 45,
  skills: { скрытность: 1, бой: 2, убеждение: 1, ловкость: 1, смекалка: 1 },
  inventory: [
    { name: "Кольт 1873", qty: 1, status: "ready", notes: "" },
    { name: "Лассо", qty: 1, status: "used", notes: "запутано" },
  ],
};

const mockScenario: Scenario = {
  id: "wild_west",
  title: "Золото Дикого Запада",
  emoji: "🤠",
  setting: "Дикий Запад, 1882 год",
  genre: "Экстракшен",
  task: "Похитите золото и доберитесь до точки выхода",
  startItems: ["Кольт 1873 (6 патронов)", "Лассо"],
  color: "#3a2010",
};

// ── normItem ──────────────────────────────────────────────────────────────────
describe("normItem", () => {
  it("converts string to InventoryItem with defaults", () => {
    const result = normItem("Кольт 1873");
    expect(result).toEqual({ name: "Кольт 1873", qty: 1, status: "ready", notes: "" });
  });

  it("fills missing fields with defaults for partial object", () => {
    const result = normItem({ name: "Лассо" });
    expect(result).toEqual({ name: "Лассо", qty: 1, status: "ready", notes: "" });
  });

  it("preserves all fields for complete object", () => {
    const item: InventoryItem = { name: "Нож", qty: 2, status: "used", notes: "тупой" };
    expect(normItem(item)).toEqual(item);
  });
});

// ── fmtInv ────────────────────────────────────────────────────────────────────
describe("fmtInv", () => {
  it("formats item with status only", () => {
    const inv: InventoryItem[] = [{ name: "Нож", qty: 1, status: "ready", notes: "" }];
    expect(fmtInv(inv)).toBe("• Нож [ready]");
  });

  it("includes qty when not 1", () => {
    const inv: InventoryItem[] = [{ name: "Факел", qty: 3, status: "ready", notes: "" }];
    expect(fmtInv(inv)).toBe("• Факел [ready ×3]");
  });

  it("includes notes when present", () => {
    const inv: InventoryItem[] = [{ name: "Кольт", qty: 1, status: "used", notes: "выстрелил 2 раза" }];
    expect(fmtInv(inv)).toBe("• Кольт [used — выстрелил 2 раза]");
  });

  it("formats multiple items", () => {
    const inv: InventoryItem[] = [
      { name: "Нож", qty: 1, status: "ready", notes: "" },
      { name: "Верёвка", qty: 1, status: "lost", notes: "" },
    ];
    expect(fmtInv(inv)).toBe("• Нож [ready]\n• Верёвка [lost]");
  });
});

// ── extractWorldState ─────────────────────────────────────────────────────────
describe("extractWorldState", () => {
  it("extracts world state from GM reply", () => {
    const reply = "Выстрел прозвучал в ночи.\n[СОСТОЯНИЕ: Джек — у банка, HP 80, спрятался за бочкой]";
    expect(extractWorldState(reply)).toBe("Джек — у банка, HP 80, спрятался за бочкой");
  });

  it("returns null when block is missing", () => {
    expect(extractWorldState("Обычный ответ мастера без блока")).toBeNull();
  });

  it("handles multiline state block", () => {
    const reply = "Текст.\n[СОСТОЯНИЕ: Джек — у банка | Мария — на крыше]";
    const result = extractWorldState(reply);
    expect(result).toContain("Джек");
    expect(result).toContain("Мария");
  });

  it("is case insensitive", () => {
    const reply = "[состояние: Джек — живой]";
    expect(extractWorldState(reply)).toBe("Джек — живой");
  });
});

// ── computeLevelUp ────────────────────────────────────────────────────────────
describe("computeLevelUp", () => {
  it("adds XP without leveling up when below threshold", () => {
    // Level 1, xp 0, turn 0: gains 15 XP, threshold 100
    const char = { ...mockChar, level: 1, xp: 0 };
    const { char: result, lvlMsg } = computeLevelUp(char, 0);
    expect(result.xp).toBe(15);
    expect(result.level).toBe(1);
    expect(lvlMsg).toBe("");
  });

  it("levels up when XP meets threshold", () => {
    // Level 1, xp 90, turn 0: gains 15 → 105, threshold is 1*100=100
    const char = { ...mockChar, level: 1, xp: 90 };
    const { char: result, lvlMsg } = computeLevelUp(char, 0);
    expect(result.xp).toBe(105);
    expect(result.level).toBe(2);
    expect(lvlMsg).toContain("LEVEL UP");
    expect(lvlMsg).toContain("2 уровня");
  });

  it("increments the correct skill on level up (turn % skillCount)", () => {
    // Level 1, xp 90, turn 2: gains 21 → 111, skill index = 2 % 5 = убеждение
    const char = { ...mockChar, level: 1, xp: 90 };
    const { char: result } = computeLevelUp(char, 2);
    expect(result.skills["убеждение"]).toBe(2); // was 1, now 2
  });

  it("XP formula is 15 + turn*3", () => {
    const char = { ...mockChar, level: 1, xp: 0 };
    const { char: result } = computeLevelUp(char, 5);
    expect(result.xp).toBe(15 + 5 * 3); // 30
  });
});

// ── buildInventoryHandler ─────────────────────────────────────────────────────
describe("buildInventoryHandler", () => {
  it("read_inventory returns formatted string", () => {
    const inv: InventoryItem[] = [{ name: "Кольт", qty: 1, status: "ready", notes: "" }];
    const handler = buildInventoryHandler(mockChar, inv);
    const result = handler("read_inventory", {});
    expect(result).toContain("Кольт");
    expect(result).toContain(mockChar.name);
    expect(result).toContain("HP");
  });

  it("update_item mutates the array in place", () => {
    const inv: InventoryItem[] = [{ name: "Кольт", qty: 1, status: "ready", notes: "" }];
    const handler = buildInventoryHandler(mockChar, inv);
    handler("update_item", { name: "Кольт", status: "used", notes: "выстрелил" });
    expect(inv[0].status).toBe("used");
    expect(inv[0].notes).toBe("выстрелил");
  });

  it("update_item returns error for unknown item", () => {
    const inv: InventoryItem[] = [];
    const handler = buildInventoryHandler(mockChar, inv);
    const result = handler("update_item", { name: "Несуществующий предмет" });
    expect(result).toContain("не найден");
  });

  it("returns error for unknown tool", () => {
    const handler = buildInventoryHandler(mockChar, []);
    expect(handler("unknown_tool", {})).toBe("Инструмент не найден");
  });
});

// ── buildGMToolHandler ────────────────────────────────────────────────────────
describe("buildGMToolHandler", () => {
  const invMap = {
    "Джек": {
      userId: "user-1",
      items: [{ name: "Кольт", qty: 1, status: "ready" as const, notes: "" }],
    },
    "Мария": {
      userId: "user-2",
      items: [{ name: "Кинжал", qty: 1, status: "ready" as const, notes: "" }],
    },
  };

  it("read_all_inventories returns JSON with all inventories", () => {
    const handler = buildGMToolHandler({ ...invMap });
    const result = handler("read_all_inventories", {});
    const parsed = JSON.parse(result);
    expect(parsed).toHaveProperty("Джек");
    expect(parsed).toHaveProperty("Мария");
    expect(parsed["Джек"][0].name).toBe("Кольт");
  });

  it("update_character_item mutates the map in place", () => {
    const map = {
      "Джек": { userId: "user-1", items: [{ name: "Кольт", qty: 1, status: "ready" as const, notes: "" }] },
    };
    const handler = buildGMToolHandler(map);
    handler("update_character_item", { char_name: "Джек", item_name: "Кольт", status: "depleted" });
    expect(map["Джек"].items[0].status).toBe("depleted");
  });

  it("add_character_item adds new item to the map", () => {
    const map = {
      "Джек": { userId: "user-1", items: [] as InventoryItem[] },
    };
    const handler = buildGMToolHandler(map);
    handler("add_character_item", { char_name: "Джек", name: "Карта города", qty: 1 });
    expect(map["Джек"].items).toHaveLength(1);
    expect(map["Джек"].items[0].name).toBe("Карта города");
  });

  it("returns error for unknown character", () => {
    const handler = buildGMToolHandler({});
    expect(handler("update_character_item", { char_name: "Неизвестный", item_name: "Нож" })).toContain("не найден");
  });

  it("returns error for unknown tool", () => {
    const handler = buildGMToolHandler({});
    expect(handler("unknown_tool", {})).toBe("Инструмент не найден");
  });
});

// ── Prompts (smoke tests) ──────────────────────────────────────────────────────
describe("Prompts", () => {
  it("charPrompt includes character name but NOT scenario task (no peeking)", () => {
    const prompt = charPrompt(mockChar, mockScenario, "");
    expect(prompt).toContain(mockChar.name);
    expect(prompt).not.toContain(mockScenario.task); // Персонаж не должен знать задачу
    expect(prompt).not.toContain(mockScenario.setting); // Персонаж не должен знать сеттинг напрямую
    expect(prompt).toContain("ФАЗА ПЛАНИРОВАНИЯ");
  });

  it("charPrompt includes last GM text when provided", () => {
    const prompt = charPrompt(mockChar, mockScenario, "Выстрел прозвучал!");
    expect(prompt).toContain("Выстрел прозвучал!");
    expect(prompt).toContain("ПОСЛЕДНЕЕ СООБЩЕНИЕ МАСТЕРА ИГРЫ");
  });

  it("charReportPrompt includes CHAR_TOOLS instruction", () => {
    const prompt = charReportPrompt(mockChar, mockScenario, [], "");
    expect(prompt).toContain("read_inventory");
    expect(prompt).toContain("РАПОРТ ДЛЯ МАСТЕРА ИГРЫ");
  });

  it("gmIntroPrompt includes scenario details", () => {
    const prompt = gmIntroPrompt(mockScenario);
    expect(prompt).toContain(mockScenario.title);
    expect(prompt).toContain(mockScenario.genre);
    expect(prompt).toContain("Мастер Игры");
  });

  it("gmPrompt includes world state when provided", () => {
    const prompt = gmPrompt(mockScenario, "Джек у банка");
    expect(prompt).toContain("Джек у банка");
    expect(prompt).toContain("СОСТОЯНИЕ МИРА");
  });

  it("gmPrompt includes GM_TOOLS instructions", () => {
    const prompt = gmPrompt(mockScenario, null);
    expect(prompt).toContain("read_all_inventories");
    expect(prompt).toContain("КОНЕЦ ИГРЫ");
  });
});
