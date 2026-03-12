import { Router, Request, Response } from "express";
import { getSupabase } from "../services/clients";
import { claudeMessage, claudeWithTools } from "../services/claude";
import {
  normItem,
  rowToGame,
  charPrompt,
  charReportPrompt,
  gmIntroPrompt,
  gmPrompt,
  extractWorldState,
  buildInventoryHandler,
  buildGMToolHandler,
  computeLevelUp,
  CHAR_TOOLS,
  GM_TOOLS,
  type ChatLine,
  type InvMap,
} from "../services/gameLogic";
import type { Character, Game, InventoryItem } from "../types";

const router = Router();

// ── Хелперы ───────────────────────────────────────────────────────────────────

async function getGame(gameId: string): Promise<Game | null> {
  const { data, error } = await getSupabase()
    .from("games")
    .select("*")
    .eq("id", gameId)
    .single();
  if (error || !data) return null;
  return rowToGame(data as Record<string, unknown>);
}

async function updateGame(gameId: string, patch: Partial<Game>): Promise<Game | null> {
  const { data, error } = await getSupabase()
    .from("games")
    .update(patch)
    .eq("id", gameId)
    .select()
    .single();
  if (error || !data) return null;
  return rowToGame(data as Record<string, unknown>);
}

// Сохранить обновлённые персонажи обратно в таблицу characters (постоянный прогресс)
async function persistCharacters(updatedChars: Record<string, Character>): Promise<void> {
  const updates = Object.entries(updatedChars).map(([_userId, char]) =>
    getSupabase()
      .from("characters")
      .update({
        hp: char.hp,
        max_hp: char.maxHp,
        level: char.level,
        xp: char.xp,
        skills: char.skills,
        inventory: char.inventory,
      })
      .eq("id", char.id)
  );
  await Promise.all(updates);
}

// ── POST /api/ai/intro ────────────────────────────────────────────────────────
// Генерирует GM-интро, переводит игру intro → planning
router.post("/intro", async (req: Request, res: Response): Promise<void> => {
  const { gameId } = req.body as { gameId: string };
  if (!gameId) { res.status(400).json({ error: "gameId обязателен" }); return; }

  const game = await getGame(gameId);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }
  if (game.hostId !== req.user!.id) { res.status(403).json({ error: "Только хост может запустить введение" }); return; }

  const charList = game.players
    .map((p) => {
      const c = game.characters?.[p.userId];
      return c ? `${c.name} (${p.displayName}): ${c.description}` : p.displayName;
    })
    .join("\n");

  console.log(`[ai/intro] Генерирую GM-интро для игры ${gameId}`);

  const intro = await claudeMessage(
    gmIntroPrompt(game.scenario),
    [{ role: "user", content: `Игроки:\n${charList}\n\nНапиши содержательное вводное сообщение.` }],
    700
  );

  const updated = await updateGame(gameId, {
    phase: "planning",
    gm_log: [{ turn: 0, text: intro }],
    turn_started_at: Date.now(),
  } as unknown as Partial<Game>);

  res.json({
    gmLog: updated?.gmLog ?? [{ turn: 0, text: intro }],
    phase: "planning",
    turnStartedAt: updated?.turnStartedAt ?? Date.now(),
  });
});

// ── POST /api/ai/message ──────────────────────────────────────────────────────
// Персонаж отвечает игроку в чате (stateless — не пишет в БД)
router.post("/message", async (req: Request, res: Response): Promise<void> => {
  const { gameId, characterId, history, lastGmText } = req.body as {
    gameId: string;
    characterId: string;
    history: Array<{ role: string; content: string }>;
    lastGmText: string;
  };

  if (!gameId || !characterId) {
    res.status(400).json({ error: "gameId и characterId обязательны" });
    return;
  }

  const game = await getGame(gameId);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }

  const char = game.characters[req.user!.id];
  if (!char) { res.status(403).json({ error: "Персонаж не найден в этой игре" }); return; }

  const messages = history.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  console.log(`[ai/message] ${char.name} отвечает в игре ${gameId}`);

  const reply = await claudeMessage(
    charPrompt(char, game.scenario, lastGmText),
    messages,
    450
  );

  res.json({ reply });
});

// ── POST /api/ai/report ───────────────────────────────────────────────────────
// Персонаж генерирует рапорт для GM, использует CHAR_TOOLS
// Возвращает report + обновлённый инвентарь (не пишет в БД — клиент отправит через /games/:id/action)
router.post("/report", async (req: Request, res: Response): Promise<void> => {
  const { gameId, characterId, chatHistory, lastGmText } = req.body as {
    gameId: string;
    characterId: string;
    chatHistory: ChatLine[];
    lastGmText: string;
  };

  if (!gameId || !characterId) {
    res.status(400).json({ error: "gameId и characterId обязательны" });
    return;
  }

  const game = await getGame(gameId);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }

  const char = game.characters[req.user!.id];
  if (!char) { res.status(403).json({ error: "Персонаж не найден в этой игре" }); return; }

  // Мутируемая копия инвентаря
  const inv: InventoryItem[] = char.inventory.map(normItem);
  const toolHandler = buildInventoryHandler(char, inv);

  console.log(`[ai/report] ${char.name} составляет рапорт в игре ${gameId}`);

  const report = await claudeWithTools(
    charReportPrompt(char, game.scenario, chatHistory, lastGmText),
    [{ role: "user", content: "Составь рапорт о своих действиях в этот ход." }],
    CHAR_TOOLS,
    toolHandler,
    700
  );

  res.json({ report: report.trim(), inventory: inv });
});

// ── POST /api/ai/resolve ──────────────────────────────────────────────────────
// GM резолюция хода: читает игру, запускает GM_TOOLS цикл, обновляет БД
// Optimistic lock: переводит в 'resolving' только если сейчас 'planning'
router.post("/resolve", async (req: Request, res: Response): Promise<void> => {
  const { gameId } = req.body as { gameId: string };
  if (!gameId) { res.status(400).json({ error: "gameId обязателен" }); return; }

  // Атомарный UPDATE: захватываем игру только если она в фазе planning
  const { data: lockedGame, error: lockError } = await getSupabase()
    .from("games")
    .update({ phase: "resolving" })
    .eq("id", gameId)
    .eq("phase", "planning")
    .select()
    .single();

  if (lockError || !lockedGame) {
    res.status(409).json({ error: "Игра уже обрабатывается или не найдена" });
    return;
  }

  const g = rowToGame(lockedGame as unknown as Record<string, unknown>);

  if (g.hostId !== req.user!.id) {
    // Откатываем phase обратно
    await getSupabase().from("games").update({ phase: "planning" }).eq("id", gameId);
    res.status(403).json({ error: "Только хост может разрешить ход" });
    return;
  }

  console.log(`[ai/resolve] Резолюция хода ${g.turn + 1} в игре ${gameId}`);

  // Строим карту инвентарей для GM
  const invMap: InvMap = {};
  for (const p of g.players) {
    const c = g.characters?.[p.userId];
    if (c) invMap[c.name] = { userId: p.userId, items: c.inventory.map(normItem) };
  }

  const gmToolHandler = buildGMToolHandler(invMap);

  const acts = g.players
    .map((p) => {
      const c = g.characters?.[p.userId];
      return `**${c?.name || p.displayName}** (игрок: ${p.displayName})\nНавыки: ${
        c
          ? Object.entries(c.skills)
              .map(([k, v]) => `${k}:${v}`)
              .join(", ")
          : "—"
      }\nРапорт: ${p.action || "бездействует"}`;
    })
    .join("\n\n");

  const reply = await claudeWithTools(
    gmPrompt(g.scenario, g.worldState),
    [{ role: "user", content: `ХОД ${g.turn + 1}\n\nРАПОРТЫ ПЕРСОНАЖЕЙ:\n${acts}` }],
    GM_TOOLS,
    gmToolHandler,
    900
  );

  const ended = /КОНЕЦ ИГРЫ/i.test(reply);
  const newWorldState = extractWorldState(reply) || g.worldState;
  const displayText = reply.replace(/\[СОСТОЯНИЕ:[\s\S]+?(?:\]|$)/i, "").trim();

  // Применяем мутации инвентаря от GM tool calls
  let updatedChars = { ...g.characters };
  for (const [charName, { userId, items }] of Object.entries(invMap)) {
    void charName;
    if (updatedChars[userId]) {
      updatedChars[userId] = { ...updatedChars[userId], inventory: items };
    }
  }

  // Начисляем XP и проверяем level-up для ВСЕХ персонажей (исправление бага оригинала)
  const lvlMessages: string[] = [];
  for (const p of g.players) {
    const charForUpdate = updatedChars[p.userId];
    if (charForUpdate) {
      const { char: updChar, lvlMsg } = computeLevelUp(charForUpdate, g.turn);
      updatedChars[p.userId] = updChar;
      if (lvlMsg) lvlMessages.push(lvlMsg);
    }
  }

  const fullDisplayText = displayText + lvlMessages.join("");

  const nextGame: Partial<Game> = {
    phase: ended ? "ended" : "planning",
    turn: g.turn + 1,
    gm_log: [...g.gmLog, { turn: g.turn + 1, text: fullDisplayText }],
    world_state: newWorldState,
    players: g.players.map((p) => ({ ...p, ready: false, action: null })),
    characters: updatedChars,
    turn_started_at: ended ? null : Date.now(),
  } as unknown as Partial<Game>;

  // Пишем итоговое состояние в БД (триггерит Realtime для всех игроков)
  const { data: finalGame } = await getSupabase()
    .from("games")
    .update(nextGame)
    .eq("id", gameId)
    .select()
    .single();

  // Сохраняем постоянный прогресс персонажей
  await persistCharacters(updatedChars);

  if (ended) {
    const scenarioId = g.scenario?.id;
    if (scenarioId) {
      await getSupabase().rpc("increment_play_count", { sc_id: scenarioId }).then(({ error }) => {
        if (error) console.warn(`[ai/resolve] Не удалось обновить play_count для ${scenarioId}:`, error.message);
      });
    }

    setTimeout(async () => {
      await getSupabase().from("games").delete().eq("id", gameId);
      console.log(`[ai/resolve] Игра ${gameId} завершена и удалена`);
    }, 10000);
  }

  res.json({
    game: finalGame
      ? rowToGame(finalGame as Record<string, unknown>)
      : null,
  });
});

export default router;
