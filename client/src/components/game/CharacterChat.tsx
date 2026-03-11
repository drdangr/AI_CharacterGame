import { useEffect, useRef } from "react";
import { C, S, font } from "../ui/styles";
import Timer from "./Timer";
import CharacterSheet from "./CharacterSheet";
import type { AuthUser, Character, ChatLine, Game } from "../../types";

interface Props {
  user: AuthUser;
  game: Game;
  char: Character | null;
  chat: ChatLine[];
  chatIn: string;
  setChatIn: (v: string) => void;
  charTyping: boolean;
  gmTyping: boolean;
  deciding: boolean;
  actSent: boolean;
  countdown: number | null;
  onSendMsg: () => void;
  onAct: () => void;
  onExit: () => void;
}

export default function CharacterChat({
  user, game, char, chat, chatIn, setChatIn,
  charTyping, gmTyping, deciding, actSent, countdown,
  onSendMsg, onAct, onExit,
}: Props) {
  const chatRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatRef.current?.scrollTo(0, 99999);
  }, [chat.length, charTyping]);

  const isPlanning = game.phase === "planning";
  const isResolving = game.phase === "resolving";
  const isEnded = game.phase === "ended";
  const myPlayer = game.players.find((p) => p.userId === user.id);
  const waitingFor = isPlanning && !actSent
    ? null
    : game.players.filter((p) => !p.ready && p.userId !== user.id);

  const actDisabled = actSent || deciding || gmTyping || !isPlanning;
  const inputDisabled = charTyping || !isPlanning || isEnded;
  const sendDisabled = inputDisabled || !chatIn.trim();

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Карточка персонажа */}
      {char && <CharacterSheet char={char} game={game} userId={user.id} />}

      {/* Заголовок чата */}
      <div style={{ padding: "8px 14px", borderBottom: "1px solid #1e1828", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
        <span style={{ fontSize: 11, color: "#5a4a28", letterSpacing: 1 }}>
          {char?.name ?? "Персонаж"}
          {isResolving && " — ждём результата..."}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {countdown !== null && (
            <Timer countdown={countdown} turnDuration={game.settings.turnDuration} />
          )}
          <button style={{ ...S["btn"], fontSize: 10, padding: "4px 8px" }} onClick={onExit}>✕ Выйти</button>
        </div>
      </div>

      {/* Чат */}
      <div ref={chatRef} style={{ flex: 1, overflow: "auto", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
        {chat.map((msg, i) => {
          const isUser = msg.r === "u";
          const isReport = msg.t.startsWith("📋");
          const isLevelUp = msg.t.startsWith("✨");
          return (
            <div key={i} style={{ display: "flex", flexDirection: isUser ? "row-reverse" : "row", gap: 8, alignItems: "flex-start" }}>
              {!isUser && (
                <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#1a0820", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0, marginTop: 2 }}>
                  {char?.name.charAt(0) ?? "?"}
                </div>
              )}
              <div style={{
                maxWidth: "80%",
                background: isUser ? "#1a2808" : isReport ? "#1a1a0a" : isLevelUp ? "#1a1208" : "#0f0f1a",
                border: `1px solid ${isUser ? "#3a4a18" : isReport ? "#3a3a18" : isLevelUp ? "#5a4a10" : "#2a2035"}`,
                borderRadius: isUser ? "10px 2px 10px 10px" : "2px 10px 10px 10px",
                padding: "8px 12px",
              }}>
                {msg.t.split("\n").map((line, li) => (
                  <div key={li} style={{
                    fontSize: 12,
                    color: isUser ? "#a0d060" : isLevelUp ? "#ffd700" : "#c8b870",
                    lineHeight: 1.5,
                    fontFamily: font,
                  }}>
                    {line || "\u00A0"}
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {charTyping && (
          <div style={{ color: "#5a4a28", fontSize: 11, fontStyle: "italic", paddingLeft: 32 }}>
            {char?.name} печатает...
          </div>
        )}

        {/* Статус ожидания других игроков */}
        {actSent && isPlanning && waitingFor && waitingFor.length > 0 && (
          <div style={{ textAlign: "center", color: C.dim, fontSize: 11, padding: "6px 0" }}>
            Ждём: {waitingFor.map((p) => p.displayName).join(", ")}
          </div>
        )}
      </div>

      {/* Ввод + кнопки */}
      {!isEnded && (
        <div style={{ padding: "10px 14px", borderTop: "1px solid #1e1828", flexShrink: 0 }}>
          {/* Статус */}
          {(myPlayer?.ready || actSent) && (
            <div style={{ fontSize: 11, color: "#44aa44", marginBottom: 6, textAlign: "center" }}>
              ✓ Рапорт отправлен — ждём других игроков
            </div>
          )}
          {isResolving && (
            <div style={{ fontSize: 11, color: C.dim, marginBottom: 6, textAlign: "center" }}>
              ⏳ Мастер игры обрабатывает ход...
            </div>
          )}

          {/* Кнопка ДЕЙСТВУЙ */}
          {!actSent && isPlanning && (
            <button
              style={{ ...S["btnAct"], width: "100%", marginBottom: 8, opacity: actDisabled ? 0.4 : 1 }}
              onClick={onAct}
              disabled={actDisabled}
            >
              {deciding ? "СОСТАВЛЯЕМ РАПОРТ..." : "⚡ ДЕЙСТВУЙ"}
            </button>
          )}

          {/* Поле ввода чата */}
          {isPlanning && (
            <div style={{ display: "flex", gap: 8 }}>
              <input
                ref={inputRef}
                style={{ ...S["inp"], flex: 1 }}
                value={chatIn}
                onChange={(e) => setChatIn(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && onSendMsg()}
                placeholder={`Сообщение для ${char?.name ?? "персонажа"}...`}
                disabled={inputDisabled}
                maxLength={500}
              />
              <button
                style={{ ...S["btn"], flexShrink: 0, opacity: sendDisabled ? 0.5 : 1 }}
                onClick={onSendMsg}
                disabled={sendDisabled}
              >
                ▷
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
