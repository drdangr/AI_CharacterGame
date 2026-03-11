import { C, font, charPortraitBg, levelColor } from "../ui/styles";
import type { Character } from "../../types";

interface Props {
  char: Character;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export default function CharacterCard({ char, selected, onSelect, onEdit, onDelete }: Props) {
  const portraitBg = charPortraitBg(char.name);
  const lvlColor = levelColor(char.level);
  const initial = char.name.charAt(0).toUpperCase();

  return (
    <div
      onClick={onSelect}
      style={{
        background: selected ? "#1a1028" : "#0a0a14",
        border: `1px solid ${selected ? C.accent : "#2a2035"}`,
        borderRadius: 8,
        padding: 12,
        cursor: "pointer",
        display: "flex",
        gap: 12,
        alignItems: "flex-start",
        transition: "border-color 0.15s",
      }}
    >
      {/* Портрет */}
      <div
        style={{
          width: 48, height: 48, borderRadius: 6, flexShrink: 0,
          background: `linear-gradient(135deg, ${portraitBg}, #1a0830)`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 22, border: `1px solid ${lvlColor}40`,
        }}
      >
        {initial}
      </div>

      {/* Инфо */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, color: selected ? C.accent : C.gold, fontWeight: "bold", marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {char.name}
        </div>
        <div style={{ fontSize: 10, color: C.dim, marginBottom: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {char.description || "Нет описания"}
        </div>
        <div style={{ fontSize: 10, color: lvlColor }}>
          Ур.{char.level} · HP {char.hp}/{char.maxHp} · XP {char.xp}
        </div>
      </div>

      {/* Кнопки */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, flexShrink: 0 }}>
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
          style={{ background: "transparent", border: `1px solid ${C.dim}`, color: C.dim, padding: "2px 8px", borderRadius: 4, cursor: "pointer", fontFamily: font, fontSize: 10 }}
        >
          ✏️
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          style={{ background: "transparent", border: "1px solid #441111", color: "#883333", padding: "2px 8px", borderRadius: 4, cursor: "pointer", fontFamily: font, fontSize: 10 }}
        >
          🗑
        </button>
      </div>
    </div>
  );
}
