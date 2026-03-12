import { useState, useCallback } from "react";
import { useRealtime } from "../../hooks/useRealtime";
import { aiApi, gamesApi } from "../../services/api";
import { C, S } from "../ui/styles";
import type { AuthUser, Game } from "../../types";

interface Props {
  user: AuthUser;
  game: Game;
  onGameStart: (game: Game) => void;
  onCancel: () => void;
}

export default function WaitingRoom({ user, game: initialGame, onGameStart, onCancel }: Props) {
  const [game, setGame] = useState<Game>(initialGame);
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState("");
  const isHost = game.hostId === user.id;

  const handleGameUpdate = useCallback(
    (updated: Game) => {
      setGame(updated);
      if (updated.phase === "planning") {
        onGameStart(updated);
      }
    },
    [onGameStart]
  );

  useRealtime(game.id, handleGameUpdate);

  const handleStart = async () => {
    setErr("");
    setStarting(true);
    try {
      await gamesApi.startGame(game.id);
      const introData = await aiApi.generateIntro(game.id);
      onGameStart({
        ...game,
        phase: introData.phase as Game["phase"],
        gmLog: introData.gmLog,
        turnStartedAt: introData.turnStartedAt,
      });
    } catch (e: unknown) {
      console.error("[WaitingRoom] start error:", e);
      setErr(e instanceof Error ? e.message : "Ошибка запуска");
      setStarting(false);
    }
  };

  return (
    <div style={S["page"]}>
      <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 28, maxWidth: 480, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>
          {game.scenario.emoji}
        </div>
        <div style={{ fontSize: 18, color: C.accent, marginBottom: 4, letterSpacing: 2 }}>
          {game.scenario.title}
        </div>
        <div style={{ color: C.dim, fontSize: 11, marginBottom: 24, letterSpacing: 1 }}>
          ЗАЛ ОЖИДАНИЯ
        </div>

        {/* Код игры */}
        <div style={{ background: "#0a0a12", borderRadius: 8, padding: "14px 24px", marginBottom: 24, border: "1px solid #2a2035" }}>
          <div style={{ fontSize: 11, color: C.dim, marginBottom: 6, letterSpacing: 1 }}>КОД ДЛЯ ВХОДА</div>
          <div style={{ fontSize: 32, letterSpacing: 8, color: "#ffd700", fontWeight: "bold" }}>
            {game.id}
          </div>
          <div style={{ fontSize: 11, color: C.dim, marginTop: 6 }}>
            Отправьте этот код другим игрокам
          </div>
        </div>

        {/* Список игроков */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 11, color: C.dim, marginBottom: 10, letterSpacing: 1 }}>
            ИГРОКИ ({game.players.length}/{game.maxSlots})
          </div>
          {game.players.map((p, i) => {
            const char = game.characters?.[p.userId];
            return (
              <div key={p.userId} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: "#0a0a12", borderRadius: 6, marginBottom: 6, border: "1px solid #2a2035" }}>
                <span style={{ color: i === 0 ? "#ffd700" : C.dim, fontSize: 14 }}>
                  {i === 0 ? "👑" : "⚔️"}
                </span>
                <div style={{ flex: 1, textAlign: "left" }}>
                  <div style={{ fontSize: 13, color: C.gold }}>{p.displayName}</div>
                  {char && <div style={{ fontSize: 10, color: C.dim }}>{char.name}</div>}
                </div>
                {p.userId === user.id && (
                  <span style={{ fontSize: 10, color: C.ok }}>это вы</span>
                )}
              </div>
            );
          })}
          {Array.from({ length: game.maxSlots - game.players.length }).map((_, i) => (
            <div key={i} style={{ padding: "8px 12px", background: "#060610", borderRadius: 6, marginBottom: 6, border: "1px dashed #2a2035", color: C.dim, fontSize: 12 }}>
              Ожидание игрока...
            </div>
          ))}
        </div>

        {err && <div style={{ ...S["err"], marginBottom: 10 }}>{err}</div>}

        {isHost ? (
          <>
            <button
              style={{ ...S["btnP"], width: "100%", marginBottom: 6, opacity: starting ? 0.6 : 1 }}
              onClick={handleStart}
              disabled={starting}
            >
              {starting ? "Запускаем..." : "▶ НАЧАТЬ ИГРУ"}
            </button>
            {starting && (
              <div style={{ fontSize: 11, color: C.dim, marginBottom: 10 }}>
                Генерация интро может занять до 30 секунд
              </div>
            )}
          </>
        ) : (
          <div style={{ color: C.dim, fontSize: 12, marginBottom: 10 }}>
            Ожидаем хоста...
          </div>
        )}

        <button style={S["btn"]} onClick={onCancel}>Отмена</button>
      </div>
    </div>
  );
}
