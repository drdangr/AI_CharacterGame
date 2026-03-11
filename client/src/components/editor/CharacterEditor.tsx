import { useState } from "react";
import { charactersApi } from "../../services/api";
import { C, S } from "../ui/styles";
import type { AuthUser, Character } from "../../types";

interface Props {
  user: AuthUser;
  editing: Partial<Character> | null;
  onSave: (char: Character) => void;
  onCancel: () => void;
}

export default function CharacterEditor({ user, editing, onSave, onCancel }: Props) {
  const [name, setName] = useState(editing?.name ?? "");
  const [desc, setDesc] = useState(editing?.description ?? "");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) { setErr("Введите имя персонажа"); return; }
    setErr(""); setLoading(true);
    try {
      const saved = await charactersApi.save({
        ...(editing ?? {}),
        id: editing?.id,
        userId: user.id,
        name: name.trim(),
        description: desc.trim(),
      });
      onSave(saved);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={S["page"]}>
      <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 24, maxWidth: 480, width: "100%" }}>
        <div style={{ fontSize: 18, color: C.accent, marginBottom: 20, letterSpacing: 2 }}>
          {editing?.id ? "✏️ РЕДАКТИРОВАТЬ ПЕРСОНАЖА" : "✨ НОВЫЙ ПЕРСОНАЖ"}
        </div>

        <label style={S["label"]}>Имя персонажа</label>
        <input
          style={{ ...S["inp"], marginBottom: 14 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Джек Хаммер"
          maxLength={40}
        />

        <label style={S["label"]}>Описание и характер</label>
        <textarea
          style={{ ...S["ta"], marginBottom: 14, minHeight: 100 }}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Бывший техасский рейнджер, циник с золотым сердцем. Метко стреляет, плохо врёт."
          maxLength={300}
          rows={4}
        />

        {editing?.id && (
          <div style={{ fontSize: 11, color: C.dim, marginBottom: 14, padding: "8px 12px", background: "#0a0a12", borderRadius: 5 }}>
            📊 Уровень {editing.level ?? 1} | XP {editing.xp ?? 0} | HP {editing.hp ?? 100}/{editing.maxHp ?? 100}
          </div>
        )}

        {err && <div style={S["err"]}>{err}</div>}

        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <button style={{ ...S["btnP"], flex: 1, opacity: loading ? 0.6 : 1 }} onClick={handleSave} disabled={loading}>
            {loading ? "..." : "СОХРАНИТЬ"}
          </button>
          <button style={S["btn"]} onClick={onCancel}>Отмена</button>
        </div>
      </div>
    </div>
  );
}
