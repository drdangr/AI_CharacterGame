import { useState, useEffect, useRef, useCallback } from "react";
import { aiApi, gamesApi } from "../services/api";
import { useRealtime } from "./useRealtime";
import type { AuthUser, Character, ChatLine, Game } from "../types";

export function useGame(initialGame: Game, user: AuthUser) {
  const [game, setGame] = useState<Game>(initialGame);
  const [char, setChar] = useState<Character | null>(
    initialGame.characters[user.id] ?? null
  );
  const [chat, setChat] = useState<ChatLine[]>(() => {
    const c = initialGame.characters[user.id];
    const firstLine = c
      ? `${user.displayName}, я — ${c.name}. ${(c.description || "").split(".")[0].trim()}.\nСнаряжение: ${(c.inventory ?? []).map((i) => i.name).join(", ")}. Жду вводного слова мастера.`
      : "Жду начала игры...";
    return [{ r: "a" as const, t: firstLine }];
  });
  const [chatIn, setChatIn] = useState("");
  const [charTyping, setCharTyping] = useState(false);
  const [gmTyping, setGmTyping] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [actSent, setActSent] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const resolvingRef = useRef(false);
  const isHost = game.hostId === user.id;

  // ── Realtime обновления ────────────────────────────────────────────────────
  const handleGameUpdate = useCallback(
    (updated: Game) => {
      setGame(updated);
      // Если GM вернул игру в planning — сбрасываем флаг actSent для тех кто не готов
      const me = updated.players.find((p) => p.userId === user.id);
      if (me && !me.ready && updated.phase === "planning") {
        setActSent(false);
      }
      // Синхронизируем персонажа из обновлённого стейта игры
      const updChar = updated.characters[user.id];
      if (updChar) setChar(updChar);
      // Если GM завершил резолюцию (phase стал planning) — сбрасываем resolving ref
      if (updated.phase === "planning") {
        resolvingRef.current = false;
        setGmTyping(false);
      }
      // Хост проверяет: нужна ли автоматическая резолюция после того как все готовы
      if (
        updated.phase === "planning" &&
        updated.players.every((p) => p.ready) &&
        isHost &&
        !resolvingRef.current
      ) {
        handleResolve(updated);
      }
    },
    [user.id, isHost] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useRealtime(game.id, handleGameUpdate);

  // ── Countdown таймер ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!game.turnStartedAt || game.phase !== "planning") {
      setCountdown(null);
      return;
    }
    const dur = game.settings?.turnDuration ?? 180;
    const tick = () =>
      setCountdown(Math.max(0, dur - Math.floor((Date.now() - game.turnStartedAt!) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [game.turnStartedAt, game.phase, game.settings?.turnDuration]);

  // ── Хост: автоматическая экспирация хода ──────────────────────────────────
  useEffect(() => {
    if (!isHost || game.phase !== "planning" || !game.turnStartedAt) return;
    const dur = game.settings?.turnDuration ?? 180;
    const elapsed = (Date.now() - game.turnStartedAt) / 1000;
    if (elapsed >= dur && !resolvingRef.current) {
      triggerExpiry(game);
    }
  }); // runs on each render — lightweight check

  // ── Экспирация хода ────────────────────────────────────────────────────────
  const triggerExpiry = async (g: Game) => {
    if (resolvingRef.current) return;
    resolvingRef.current = true;
    setGmTyping(true);

    const gmText = g.gmLog?.length > 0 ? g.gmLog[g.gmLog.length - 1].text : "";
    const cleanChat = chat.filter((m) => !m.t.startsWith("📋") && !m.t.startsWith("✨"));

    // Для не-готовых игроков генерируем рапорты и отправляем
    for (const p of g.players) {
      if (p.ready) continue;
      if (p.userId === user.id && char) {
        try {
          const { report, inventory } = await aiApi.generateReport({
            gameId: g.id,
            characterId: char.id,
            chatHistory: cleanChat,
            lastGmText: gmText,
          });
          setChar((prev) => (prev ? { ...prev, inventory } : prev));
          await gamesApi.submitAction(g.id, report, inventory);
        } catch {
          await gamesApi.submitAction(g.id, "растерянно топчется на месте", []);
        }
      }
    }

    await handleResolve(g);
  };

  // ── Резолюция GM ──────────────────────────────────────────────────────────
  const handleResolve = async (g: Game) => {
    if (resolvingRef.current) return;
    resolvingRef.current = true;
    setGmTyping(true);
    try {
      const { game: updatedGame } = await aiApi.resolveGM(g.id);
      if (!updatedGame) return; // Realtime обновит стейт через подписку
      setGame(updatedGame);
      const updChar = updatedGame.characters[user.id];
      if (updChar) {
        setChar(updChar);
        // Проверяем level-up в gmLog
        const lastEntry = updatedGame.gmLog[updatedGame.gmLog.length - 1];
        if (lastEntry?.text.includes("LEVEL UP")) {
          setChat((prev) => [
            ...prev,
            { r: "a", t: `✨ Level Up! Достиг ${updChar.level} уровня!` },
          ]);
        }
      }
      setActSent(false);
    } catch (err) {
      console.error("[useGame] resolveGM error:", err);
    } finally {
      resolvingRef.current = false;
      setGmTyping(false);
    }
  };

  // ── Отправить сообщение в чат ─────────────────────────────────────────────
  const handleSendMsg = async () => {
    if (!chatIn.trim() || charTyping || !char) return;
    const msg = chatIn.trim();
    setChatIn("");
    const nc: ChatLine[] = [...chat, { r: "u", t: msg }];
    setChat(nc);
    setCharTyping(true);

    const lastGmText = game.gmLog?.length > 0 ? game.gmLog[game.gmLog.length - 1].text : "";

    try {
      const { reply } = await aiApi.sendMessage({
        gameId: game.id,
        characterId: char.id,
        history: nc.map((m) => ({
          role: m.r === "u" ? "user" : "assistant",
          content: m.t,
        })),
        lastGmText,
      });
      setChat([...nc, { r: "a", t: reply }]);
    } catch (err) {
      console.error("[useGame] sendMessage error:", err);
      setChat([...nc, { r: "a", t: "⚠️ Ошибка соединения." }]);
    } finally {
      setCharTyping(false);
    }
  };

  // ── Действуй! — генерировать рапорт ───────────────────────────────────────
  const handleAct = async () => {
    if (actSent || deciding || gmTyping || !char) return;
    setDeciding(true);

    const cleanChat = chat.filter((m) => !m.t.startsWith("📋") && !m.t.startsWith("✨"));
    const lastGmText = game.gmLog?.length > 0 ? game.gmLog[game.gmLog.length - 1].text : "";

    try {
      const { report, inventory } = await aiApi.generateReport({
        gameId: game.id,
        characterId: char.id,
        chatHistory: cleanChat,
        lastGmText,
      });

      // Оптимистичное обновление инвентаря
      setChar((prev) => (prev ? { ...prev, inventory } : prev));
      setChat((prev) => [...prev, { r: "a", t: `📋 Рапорт отправлен мастеру:\n${report}` }]);

      const { allReady, game: updatedGame } = await gamesApi.submitAction(
        game.id,
        report,
        inventory
      );

      setGame(updatedGame);
      setActSent(true);

      // Если все игроки готовы и я хост — запускаю резолюцию
      if (allReady && isHost) {
        await handleResolve(updatedGame);
      }
    } catch (err) {
      console.error("[useGame] handleAct error:", err);
    } finally {
      setDeciding(false);
    }
  };

  const lastGmText = () =>
    game.gmLog?.length > 0 ? game.gmLog[game.gmLog.length - 1].text : "";

  return {
    game,
    char,
    chat,
    chatIn,
    setChatIn,
    charTyping,
    gmTyping,
    deciding,
    actSent,
    countdown,
    isHost,
    lastGmText,
    handleSendMsg,
    handleAct,
  };
}
