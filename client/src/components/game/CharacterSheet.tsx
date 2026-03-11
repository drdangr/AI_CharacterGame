import { useState } from "react";
import { C, font, charPortraitBg, levelColor, statusColors, statusLabels } from "../ui/styles";
import type { Character, Game } from "../../types";

interface Props {
  char: Character;
  game: Game;
  userId: string;
}

export default function CharacterSheet({ char, game, userId }: Props) {
  const [open, setOpen] = useState(true);
  const portraitBg = charPortraitBg(char.name);
  const lvlColor = levelColor(char.level);

  // Игроки в этой игре (для мультиплеера)
  const otherPlayers = game.players.filter((p) => p.userId !== userId);

  const hpPct = Math.max(0, Math.min(100, (char.hp / char.maxHp) * 100));
  const hpColor = hpPct > 50 ? "#44aa44" : hpPct > 25 ? "#c8a84a" : "#cc3333";
  const xpPct = Math.min(100, (char.xp % 100) / char.level);

  return (
    <div style={{ borderBottom: "1px solid #1e1828", flexShrink: 0 }}>
      {/* Аккордеон-хедер */}
      <div
        onClick={() => setOpen(!open)}
        style={{ padding: "10px 14px", cursor: "pointer", display: "flex", alignItems: "center", gap: 10, background: "#0a080f" }}
      >
        {/* Портрет */}
        <div style={{
          width: 36, height: 36, borderRadius: 5, flexShrink: 0,
          background: `linear-gradient(135deg, ${portraitBg}, #1a0830)`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 16, border: `1px solid ${lvlColor}60`,
        }}>
          {char.name.charAt(0).toUpperCase()}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, color: C.gold, fontWeight: "bold" }}>{char.name}</span>
            <span style={{ fontSize: 10, color: lvlColor }}>Ур.{char.level}</span>
          </div>
          {/* HP bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
            <div style={{ flex: 1, height: 4, background: "#1a1020", borderRadius: 2 }}>
              <div style={{ width: `${hpPct}%`, height: "100%", background: hpColor, borderRadius: 2, transition: "width 0.3s" }} />
            </div>
            <span style={{ fontSize: 9, color: hpColor, fontFamily: font }}>{char.hp}/{char.maxHp}</span>
          </div>
        </div>

        <span style={{ color: C.dim, fontSize: 12 }}>{open ? "▲" : "▼"}</span>
      </div>

      {open && (
        <div style={{ padding: "10px 14px", background: "#070710" }}>
          {/* XP */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 10, color: C.dim }}>XP {char.xp}/{char.level * 100}</span>
            <div style={{ flex: 1, height: 3, background: "#1a1020", borderRadius: 2 }}>
              <div style={{ width: `${xpPct}%`, height: "100%", background: "#5a3a80", borderRadius: 2 }} />
            </div>
          </div>

          {/* Навыки */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 10px", marginBottom: 10 }}>
            {Object.entries(char.skills).map(([skill, val]) => (
              <span key={skill} style={{ fontSize: 10, color: "#9a7a50" }}>
                {skill}:{" "}
                <span style={{ color: C.gold }}>{val}</span>
              </span>
            ))}
          </div>

          {/* Инвентарь */}
          <div style={{ fontSize: 10, color: C.dim, marginBottom: 5, letterSpacing: 1 }}>ИНВЕНТАРЬ</div>
          {char.inventory.length === 0 ? (
            <div style={{ color: C.dim, fontSize: 11 }}>Пусто</div>
          ) : (
            char.inventory.map((item, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 4 }}>
                <span style={{ color: statusColors[item.status] ?? "#5a4a28", fontSize: 11, minWidth: 6 }}>•</span>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: 12, color: item.status === "lost" || item.status === "depleted" ? "#5a5a5a" : C.gold }}>
                    {item.name}
                  </span>
                  {item.qty !== 1 && (
                    <span style={{ fontSize: 10, color: C.dim }}> ×{item.qty}</span>
                  )}
                  <span style={{ fontSize: 9, color: statusColors[item.status] ?? "#5a4a28", marginLeft: 6, opacity: 0.8 }}>
                    [{statusLabels[item.status] ?? item.status}]
                  </span>
                  {item.notes && (
                    <div style={{ fontSize: 10, color: "#6a5a30", marginTop: 1 }}>{item.notes}</div>
                  )}
                </div>
              </div>
            ))
          )}

          {/* Другие игроки в мультиплеере */}
          {otherPlayers.length > 0 && (
            <>
              <div style={{ fontSize: 10, color: C.dim, marginTop: 12, marginBottom: 5, letterSpacing: 1 }}>ДРУГИЕ ИГРОКИ</div>
              {otherPlayers.map((p) => (
                <div key={p.userId} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: p.ready ? "#44aa44" : C.dim }}>
                    {p.ready ? "✓" : "○"}
                  </span>
                  <span style={{ fontSize: 11, color: C.dim }}>{p.displayName}</span>
                  {game.characters[p.userId] && (
                    <span style={{ fontSize: 10, color: "#6a5a30" }}>
                      ({game.characters[p.userId].name})
                    </span>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
