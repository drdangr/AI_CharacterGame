import { useEffect, useRef } from "react";
import { C } from "../ui/styles";
import type { Game } from "../../types";

interface Props {
  game: Game;
  gmTyping: boolean;
}

// Рендерит строки GM-лога с подсветкой специальных маркеров
function renderLine(text: string, idx: number) {
  const lines = text.split("\n");
  return (
    <div key={idx} style={{ marginBottom: 14 }}>
      {lines.map((line, li) => {
        if (line.startsWith("✨") || line.includes("LEVEL UP")) {
          return (
            <div key={li} style={{ color: "#ffd700", fontSize: 13, fontWeight: "bold", margin: "4px 0" }}>
              {line}
            </div>
          );
        }
        if (line.startsWith("===") && line.includes("КОНЕЦ")) {
          return (
            <div key={li} style={{ color: "#cc3333", fontSize: 14, fontWeight: "bold", textAlign: "center", margin: "8px 0", letterSpacing: 2 }}>
              {line}
            </div>
          );
        }
        return (
          <div key={li} style={{ color: "#c8b870", fontSize: 13, lineHeight: 1.6 }}>
            {line || "\u00A0"}
          </div>
        );
      })}
    </div>
  );
}

export default function GmLog({ game, gmTyping }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollTo(0, 99999);
  }, [game.gmLog.length, gmTyping]);

  const isPhaseLabel = (): string => {
    switch (game.phase) {
      case "intro": return "ВСТУПЛЕНИЕ";
      case "planning": return `ХОД ${game.turn} — ПЛАНИРОВАНИЕ`;
      case "resolving": return `ХОД ${game.turn} — ОБРАБОТКА...`;
      case "ended": return "ИГРА ЗАВЕРШЕНА";
    }
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Заголовок */}
      <div style={{ padding: "10px 14px", borderBottom: "1px solid #1e1828", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
        <div>
          <span style={{ fontSize: 12, color: "#e8c76b", letterSpacing: 2 }}>
            {game.scenario.emoji} {game.scenario.title}
          </span>
        </div>
        <span style={{ fontSize: 10, color: "#5a4a28", letterSpacing: 1 }}>
          {isPhaseLabel()}
        </span>
      </div>

      {/* Лог сообщений GM */}
      <div ref={ref} style={{ flex: 1, overflow: "auto", padding: "14px 16px" }}>
        {game.gmLog.length === 0 && !gmTyping && (
          <div style={{ color: "#5a4a28", fontSize: 12, textAlign: "center", marginTop: 40 }}>
            Мастер игры готовит вступление...
          </div>
        )}
        {game.gmLog.map((entry, i) => (
          <div key={i}>
            {entry.turn > 0 && (
              <div style={{ fontSize: 10, color: "#3a2a10", marginBottom: 6, letterSpacing: 1, textTransform: "uppercase" }}>
                ── Ход {entry.turn} ──────────────────────────
              </div>
            )}
            {renderLine(entry.text, i)}
          </div>
        ))}
        {gmTyping && (
          <div style={{ color: "#5a4a28", fontSize: 12, fontStyle: "italic" }}>
            Мастер игры пишет
            <span style={{ animation: "blink 1s infinite" }}> ...</span>
          </div>
        )}
        {game.phase === "ended" && (
          <div style={{ textAlign: "center", marginTop: 20, padding: "16px", background: "#1a0808", border: "1px solid #441111", borderRadius: 8 }}>
            <div style={{ fontSize: 16, color: "#cc3333", marginBottom: 8, letterSpacing: 2 }}>ИГРА ЗАВЕРШЕНА</div>
            <div style={{ fontSize: 12, color: C.dim }}>
              {game.players.map((p) => {
                const char = game.characters?.[p.userId];
                return char ? (
                  <span key={p.userId} style={{ marginRight: 12 }}>
                    {char.name}: Ур.{char.level} / XP {char.xp}
                  </span>
                ) : null;
              })}
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes blink { 0%, 100% { opacity: 1 } 50% { opacity: 0.3 } }
      `}</style>
    </div>
  );
}
