import { Router, Request, Response } from "express";
import { getSupabase } from "../services/clients";
import { genId, buildGame, buildInitialChar, normItem } from "../services/gameLogic";
import type { Character, Game, GamePlayer, Scenario } from "../types";

const router = Router();

// ── Хелперы ───────────────────────────────────────────────────────────────────

async function getCharacter(charId: string, userId: string): Promise<Character | null> {
  const { data, error } = await supabase
    .from("characters")
    .select("*")
    .eq("id", charId)
    .eq("user_id", userId)
    .single();
  if (error || !data) return null;
  return {
    id: data.id,
    userId: data.user_id,
    name: data.name,
    description: data.description,
    hp: data.hp,
    maxHp: data.max_hp,
    level: data.level,
    xp: data.xp,
    skills: data.skills,
    inventory: data.inventory,
  } as Character;
}

async function getGame(gameId: string): Promise<Game | null> {
  const { data, error } = await supabase
    .from("games")
    .select("*")
    .eq("id", gameId)
    .single();
  if (error || !data) return null;
  return data as Game;
}

// Маппинг DB row → Game (поля snake_case → camelCase)
function rowToGame(row: Record<string, unknown>): Game {
  return {
    id: row["id"] as string,
    hostId: row["host_id"] as string,
    scenario: row["scenario"] as Scenario,
    phase: row["phase"] as Game["phase"],
    turn: row["turn"] as number,
    maxSlots: row["max_slots"] as number,
    players: row["players"] as GamePlayer[],
    gmLog: row["gm_log"] as Game["gmLog"],
    worldState: row["world_state"] as string | null,
    characters: row["characters"] as Record<string, Character>,
    settings: row["settings"] as { turnDuration: number },
    turnStartedAt: row["turn_started_at"] as number | null,
  };
}

// ── POST /api/games ───────────────────────────────────────────────────────────
// Создать новую игру
router.post("/", async (req: Request, res: Response): Promise<void> => {
  const { scenario, characterId, maxSlots = 1, turnDuration = 180 } = req.body as {
    scenario: Scenario;
    characterId: string;
    maxSlots: number;
    turnDuration: number;
  };

  if (!scenario || !characterId) {
    res.status(400).json({ error: "scenario и characterId обязательны" });
    return;
  }

  const userId = req.user!.id;

  // Загружаем персонажа и проверяем владение
  const char = await getCharacter(characterId, userId);
  if (!char) { res.status(404).json({ error: "Персонаж не найден" }); return; }

  // Инициализируем персонажа стартовым снаряжением сценария
  const initChar = buildInitialChar(char, scenario);

  // Получаем display_name из profiles
  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .single();
  const displayName = profile?.display_name ?? "Игрок";

  const game = buildGame(scenario, userId, displayName, initChar, maxSlots, turnDuration);

  // Генерируем уникальный код (повторяем при коллизии)
  let gameId = game.id;
  let attempts = 0;
  while (attempts < 5) {
    const { error } = await supabase.from("games").insert({
      id: gameId,
      host_id: game.hostId,
      scenario: game.scenario,
      phase: game.phase,
      turn: game.turn,
      max_slots: game.maxSlots,
      players: game.players,
      gm_log: game.gmLog,
      world_state: game.worldState,
      characters: game.characters,
      settings: game.settings,
      turn_started_at: game.turnStartedAt,
    });
    if (!error) break;
    gameId = genId();
    attempts++;
  }

  res.json({ game: { ...game, id: gameId } });
});

// ── GET /api/games/open ───────────────────────────────────────────────────────
// Список открытых игр для присоединения
router.get("/open", async (_req: Request, res: Response): Promise<void> => {
  const { data, error } = await supabase
    .from("games")
    .select("id, scenario, players, max_slots, settings, host_id")
    .eq("phase", "planning");

  if (error) { res.status(500).json({ error: "Ошибка загрузки игр" }); return; }

  // Фильтруем: только игры с открытыми слотами
  const open = (data || []).filter(
    (g) => (g.players as GamePlayer[]).length < (g.max_slots as number)
  );

  res.json({ games: open });
});

// ── POST /api/games/:id/join ──────────────────────────────────────────────────
// Присоединиться к существующей игре
router.post("/:id/join", async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { characterId } = req.body as { characterId: string };
  const userId = req.user!.id;

  if (!characterId) { res.status(400).json({ error: "characterId обязателен" }); return; }

  const game = await getGame(id);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }
  if (game.players.length >= game.maxSlots) {
    res.status(400).json({ error: "Игра заполнена" });
    return;
  }
  if (game.players.find((p) => p.userId === userId)) {
    res.status(400).json({ error: "Вы уже в этой игре" });
    return;
  }

  const char = await getCharacter(characterId, userId);
  if (!char) { res.status(404).json({ error: "Персонаж не найден" }); return; }

  const initChar = buildInitialChar(char, game.scenario);

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .single();
  const displayName = profile?.display_name ?? "Игрок";

  const newPlayer: GamePlayer = {
    userId,
    displayName,
    characterId: char.id,
    ready: false,
    action: null,
  };

  const updatedPlayers = [...game.players, newPlayer];
  const updatedChars = { ...game.characters, [userId]: initChar };

  const { data: updated } = await supabase
    .from("games")
    .update({ players: updatedPlayers, characters: updatedChars })
    .eq("id", id)
    .select()
    .single();

  res.json({ game: updated ? rowToGame(updated as Record<string, unknown>) : null });
});

// ── POST /api/games/:id/action ────────────────────────────────────────────────
// Игрок отправляет рапорт (ready=true) + обновлённый инвентарь
router.post("/:id/action", async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { report, inventory } = req.body as { report: string; inventory: unknown[] };
  const userId = req.user!.id;

  const game = await getGame(id);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }

  const player = game.players.find((p) => p.userId === userId);
  if (!player) { res.status(403).json({ error: "Вы не участник этой игры" }); return; }
  if (game.phase !== "planning") {
    res.status(400).json({ error: "Сейчас не фаза планирования" });
    return;
  }

  const updatedPlayers = game.players.map((p) =>
    p.userId === userId ? { ...p, ready: true, action: report } : p
  );

  // Обновляем инвентарь персонажа в снапшоте игры
  const updatedChars = { ...game.characters };
  if (updatedChars[userId]) {
    updatedChars[userId] = {
      ...updatedChars[userId],
      inventory: (inventory as unknown[]).map(normItem),
    };
  }

  const { data: updated } = await supabase
    .from("games")
    .update({ players: updatedPlayers, characters: updatedChars })
    .eq("id", id)
    .select()
    .single();

  res.json({ game: updated ? rowToGame(updated as Record<string, unknown>) : null, allReady: updatedPlayers.every((p) => p.ready) });
});

// ── POST /api/games/:id/start ─────────────────────────────────────────────────
// Хост запускает игру из зала ожидания (переход intro → GM генерирует интро)
router.post("/:id/start", async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const userId = req.user!.id;

  const game = await getGame(id);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }
  if (game.hostId !== userId) { res.status(403).json({ error: "Только хост может запустить игру" }); return; }
  if (game.players.length < 1) { res.status(400).json({ error: "Нужен хотя бы один игрок" }); return; }

  // Игра уже в нужном состоянии — клиент вызовет /api/ai/intro отдельно
  res.json({ game, message: "Игра готова к запуску. Вызови /api/ai/intro для генерации введения." });
});

// ── POST /api/games/:id/recover ───────────────────────────────────────────────
// Восстановление зависшей игры (если resolving > 2 минут)
router.post("/:id/recover", async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const userId = req.user!.id;

  const game = await getGame(id);
  if (!game) { res.status(404).json({ error: "Игра не найдена" }); return; }
  if (game.hostId !== userId) { res.status(403).json({ error: "Только хост может восстановить игру" }); return; }
  if (game.phase !== "resolving") {
    res.status(400).json({ error: "Игра не в фазе resolving" });
    return;
  }

  const { data: updated } = await supabase
    .from("games")
    .update({ phase: "planning" })
    .eq("id", id)
    .select()
    .single();

  res.json({ game: updated, message: "Игра восстановлена в фазу планирования" });
});

export default router;
