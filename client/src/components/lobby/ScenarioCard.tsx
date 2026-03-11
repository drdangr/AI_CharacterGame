import { C, font } from "../ui/styles";
import type { Scenario } from "../../types";

interface Props {
  sc: Scenario;
  selected: boolean;
  onSelect: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export default function ScenarioCard({ sc, selected, onSelect, onEdit, onDelete }: Props) {
  return (
    <div
      onClick={onSelect}
      style={{
        background: selected ? "#1a1028" : sc.color ?? "#0a0a14",
        border: `1px solid ${selected ? "#e8c76b" : "#2a2035"}`,
        borderRadius: 8,
        padding: 12,
        cursor: "pointer",
        transition: "border-color 0.15s",
        position: "relative",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: 20 }}>{sc.emoji}</span>
        <span style={{ fontSize: 13, color: selected ? "#e8c76b" : C.gold, fontWeight: "bold" }}>
          {sc.title}
        </span>
      </div>
      <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{sc.genre}</div>
      <div style={{ fontSize: 11, color: "#9a8a5a", lineHeight: 1.4, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as "vertical" }}>
        {sc.task}
      </div>

      {/* Кнопки для кастомных сценариев */}
      {sc.isCustom && (onEdit || onDelete) && (
        <div style={{ position: "absolute", top: 8, right: 8, display: "flex", gap: 4 }}>
          {onEdit && (
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
              style={{ background: "transparent", border: `1px solid ${C.dim}`, color: C.dim, padding: "2px 6px", borderRadius: 4, cursor: "pointer", fontFamily: font, fontSize: 9 }}
            >
              ✏️
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              style={{ background: "transparent", border: "1px solid #441111", color: "#883333", padding: "2px 6px", borderRadius: 4, cursor: "pointer", fontFamily: font, fontSize: 9 }}
            >
              🗑
            </button>
          )}
        </div>
      )}
    </div>
  );
}
