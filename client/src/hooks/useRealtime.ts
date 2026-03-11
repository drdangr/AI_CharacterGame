import { useEffect } from "react";
import { supabase } from "../services/supabase";
import type { Game } from "../types";

// Подписка на Supabase Realtime обновления игровой сессии
// Заменяет setInterval polling из оригинального монолита
export function useRealtime(
  gameId: string | null,
  onGameUpdate: (game: Game) => void
) {
  useEffect(() => {
    if (!gameId) return;

    const channel = supabase
      .channel(`game:${gameId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "games",
          filter: `id=eq.${gameId}`,
        },
        (payload) => {
          const raw = payload.new as Record<string, unknown>;
          // Маппинг snake_case полей из Postgres → camelCase
          const game: Game = {
            id: raw["id"] as string,
            hostId: raw["host_id"] as string,
            scenario: raw["scenario"] as Game["scenario"],
            phase: raw["phase"] as Game["phase"],
            turn: raw["turn"] as number,
            maxSlots: raw["max_slots"] as number,
            players: raw["players"] as Game["players"],
            gmLog: raw["gm_log"] as Game["gmLog"],
            worldState: raw["world_state"] as string | null,
            characters: raw["characters"] as Game["characters"],
            settings: raw["settings"] as { turnDuration: number },
            turnStartedAt: raw["turn_started_at"] as number | null,
          };
          onGameUpdate(game);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, onGameUpdate]);
}
