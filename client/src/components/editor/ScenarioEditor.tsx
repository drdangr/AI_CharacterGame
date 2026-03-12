import { useState } from "react";
import { scenariosApi } from "../../services/api";
import { C, S, font } from "../ui/styles";
import type { AuthUser, Scenario, ScenarioStatus } from "../../types";

interface Props {
  user: AuthUser;
  editing: Partial<Scenario> | null;
  onSave: (sc: Scenario) => void;
  onCancel: () => void;
}

export default function ScenarioEditor({ user, editing, onSave, onCancel }: Props) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [genre, setGenre] = useState(editing?.genre ?? "Приключение");
  const [task, setTask] = useState(editing?.task ?? "");
  const [status, setStatus] = useState<ScenarioStatus>(editing?.status ?? "local");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!title.trim() || !task.trim()) { setErr("Введите название и задачу"); return; }
    setErr(""); setLoading(true);
    try {
      const saved = await scenariosApi.save({
        ...(editing ?? {}),
        id: editing?.id,
        userId: user.id,
        title: title.trim(),
        genre: genre.trim() || "Приключение",
        task: task.trim(),
        status,
        isCustom: true,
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
          {editing?.id ? "✏️ РЕДАКТИРОВАТЬ СЦЕНАРИЙ" : "✨ НОВЫЙ СЦЕНАРИЙ"}
        </div>

        <label style={S["label"]}>Название</label>
        <input
          style={{ ...S["inp"], marginBottom: 14 }}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Тайна Красного Замка"
          maxLength={60}
        />

        <label style={S["label"]}>Жанр</label>
        <input
          style={{ ...S["inp"], marginBottom: 14 }}
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
          placeholder="Приключение"
          maxLength={40}
        />

        <label style={S["label"]}>Задача игроков</label>
        <textarea
          style={{ ...S["ta"], marginBottom: 4, minHeight: 180 }}
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="Опишите цель, место действия и ограничения. Чем конкретнее — тем интереснее игра."
          maxLength={13000}
          rows={10}
        />
        <div style={{ fontSize: 10, color: C.dim, textAlign: "right", marginBottom: 14 }}>
          {task.length} / 13 000
        </div>

        <div style={{ fontSize: 11, color: C.dim, marginBottom: 14 }}>
          Стартовое снаряжение: Нож, Верёвка, Загадочный предмет
        </div>

        {/* Status toggle */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <label style={{ ...S["label"], marginBottom: 0 }}>Видимость</label>
          <button
            type="button"
            onClick={() => setStatus(status === "public" ? "local" : "public")}
            style={{
              background: status === "public" ? "#0a2010" : "#1a1020",
              border: `1px solid ${status === "public" ? "#2a6a30" : C.dim}`,
              color: status === "public" ? "#50d070" : C.dim,
              padding: "5px 12px", borderRadius: 5, cursor: "pointer",
              fontFamily: font, fontSize: 11, letterSpacing: 0.5,
            }}
          >
            {status === "public" ? "🌐 Публичный" : "🔒 Приватный"}
          </button>
          <span style={{ fontSize: 9, color: C.dim }}>
            {status === "public" ? "Виден всем игрокам" : "Виден только вам"}
          </span>
        </div>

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
