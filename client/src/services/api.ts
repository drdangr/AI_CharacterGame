import { supabase } from "./supabase";
import type { ChatLine, Character, Game, InventoryItem, Scenario, ScenarioLike, ScenarioComment } from "../types";

const API_BASE = (import.meta.env.VITE_API_URL as string) ?? "http://localhost:3001";

// Базовый fetch с автоматическим добавлением Supabase Bearer токена
// refreshSession() обновляет access_token если истёк — иначе сервер вернёт «Невалидный токен»
async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const { data: { session: refreshed } } = await supabase.auth.refreshSession();
  const { data: { session } } = await supabase.auth.getSession();
  const token = (refreshed ?? session)?.access_token;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ── AI эндпоинты ──────────────────────────────────────────────────────────────

export const aiApi = {
  // Генерировать GM-интро и перевести игру в фазу planning
  generateIntro: (gameId: string) =>
    apiFetch<{ gmLog: Game["gmLog"]; phase: string; turnStartedAt: number }>(
      "/api/ai/intro",
      { method: "POST", body: JSON.stringify({ gameId }) }
    ),

  // Получить реплику персонажа в чате (stateless)
  sendMessage: (params: {
    gameId: string;
    characterId: string;
    history: Array<{ role: string; content: string }>;
    lastGmText: string;
  }) =>
    apiFetch<{ reply: string }>("/api/ai/message", {
      method: "POST",
      body: JSON.stringify(params),
    }),

  // Сгенерировать рапорт персонажа с обновлением инвентаря
  generateReport: (params: {
    gameId: string;
    characterId: string;
    chatHistory: ChatLine[];
    lastGmText: string;
  }) =>
    apiFetch<{ report: string; inventory: InventoryItem[] }>("/api/ai/report", {
      method: "POST",
      body: JSON.stringify(params),
    }),

  // GM резолюция хода (только хост)
  resolveGM: (gameId: string) =>
    apiFetch<{ game: Game }>("/api/ai/resolve", {
      method: "POST",
      body: JSON.stringify({ gameId }),
    }),
};

// ── Game management эндпоинты ─────────────────────────────────────────────────

export const gamesApi = {
  // Создать новую игру
  createGame: (params: {
    scenario: Scenario;
    characterId: string;
    maxSlots?: number;
    turnDuration?: number;
  }) =>
    apiFetch<{ game: Game }>("/api/games", {
      method: "POST",
      body: JSON.stringify(params),
    }),

  // Получить список открытых игр
  getOpenGames: () =>
    apiFetch<{ games: Array<Pick<Game, "id" | "scenario" | "players" | "maxSlots" | "settings">> }>(
      "/api/games/open"
    ),

  // Присоединиться к игре по коду
  joinGame: (gameId: string, characterId: string) =>
    apiFetch<{ game: Game }>(`/api/games/${gameId}/join`, {
      method: "POST",
      body: JSON.stringify({ characterId }),
    }),

  // Отправить рапорт (готов к ходу)
  submitAction: (gameId: string, report: string, inventory: InventoryItem[]) =>
    apiFetch<{ game: Game; allReady: boolean }>(`/api/games/${gameId}/action`, {
      method: "POST",
      body: JSON.stringify({ report, inventory }),
    }),

  // Хост запускает игру из зала ожидания
  startGame: (gameId: string) =>
    apiFetch<{ game: Game }>(`/api/games/${gameId}/start`, { method: "POST" }),

  // Восстановить зависшую игру
  recoverGame: (gameId: string) =>
    apiFetch<{ game: Game }>(`/api/games/${gameId}/recover`, { method: "POST" }),
};

// ── Supabase CRUD для персонажей и сценариев (прямо из клиента через RLS) ─────

export const charactersApi = {
  list: async (userId: string): Promise<Character[]> => {
    const { data, error } = await supabase
      .from("characters")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      name: row.name,
      description: row.description,
      hp: row.hp,
      maxHp: row.max_hp,
      level: row.level,
      xp: row.xp,
      skills: row.skills,
      inventory: row.inventory,
    })) as Character[];
  },

  save: async (char: Partial<Character> & { userId: string }): Promise<Character> => {
    const payload = {
      user_id: char.userId,
      name: char.name,
      description: char.description ?? "",
      hp: char.hp ?? 100,
      max_hp: char.maxHp ?? 100,
      level: char.level ?? 1,
      xp: char.xp ?? 0,
      skills: char.skills ?? { скрытность: 1, бой: 1, убеждение: 1, ловкость: 1, смекалка: 1 },
      inventory: char.inventory ?? [],
    };

    if (char.id) {
      const { data, error } = await supabase
        .from("characters")
        .update(payload)
        .eq("id", char.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { ...data, userId: data.user_id, maxHp: data.max_hp } as unknown as Character;
    } else {
      const { data, error } = await supabase
        .from("characters")
        .insert(payload)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { ...data, userId: data.user_id, maxHp: data.max_hp } as unknown as Character;
    }
  },

  delete: async (charId: string): Promise<void> => {
    const { error } = await supabase.from("characters").delete().eq("id", charId);
    if (error) throw new Error(error.message);
  },
};

function mapScenarioRow(row: Record<string, unknown>, currentUserId?: string): Scenario {
  return {
    id: row.id as string,
    userId: row.user_id as string | null,
    title: row.title as string,
    genre: row.genre as string,
    setting: row.setting as string,
    task: row.task as string,
    startItems: row.start_items as string[],
    emoji: row.emoji as string,
    color: row.color as string,
    status: (row.status as Scenario["status"]) ?? "local",
    playCount: (row.play_count as number) ?? 0,
    isCustom: row.user_id != null,
    authorName: (row.profiles as Record<string, unknown> | null)?.display_name as string | undefined
      ?? (row.user_id == null ? "Text Quest" : undefined),
    likesCount: typeof row.likes_count === "number"
      ? row.likes_count
      : Array.isArray(row.scenario_likes) ? (row.scenario_likes as unknown[]).length : 0,
    commentsCount: typeof row.comments_count === "number"
      ? row.comments_count
      : Array.isArray(row.scenario_comments) ? (row.scenario_comments as unknown[]).length : 0,
    likedByMe: Array.isArray(row.scenario_likes)
      ? (row.scenario_likes as Array<Record<string, unknown>>).some((l) => l.user_id === currentUserId)
      : false,
  };
}

export const scenariosApi = {
  listMy: async (userId: string): Promise<Scenario[]> => {
    const { data, error } = await supabase
      .from("custom_scenarios")
      .select("*, profiles!custom_scenarios_user_id_profiles_fkey(display_name), scenario_likes(user_id), scenario_comments(id)")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => mapScenarioRow(row as Record<string, unknown>, userId));
  },

  listPublic: async (currentUserId?: string): Promise<Scenario[]> => {
    const { data, error } = await supabase
      .from("custom_scenarios")
      .select("*, profiles!custom_scenarios_user_id_profiles_fkey(display_name), scenario_likes(user_id), scenario_comments(id)")
      .eq("status", "public")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => mapScenarioRow(row as Record<string, unknown>, currentUserId));
  },

  save: async (sc: Partial<Scenario> & { userId: string }): Promise<Scenario> => {
    const payload = {
      user_id: sc.userId,
      title: sc.title,
      genre: sc.genre ?? "Приключение",
      setting: sc.setting ?? "",
      task: sc.task,
      start_items: sc.startItems ?? ["Нож", "Верёвка", "Загадочный предмет"],
      emoji: sc.emoji ?? "✏️",
      color: sc.color ?? "#101018",
      status: sc.status ?? "local",
    };

    if (sc.id) {
      const { data, error } = await supabase
        .from("custom_scenarios")
        .update(payload)
        .eq("id", sc.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return mapScenarioRow(data as Record<string, unknown>, sc.userId);
    } else {
      const { data, error } = await supabase
        .from("custom_scenarios")
        .insert(payload)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return mapScenarioRow(data as Record<string, unknown>, sc.userId);
    }
  },

  delete: async (scId: string): Promise<void> => {
    const { error } = await supabase.from("custom_scenarios").delete().eq("id", scId);
    if (error) throw new Error(error.message);
  },

  toggleStatus: async (scenarioId: string, currentStatus: Scenario["status"]): Promise<void> => {
    const newStatus = currentStatus === "public" ? "local" : "public";
    const { error } = await supabase
      .from("custom_scenarios")
      .update({ status: newStatus })
      .eq("id", scenarioId);
    if (error) throw new Error(error.message);
  },

  like: async (scenarioId: string, userId: string): Promise<void> => {
    const { error } = await supabase
      .from("scenario_likes")
      .insert({ scenario_id: scenarioId, user_id: userId });
    if (error && !error.message.includes("duplicate")) throw new Error(error.message);
  },

  unlike: async (scenarioId: string, userId: string): Promise<void> => {
    const { error } = await supabase
      .from("scenario_likes")
      .delete()
      .eq("scenario_id", scenarioId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  },

  getLikes: async (scenarioId: string): Promise<ScenarioLike[]> => {
    const { data, error } = await supabase
      .from("scenario_likes")
      .select("*, profiles!scenario_likes_user_id_profiles_fkey(display_name)")
      .eq("scenario_id", scenarioId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      scenarioId: row.scenario_id,
      userId: row.user_id,
      displayName: (row.profiles as Record<string, unknown> | null)?.display_name as string ?? "?",
      createdAt: row.created_at,
    }));
  },

  addComment: async (scenarioId: string, userId: string, text: string): Promise<ScenarioComment> => {
    const { data, error } = await supabase
      .from("scenario_comments")
      .insert({ scenario_id: scenarioId, user_id: userId, text })
      .select("*, profiles!scenario_comments_user_id_profiles_fkey(display_name)")
      .single();
    if (error) throw new Error(error.message);
    return {
      id: data.id,
      scenarioId: data.scenario_id,
      userId: data.user_id,
      displayName: (data.profiles as Record<string, unknown> | null)?.display_name as string ?? "?",
      text: data.text,
      createdAt: data.created_at,
    };
  },

  deleteComment: async (commentId: string): Promise<void> => {
    const { error } = await supabase.from("scenario_comments").delete().eq("id", commentId);
    if (error) throw new Error(error.message);
  },

  getComments: async (scenarioId: string): Promise<ScenarioComment[]> => {
    const { data, error } = await supabase
      .from("scenario_comments")
      .select("*, profiles!scenario_comments_user_id_profiles_fkey(display_name)")
      .eq("scenario_id", scenarioId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      scenarioId: row.scenario_id,
      userId: row.user_id,
      displayName: (row.profiles as Record<string, unknown> | null)?.display_name as string ?? "?",
      text: row.text,
      createdAt: row.created_at,
    }));
  },
};
