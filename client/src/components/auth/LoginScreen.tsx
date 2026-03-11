import { useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { C, S, font } from "../ui/styles";

export default function LoginScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);

  const handleSubmit = async () => {
    setErr("");
    if (!email.trim() || !password.trim()) {
      setErr("Заполните email и пароль");
      return;
    }
    if (mode === "register" && !displayName.trim()) {
      setErr("Введите имя персонажа");
      return;
    }
    setLoading(true);
    try {
      if (mode === "login") {
        await signIn(email.trim(), password);
      } else {
        await signUp(email.trim(), password, displayName.trim());
        setRegistered(true);
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Ошибка входа");
    } finally {
      setLoading(false);
    }
  };

  if (registered) {
    return (
      <div style={S["page"]}>
        <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 32, maxWidth: 400, width: "100%", textAlign: "center" }}>
          <div style={{ fontSize: 44, marginBottom: 10 }}>✉️</div>
          <div style={{ fontSize: 18, color: C.accent, marginBottom: 12 }}>Проверьте почту</div>
          <div style={{ color: C.gold, fontSize: 13, lineHeight: 1.6 }}>
            Мы отправили письмо на <strong>{email}</strong>.<br />
            Подтвердите адрес и войдите в игру.
          </div>
          <button style={{ ...S["btn"], marginTop: 20 }} onClick={() => setRegistered(false)}>
            Войти
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={S["page"]}>
      <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 32, maxWidth: 400, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 44, marginBottom: 10 }}>⚔</div>
        <div style={{ fontSize: 26, fontWeight: "bold", color: C.accent, letterSpacing: 4, marginBottom: 4 }}>
          TEXT QUEST
        </div>
        <div style={{ color: C.dim, fontSize: 11, marginBottom: 28, letterSpacing: 1 }}>
          МУЛЬТИПЛЕЕРНЫЙ ТЕКСТОВЫЙ РОЛЕВОЙ КВЕСТ
        </div>

        {/* Переключатель режима */}
        <div style={{ display: "flex", marginBottom: 20, borderRadius: 6, overflow: "hidden", border: "1px solid #2a2035" }}>
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setErr(""); }}
              style={{
                flex: 1, padding: "8px 0", fontFamily: font, fontSize: 12, cursor: "pointer",
                background: mode === m ? "#2a1e06" : "#0a0a12",
                color: mode === m ? "#ffd700" : C.dim,
                border: "none",
                borderRight: m === "login" ? "1px solid #2a2035" : "none",
              }}
            >
              {m === "login" ? "Войти" : "Регистрация"}
            </button>
          ))}
        </div>

        {mode === "register" && (
          <>
            <label style={S["label"]}>Ваше имя</label>
            <input
              style={{ ...S["inp"], marginBottom: 12, textAlign: "center" }}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Как вас зовут в игре?"
            />
          </>
        )}

        <label style={S["label"]}>Email</label>
        <input
          style={{ ...S["inp"], marginBottom: 12, textAlign: "center" }}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="your@email.com"
        />

        <label style={S["label"]}>Пароль</label>
        <input
          style={{ ...S["inp"], marginBottom: 16, textAlign: "center" }}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="••••••••"
        />

        {err && <div style={S["err"]}>{err}</div>}

        <button
          style={{ ...S["btnP"], marginTop: 12, width: "100%", opacity: loading ? 0.6 : 1 }}
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading ? "..." : mode === "login" ? "ВОЙТИ" : "ЗАРЕГИСТРИРОВАТЬСЯ"}
        </button>
      </div>
    </div>
  );
}
