import { useState, useEffect, useRef } from "react";

// ── SCENARIOS ─────────────────────────────────────────────────────────────────
const SCENARIOS = [
  {
    id: "wild_west", emoji: "🤠", title: "Золото Дикого Запада",
    setting: "Дикий Запад, 1882 год", genre: "Экстракшен",
    task: "В городок Дёрт-Крик едет конвой Wells Fargo с золотом. Похитите груз из охраняемого банка и доберитесь до точки выхода на северной окраине до прихода подкрепления.",
    startItems: ["Кольт 1873 (6 патронов)", "Лассо", "Фляга с виски"],
    color: "#3a2010",
  },
  {
    id: "space", emoji: "🚀", title: "Орбитальный Взлом",
    setting: "Орбитальная станция «Гермес-7», 2387 год", genre: "Sci-fi",
    task: "На станции хранится квантовый ИИ-чип стоимостью в триллион кредитов. Похитите его и доберитесь до стыковочного отсека до прихода патруля.",
    startItems: ["Плазменный резак", "Голо-декой", "Нейросканер"],
    color: "#0a1a2a",
  },
  {
    id: "dungeon", emoji: "⚔️", title: "Логово Дракона",
    setting: "Средневековое фэнтези, подземелье Громового Пика", genre: "Данжн",
    task: "Дракон Скарол спит на горе сокровищ. Унесите хоть что-нибудь ценное и выберитесь живыми из пещеры.",
    startItems: ["Короткий меч", "Факел ×3", "Верёвка 10м", "Зелье лечения"],
    color: "#1a1010",
  },
  {
    id: "heist", emoji: "🎭", title: "Ограбление Оперы",
    setting: "Париж, 1923 год", genre: "Стелс",
    task: "В сейфе директора парижской оперы хранится легендарный бриллиант «Слеза Марии». Вечером премьеры — идеальное прикрытие. Возьмите камень и исчезните до антракта.",
    startItems: ["Смокинг/Вечернее платье", "Отмычки", "Флакон хлороформа"],
    color: "#1a1020",
  },
  {
    id: "custom", emoji: "✏️", title: "Свой сценарий",
    setting: "", genre: "Приключение",
    task: "",
    startItems: ["Нож", "Верёвка", "Загадочный предмет"],
    color: "#101018",
  },
];

// ── STORAGE / API ─────────────────────────────────────────────────────────────
const genId = () => Math.random().toString(36).slice(2, 8).toUpperCase();
async function sg(k, v, sh = false) {
  try { return await window.storage.set(k, JSON.stringify(v), sh); } catch { return null; }
}
async function gg(k, sh = false) {
  try { const r = await window.storage.get(k, sh); return r ? JSON.parse(r.value) : null; } catch { return null; }
}
async function gl(prefix, sh = false) {
  try { const r = await window.storage.list(prefix, sh); return r?.keys || []; } catch { return []; }
}
async function claude(sys, msgs, max = 900) {
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: max, system: sys, messages: msgs }),
    });
    const d = await r.json();
    return d.content?.[0]?.text || "...";
  } catch { return "⚠️ Ошибка соединения."; }
}

// Tool-use loop: отправляет запрос, выполняет инструменты локально, повторяет до финального текста
async function claudeTools(sys, msgs, tools, onTool, max = 900) {
  try {
    const messages = [...msgs];
    for (let round = 0; round < 8; round++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: max, system: sys, messages, tools }),
      });
      const d = await r.json();
      const content = d.content || [];
      const toolUses = content.filter(b => b.type === "tool_use");
      if (!toolUses.length) return content.filter(b => b.type === "text").map(b => b.text).join("") || "...";
      messages.push({ role: "assistant", content });
      const results = toolUses.map(tu => ({ type: "tool_result", tool_use_id: tu.id, content: String(onTool(tu.name, tu.input)) }));
      messages.push({ role: "user", content: results });
    }
    return "...";
  } catch { return "⚠️ Ошибка соединения."; }
}

// Инструменты персонажа — читать/обновлять свой инвентарь
const CHAR_TOOLS = [
  { name: "read_inventory", description: "Прочитать текущее состояние инвентаря и характеристики персонажа", input_schema: { type: "object", properties: {} } },
  { name: "update_item", description: "Обновить предмет инвентаря: статус, количество, заметки", input_schema: { type: "object", properties: {
    name:   { type: "string", description: "Точное название предмета" },
    status: { type: "string", enum: ["ready","used","broken","depleted","lost"], description: "Новый статус" },
    qty:    { type: "number", description: "Новое количество" },
    notes:  { type: "string", description: "Заметки (например: 'осталось 3 патрона')" },
  }, required: ["name"] } },
];

// Инструменты GM — читать и изменять инвентари всех персонажей
const GM_TOOLS = [
  { name: "read_all_inventories", description: "Прочитать инвентари всех персонажей", input_schema: { type: "object", properties: {} } },
  { name: "update_character_item", description: "Обновить предмет в инвентаре персонажа", input_schema: { type: "object", properties: {
    char_name: { type: "string", description: "Имя персонажа" },
    item_name: { type: "string", description: "Точное название предмета" },
    status:    { type: "string", enum: ["ready","used","broken","depleted","lost"] },
    qty:       { type: "number" },
    notes:     { type: "string" },
  }, required: ["char_name","item_name"] } },
  { name: "add_character_item", description: "Добавить новый предмет персонажу (найден, получен, создан)", input_schema: { type: "object", properties: {
    char_name: { type: "string" },
    name:      { type: "string" },
    qty:       { type: "number" },
    notes:     { type: "string" },
  }, required: ["char_name","name"] } },
];

// Нормализовать элемент инвентаря к объекту
function normItem(i) {
  if (typeof i === "string") return { name: i, qty: 1, status: "ready", notes: "" };
  return { qty: 1, status: "ready", notes: "", ...i };
}
function fmtInv(inv) {
  return inv.map(i => `• ${i.name} [${i.status}${i.qty !== 1 ? ` ×${i.qty}` : ""}${i.notes ? ` — ${i.notes}` : ""}]`).join("\n");
}

// ── PROMPTS ───────────────────────────────────────────────────────────────────
// Промпт фазы ПЛАНИРОВАНИЯ — только обсуждение, никаких действий
function charPrompt(c, sc, lastGmText) {
  const gmCtx = lastGmText ? `\nПОСЛЕДНЕЕ СООБЩЕНИЕ МАСТЕРА ИГРЫ:\n${lastGmText}\n` : "";
  return `Ты — ${c.name}. ${c.description}
ХАРАКТЕРИСТИКИ: HP ${c.hp}/${c.maxHp} | Уровень ${c.level} | XP ${c.xp}
НАВЫКИ: ${Object.entries(c.skills).map(([k,v])=>`${k}:${v}`).join(" | ")}
ИНВЕНТАРЬ:\n${fmtInv(c.inventory.map(normItem))}
СЕТТИНГ: ${sc.setting} | ЖАНР: ${sc.genre} | ЗАДАЧА: ${sc.task}
${gmCtx}
═══ ФАЗА ПЛАНИРОВАНИЯ ═══
Сейчас между ходами. Ты ОБСУЖДАЕШЬ план с игроком — не действуешь.
Твоя роль: анализировать ситуацию, задавать уточняющие вопросы, предлагать варианты, оценивать риски — строго исходя из своего инвентаря и навыков.
НЕ описывай действия как уже совершённые. НЕ пиши "я пошёл", "я сделал" — только намерения и планы.
Отвечай от первого лица, кратко, атмосферно.`;
}

// Промпт генерации РАПОРТА для гейм-мастера — вызывается при нажатии "ДЕЙСТВУЙ" или по таймеру
function charReportPrompt(c, sc, chatHistory, lastGmText) {
  const hasHistory = chatHistory.length > 0;
  const history = hasHistory
    ? chatHistory.slice(-8).map(m => `${m.r === "u" ? "Игрок" : "Ты"}: ${m.t}`).join("\n")
    : null;
  const gmCtx = lastGmText ? `\nТЕКУЩАЯ СИТУАЦИЯ (от Мастера Игры):\n${lastGmText}\n` : "";
  const instruction = hasHistory
    ? `Исходи из плана выработанного с игроком, своего характера и реальных возможностей.`
    : `Игрок не дал указаний. Действуй самостоятельно — исходя из своего характера, задачи, навыков и того, что знаешь о ситуации. Прояви инициативу.`;
  return `Ты — ${c.name}. ${c.description}
ХАРАКТЕРИСТИКИ: HP ${c.hp}/${c.maxHp} | Уровень ${c.level} | XP ${c.xp}
НАВЫКИ: ${Object.entries(c.skills).map(([k,v])=>`${k}:${v}`).join(" | ")}
СЕТТИНГ: ${sc.setting} | ЗАДАЧА: ${sc.task}
${gmCtx}
${history ? `РАЗГОВОР С ИГРОКОМ В ЭТОТ ХОД:\n${history}\n` : ""}
═══ СОСТАВЬ РАПОРТ ДЛЯ МАСТЕРА ИГРЫ ═══
ВАЖНО: Сначала вызови read_inventory чтобы проверить что у тебя есть и в каком состоянии.
Затем опиши КОНКРЕТНО что ты делаешь в этот ход: последовательность действий, какие именно предметы используешь (только те что в инвентаре со статусом ready), как именно, на что рассчитываешь.
Если используешь предмет — вызови update_item чтобы обновить его статус/количество.
${instruction}
Пиши от первого лица, 3-5 предложений. Только сами действия, без внутренних рассуждений.`;
}

// Промпт вводного сообщения GM — генерируется один раз при старте
function gmIntroPrompt(sc) {
  return `Ты — Мастер Игры. ${sc.emoji} «${sc.title}»
Сеттинг: ${sc.setting} | Жанр: ${sc.genre}
Задача игроков: ${sc.task}

Напиши вводное сообщение для начала игры (не более 600 знаков):
• Атмосферно опиши место действия и момент, с которого начинается история
• Кратко обозначь ситуацию и задачу
• Закончи фразой, которая даёт игрокам первый импульс к действию
Только русский язык. Никаких заголовков и списков — сплошной текст.`;
}

// Промпт хода GM — получает worldState + рапорты персонажей
function gmPrompt(sc, worldState) {
  const ws = worldState
    ? `\nСОСТОЯНИЕ МИРА (обновляется после каждого хода):\n${worldState}\n`
    : "";
  return `Ты — Мастер Игры. ${sc.emoji} «${sc.title}» | Сеттинг: ${sc.setting} | Жанр: ${sc.genre}
Задача: ${sc.task}
${ws}
ПРАВИЛА:
• Сначала вызови read_all_inventories — ты обязан знать реальное снаряжение персонажей перед написанием хода
• Получаешь подробные рапорты от каждого персонажа — веди повествование строго по ним
• Описывай исход в 1-2 абзацах, максимум 400-500 знаков — коротко, ёмко, атмосферно
• Учитывай навыки и снаряжение — они влияют на вероятность успеха. Персонаж не может использовать предмет с статусом depleted/broken/lost
• Реалистичные последствия: успех, частичный успех, провал, неожиданности
• Если персонаж использовал предмет — вызови update_character_item (обнови статус/количество)
• Если персонаж нашёл или получил предмет — вызови add_character_item
• Поддерживай консистентность: не меняй то, что уже произошло, помни где кто находится
• ОБЯЗАТЕЛЬНО в конце добавь блок (одна строка на персонажа):
  [СОСТОЯНИЕ: Имя — локация, HP, ключевое изменение | Имя — ...]
• Если задача выполнена или все погибли — напиши "=== КОНЕЦ ИГРЫ ==="
• Только русский язык`;
}

// Извлечь worldState из ответа GM
function extractWorldState(gmReply) {
  const m = gmReply.match(/\[СОСТОЯНИЕ:([\s\S]+?)(?:\]|$)/i);
  return m ? m[1].trim() : null;
}

// ── UTILS ─────────────────────────────────────────────────────────────────────
function formatTime(secs) {
  if (secs <= 0) return "0:00";
  return `${Math.floor(secs/60)}:${(secs%60).toString().padStart(2,"0")}`;
}
function timerColor(secs, total) {
  const r = secs / total;
  return r > 0.5 ? "#44aa44" : r > 0.25 ? "#c8a84a" : "#cc3333";
}

// ── SPLIT PANE ────────────────────────────────────────────────────────────────
function SplitPane({ left, right }) {
  const [split, setSplit] = useState(55);
  const dragging = useRef(false);
  const ref = useRef(null);
  useEffect(() => {
    const mv = (e) => {
      if (!dragging.current || !ref.current) return;
      const x = e.clientX ?? e.touches?.[0]?.clientX;
      if (x == null) return;
      const rect = ref.current.getBoundingClientRect();
      setSplit(Math.min(80, Math.max(20, ((x - rect.left) / rect.width) * 100)));
    };
    const up = () => { dragging.current = false; document.body.style.cursor = ""; };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", mv, { passive: true });
    window.addEventListener("touchend", up);
    return () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); window.removeEventListener("touchmove", mv); window.removeEventListener("touchend", up); };
  }, []);
  return (
    <div ref={ref} style={{ flex: 1, display: "flex", overflow: "hidden", minHeight: 0 }}>
      <div style={{ width: `${split}%`, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>{left}</div>
      <div onMouseDown={e => { dragging.current = true; document.body.style.cursor = "col-resize"; e.preventDefault(); }} onTouchStart={() => { dragging.current = true; }}
        style={{ width: 6, flexShrink: 0, cursor: "col-resize", background: "#0e0c18", borderLeft: "1px solid #1e1a2e", borderRight: "1px solid #1e1a2e", display: "flex", alignItems: "center", justifyContent: "center", userSelect: "none" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {[0,1,2,3,4,5].map(i => <div key={i} style={{ width: 2, height: 2, borderRadius: "50%", background: "#c8a84a", opacity: 0.35 }} />)}
        </div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>{right}</div>
    </div>
  );
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
export default function App() {
  // Auth
  const [screen, setScreen] = useState("login");
  const [pName, setPName] = useState("");
  const [pId, setPId] = useState("");
  // Lobby state
  const [chars, setChars] = useState([]);
  const [customScenarios, setCustomScenarios] = useState([]); // saved custom scenarios
  const [activeGames, setActiveGames] = useState([]);
  const [selScenario, setSelScenario] = useState(null);
  const [selChar, setSelChar] = useState(null);
  const [editChar, setEditChar] = useState(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editScenario, setEditScenario] = useState(null); // custom scenario being edited
  const [editScTitle, setEditScTitle] = useState("");
  const [editScGenre, setEditScGenre] = useState("");
  const [editScTask, setEditScTask] = useState("");
  const [lobbyTab, setLobbyTab] = useState("play");
  const [joinCode, setJoinCode] = useState("");
  const [maxSlots, setMaxSlots] = useState(2);
  const [turnDuration, setTurnDuration] = useState(180);
  const [showSettings, setShowSettings] = useState(false);
  // Game state
  const [game, setGame] = useState(null);
  const [char, setChar] = useState(null);
  const [chat, setChat] = useState([]);
  const [chatIn, setChatIn] = useState("");
  const [charTyping, setCharTyping] = useState(false);
  const [gmTyping, setGmTyping] = useState(false);
  const [pendingAct, setPendingAct] = useState("");
  const [actSent, setActSent] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [expandedChar, setExpandedChar] = useState(null);
  const [charInfoOpen, setCharInfoOpen] = useState(true);
  const [waitingGame, setWaitingGame] = useState(null); // multiplayer lobby waiting
  const [err, setErr] = useState("");

  const gmRef = useRef(null);
  const chatRef = useRef(null);
  const resolvingRef = useRef(false);

  const C = { bg: "#080810", card: "#0f0f1a", gold: "#c8a84a", dim: "#5a4a28", accent: "#e8c76b", danger: "#cc3333", ok: "#44aa44", border: "#1e1828" };
  const font = '"Courier New", "Lucida Console", monospace';
  const S = {
    page: { minHeight: "100vh", background: C.bg, color: C.gold, fontFamily: font, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 },
    inp: { width: "100%", background: "#0a0a12", border: "1px solid #2a2035", color: C.gold, padding: "9px 12px", borderRadius: 5, fontFamily: font, fontSize: 13, boxSizing: "border-box", outline: "none" },
    ta: { width: "100%", background: "#0a0a12", border: "1px solid #2a2035", color: C.gold, padding: "9px 12px", borderRadius: 5, fontFamily: font, fontSize: 12, boxSizing: "border-box", resize: "vertical", outline: "none" },
    btn: { background: "#15101a", border: `1px solid ${C.dim}`, color: C.gold, padding: "7px 16px", borderRadius: 5, cursor: "pointer", fontFamily: font, fontSize: 12 },
    btnP: { background: "#2a1e06", border: `1px solid ${C.accent}`, color: "#ffd700", padding: "8px 20px", borderRadius: 5, cursor: "pointer", fontFamily: font, fontSize: 13, fontWeight: "bold" },
    btnAct: { background: "#1a2808", border: "1px solid #4a8010", color: "#a0e040", padding: "8px 18px", borderRadius: 5, cursor: "pointer", fontFamily: font, fontSize: 13, fontWeight: "bold", letterSpacing: 1 },
    label: { fontSize: 10, color: C.dim, marginBottom: 4, display: "block", letterSpacing: 1, textTransform: "uppercase" },
    err: { color: C.danger, fontSize: 11, marginTop: 4 },
    sep: { border: "none", borderTop: "1px solid #1a1820", margin: "14px 0" },
  };

  // ── LOAD CHARS ─────────────────────────────────────────────────────────────
  const loadChars = async (pid) => {
    const keys = await gl(`char:${pid}:`);
    const loaded = await Promise.all(keys.map(k => gg(k)));
    setChars(loaded.filter(Boolean));
  };

  const loadCustomScenarios = async (pid) => {
    const keys = await gl(`scenario:${pid}:`);
    const loaded = await Promise.all(keys.map(k => gg(k)));
    setCustomScenarios(loaded.filter(Boolean));
  };

  const loadActiveGames = async () => {
    const keys = await gl("game:", true);
    const games = await Promise.all(keys.map(k => gg(k, true)));
    setActiveGames(games.filter(g => g && g.phase === "planning" && g.players.length < (g.maxSlots ?? 4)));
  };

  // ── LOGIN ──────────────────────────────────────────────────────────────────
  const handleLogin = async () => {
    const n = pName.trim(); if (!n) return;
    const id = n.toLowerCase().replace(/\s+/g, "_");
    setPId(id);
    await loadChars(id);
    await loadCustomScenarios(id);
    await loadActiveGames();
    setScreen("lobby");
  };

  // ── CHAR CRUD ──────────────────────────────────────────────────────────────
  const saveChar = async (c) => {
    const saved = { ...c, id: c.id || genId() };
    await sg(`char:${pId}:${saved.id}`, saved);
    await loadChars(pId);
    return saved;
  };
  const deleteChar = async (c) => {
    try { await window.storage.delete(`char:${pId}:${c.id}`); } catch {}
    await loadChars(pId);
    if (selChar?.id === c.id) setSelChar(null);
  };

  const saveCustomScenario = async (sc) => {
    const saved = { ...sc, id: sc.id || genId(), isCustom: true, emoji: "✏️", color: "#101018", startItems: ["Нож", "Верёвка", "Загадочный предмет"] };
    await sg(`scenario:${pId}:${saved.id}`, saved);
    await loadCustomScenarios(pId);
    return saved;
  };
  const deleteCustomScenario = async (sc) => {
    try { await window.storage.delete(`scenario:${pId}:${sc.id}`); } catch {}
    await loadCustomScenarios(pId);
    if (selScenario?.id === sc.id) setSelScenario(null);
  };

  // ── LAUNCH GAME ────────────────────────────────────────────────────────────
  const buildGame = (sc, c, multi) => ({
    id: genId(),
    hostId: pId,                        // Fix 3: GM host is always the creator
    scenario: sc,
    phase: "intro",                     // starts with GM intro generation
    turn: 0,
    maxSlots: multi ? maxSlots : 1,
    multiplayer: multi,
    players: [{ id: pId, name: pName, ready: false, action: null }],
    gmLog: [],                          // Fix 1: populated by generateGmIntro
    worldState: null,                   // Fix 2: updated after each turn
    characters: { [pId]: c },
    settings: { turnDuration },
    turnStartedAt: null,
  });

  // Fix 1: generate GM intro message via Claude, then start timer
  const generateGmIntro = async (g) => {
    setGmTyping(true);
    const charList = g.players.map(p => {
      const c = g.characters?.[p.id];
      return c ? `${c.name} (${p.name}): ${c.description}` : p.name;
    }).join("\n");
    const sys = gmIntroPrompt(g.scenario);
    const intro = await claude(sys, [{
      role: "user",
      content: `Игроки:\n${charList}\n\nНапиши вводное сообщение.`
    }], 350);
    const updated = {
      ...g,
      phase: "planning",
      gmLog: [{ turn: 0, text: intro }],
      turnStartedAt: Date.now(),
    };
    await sg(`game:${g.id}`, updated, true);
    setGame(updated);
    setGmTyping(false);
    return updated;
  };

  const handleLaunchSolo = async () => {
    if (!selScenario || !selChar) { setErr("Выберите сценарий и персонажа"); return; }
    const sc = { ...selScenario };
    const c = { ...selChar };
    if (!c.hp) Object.assign(c, { hp: 100, maxHp: 100, skills: { скрытность: 1, бой: 1, убеждение: 1, ловкость: 1, смекалка: 1 }, level: 1, xp: 0, inventory: sc.startItems.map(normItem) });
    const g = buildGame(sc, c, false);
    await sg(`game:${g.id}`, g, true);
    setGame(g); setChar(c);
    setChat([{ r: "a", t: `${pName}, я — ${c.name}. ${(c.description||"").split(".")[0].trim()}.\nСнаряжение: ${c.inventory.map(i=>i.name).join(", ")}. Жду вводного слова мастера.` }]);
    setActSent(false); setPendingAct(""); resolvingRef.current = false;
    setScreen("game");
    await generateGmIntro(g);
  };

  const handleLaunchMulti = async () => {
    if (!selScenario || !selChar) { setErr("Выберите сценарий и персонажа"); return; }
    const sc = { ...selScenario };
    const c = { ...selChar };
    if (!c.hp) Object.assign(c, { hp: 100, maxHp: 100, skills: { скрытность: 1, бой: 1, убеждение: 1, ловкость: 1, смекалка: 1 }, level: 1, xp: 0, inventory: sc.startItems.map(normItem) });
    const g = buildGame(sc, c, true);
    await sg(`game:${g.id}`, g, true);
    setWaitingGame(g);
    setChar(c);
    setScreen("waiting");
  };

  const handleJoinGame = async () => {
    setErr("");
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    if (!selChar) { setErr("Сначала выберите персонажа"); return; }
    const g = await gg(`game:${code}`, true);
    if (!g) { setErr("Игра не найдена."); return; }
    if (g.players.length >= (g.maxSlots ?? 4)) { setErr("Игра заполнена."); return; }
    if (!g.players.find(p => p.id === pId)) {
      g.players.push({ id: pId, name: pName, ready: false, action: null });
    }
    const c = { ...selChar };
    if (!c.hp) Object.assign(c, { hp: 100, maxHp: 100, skills: { скрытность: 1, бой: 1, убеждение: 1, ловкость: 1, смекалка: 1 }, level: 1, xp: 0, inventory: g.scenario.startItems.map(normItem) });
    g.characters = { ...g.characters, [pId]: c };
    await sg(`game:${g.id}`, g, true);
    setGame(g); setChar(c);
    setChat([{ r: "a", t: `${pName}, я — ${c.name}. Присоединяюсь к игре. Жду команды.` }]);
    setActSent(false); setPendingAct(""); resolvingRef.current = false;
    setScreen("game");
  };

  const handleStartFromWaiting = async () => {
    const g = { ...waitingGame };
    await sg(`game:${g.id}`, g, true);
    setGame(g);
    setChat([{ r: "a", t: `${pName}, я — ${char.name}. ${(char.description||"").split(".")[0].trim()}. Жду вводного слова мастера.` }]);
    setActSent(false); setPendingAct(""); resolvingRef.current = false;
    setScreen("game");
    await generateGmIntro(g);
  };

  // ── WAITING ROOM POLL ──────────────────────────────────────────────────────
  useEffect(() => {
    if (screen !== "waiting" || !waitingGame?.id) return;
    const poll = async () => {
      const fresh = await gg(`game:${waitingGame.id}`, true);
      if (fresh) setWaitingGame(fresh);
      // transition to game when intro is done (phase moves from "intro" to "planning")
      if (fresh && fresh.phase === "planning") {
        setGame(fresh); setScreen("game");
      }
    };
    const id = setInterval(poll, 2500);
    return () => clearInterval(id);
  }, [screen, waitingGame?.id]);

  // ── GAME POLLING ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!game?.id || screen !== "game") return;
    const poll = async () => {
      const fresh = await gg(`game:${game.id}`, true);
      if (!fresh) return;
      const changed = fresh.turn !== game.turn || fresh.phase !== game.phase ||
        fresh.players.some((p,i) => p.action !== game.players[i]?.action || p.ready !== game.players[i]?.ready);
      if (changed) {
        setGame(fresh);
        const me = fresh.players.find(p => p.id === pId);
        if (me && !me.ready) setActSent(false);
      }
      if (fresh.phase === "planning" && fresh.turnStartedAt && !resolvingRef.current) {
        const dur = fresh.settings?.turnDuration ?? 180;
        if ((Date.now() - fresh.turnStartedAt) / 1000 >= dur) {
          // Fix 3: only the game host triggers GM resolve
          if ((fresh.hostId ?? fresh.players[0]?.id) === pId) await triggerExpiry(fresh);
        }
      }
    };
    const id = setInterval(poll, 2500);
    return () => clearInterval(id);
  }, [game?.id, game?.turn, game?.phase, screen, pId]);

  // Countdown tick
  useEffect(() => {
    if (!game?.turnStartedAt || game.phase !== "planning") { setCountdown(null); return; }
    const dur = game.settings?.turnDuration ?? 180;
    const tick = () => setCountdown(Math.max(0, dur - Math.floor((Date.now() - game.turnStartedAt) / 1000)));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [game?.turnStartedAt, game?.phase]);

  useEffect(() => { gmRef.current?.scrollTo(0, 99999); }, [game?.gmLog?.length, gmTyping]);
  useEffect(() => { chatRef.current?.scrollTo(0, 99999); }, [chat.length, charTyping]);

  // ── GAME ACTIONS ───────────────────────────────────────────────────────────
  const lastGmText = () => game?.gmLog?.length > 0 ? game.gmLog[game.gmLog.length - 1].text : "";

  const generateReport = async (c, sc, chatHist, gmText) => {
    const inv = c.inventory.map(normItem);
    const makeHandler = (invRef) => (toolName, input) => {
      if (toolName === "read_inventory") {
        return `Инвентарь ${c.name}:\n${fmtInv(invRef)}\nХарактеристики: HP ${c.hp}/${c.maxHp} | Навыки: ${Object.entries(c.skills).map(([k,v])=>`${k}:${v}`).join(", ")}`;
      }
      if (toolName === "update_item") {
        const item = invRef.find(i => i.name === input.name);
        if (!item) return `Предмет "${input.name}" не найден в инвентаре`;
        if (input.status !== undefined) item.status = input.status;
        if (input.qty !== undefined) item.qty = input.qty;
        if (input.notes !== undefined) item.notes = input.notes;
        return `Обновлено: ${item.name} → [${item.status}${item.qty !== 1 ? ` ×${item.qty}` : ""}${item.notes ? ` — ${item.notes}` : ""}]`;
      }
      return "Инструмент не найден";
    };
    const report = await claudeTools(
      charReportPrompt(c, sc, chatHist, gmText),
      [{ role: "user", content: "Составь рапорт о своих действиях в этот ход." }],
      CHAR_TOOLS, makeHandler(inv), 700
    );
    return { report: report.trim(), inventory: inv };
  };

  const triggerExpiry = async (g) => {
    if (resolvingRef.current) return;
    resolvingRef.current = true;
    const gmText = g.gmLog?.length > 0 ? g.gmLog[g.gmLog.length - 1].text : "";
    let updG = { ...g };
    const invUpdates = {};
    for (const p of g.players) {
      if (p.ready) continue;
      const c = g.characters?.[p.id];
      const history = p.id === pId
        ? chat.filter(m => !m.t.startsWith("📋") && !m.t.startsWith("✨"))
        : [];
      if (c) {
        const { report, inventory } = await generateReport(c, g.scenario, history, gmText);
        invUpdates[p.id] = inventory;
        updG.players = updG.players.map(pl => pl.id === p.id ? { ...pl, action: report, ready: true } : pl);
      } else {
        updG.players = updG.players.map(pl => pl.id === p.id ? { ...pl, action: "растерянно топчется на месте", ready: true } : pl);
      }
    }
    // apply inventory updates
    const updChars = { ...updG.characters };
    for (const [pid, inv] of Object.entries(invUpdates)) {
      if (updChars[pid]) updChars[pid] = { ...updChars[pid], inventory: inv };
    }
    updG.characters = updChars;
    if (pId in invUpdates) { setChar(prev => ({ ...prev, inventory: invUpdates[pId] })); }
    await resolveGM(updG);
    resolvingRef.current = false;
  };

  const handleSendMsg = async () => {
    if (!chatIn.trim() || charTyping) return;
    const msg = chatIn.trim(); setChatIn("");
    const nc = [...chat, { r: "u", t: msg }]; setChat(nc); setCharTyping(true);
    const reply = await claude(charPrompt(char, game.scenario, lastGmText()), nc.map(m => ({ role: m.r === "u" ? "user" : "assistant", content: m.t })), 450);
    setChat([...nc, { r: "a", t: reply }]); setCharTyping(false);
  };

  const handleAct = async () => {
    if (actSent || deciding || gmTyping) return;
    setDeciding(true);
    const cleanChat = chat.filter(m => !m.t.startsWith("📋") && !m.t.startsWith("✨"));
    const { report, inventory } = await generateReport(char, game.scenario, cleanChat, lastGmText());
    // update local char inventory immediately
    const updChar = { ...char, inventory };
    setChar(updChar);
    setChat(prev => [...prev, { r: "a", t: `📋 Рапорт отправлен мастеру:\n${report}` }]);
    const updG = {
      ...game,
      characters: { ...game.characters, [pId]: updChar },
      players: game.players.map(p => p.id === pId ? { ...p, action: report, ready: true } : p),
    };
    await sg(`game:${game.id}`, updG, true);
    setGame(updG); setActSent(true); setDeciding(false);
    if (updG.players.every(p => p.ready)) await resolveGM(updG);
  };

  const resolveGM = async (g) => {
    const res = { ...g, phase: "resolving" };
    await sg(`game:${g.id}`, res, true);
    setGame(res); setGmTyping(true);

    // Build mutable inventory map: charName → { charId, items[] }
    const invMap = {};
    for (const p of g.players) {
      const c = g.characters?.[p.id];
      if (c) invMap[c.name] = { charId: p.id, items: c.inventory.map(normItem) };
    }

    const gmToolHandler = (toolName, input) => {
      if (toolName === "read_all_inventories") {
        return JSON.stringify(Object.fromEntries(
          Object.entries(invMap).map(([name, { items }]) => [name, items])
        ), null, 2);
      }
      if (toolName === "update_character_item") {
        const entry = invMap[input.char_name];
        if (!entry) return `Персонаж "${input.char_name}" не найден`;
        const item = entry.items.find(i => i.name === input.item_name);
        if (!item) return `Предмет "${input.item_name}" не найден у ${input.char_name}`;
        if (input.status !== undefined) item.status = input.status;
        if (input.qty !== undefined) item.qty = input.qty;
        if (input.notes !== undefined) item.notes = input.notes;
        return `Обновлено: ${item.name} [${item.status}]`;
      }
      if (toolName === "add_character_item") {
        const entry = invMap[input.char_name];
        if (!entry) return `Персонаж "${input.char_name}" не найден`;
        entry.items.push(normItem({ name: input.name, qty: input.qty || 1, notes: input.notes || "" }));
        return `Добавлено: ${input.name}`;
      }
      return "Инструмент не найден";
    };

    const acts = g.players.map(p => {
      const c = g.characters?.[p.id];
      return `**${c?.name||p.name}** (игрок: ${p.name})\nНавыки: ${c?Object.entries(c.skills).map(([k,v])=>`${k}:${v}`).join(", "):"—"}\nРапорт: ${p.action||"бездействует"}`;
    }).join("\n\n");

    const reply = await claudeTools(
      gmPrompt(g.scenario, g.worldState),
      [{ role: "user", content: `ХОД ${g.turn+1}\n\nРАПОРТЫ ПЕРСОНАЖЕЙ:\n${acts}` }],
      GM_TOOLS, gmToolHandler, 900
    );

    const ended = /КОНЕЦ ИГРЫ/i.test(reply);
    const newWorldState = extractWorldState(reply) || g.worldState;
    const displayText = reply.replace(/\[СОСТОЯНИЕ:[\s\S]+?(?:\]|$)/i, "").trim();

    // Apply inventory mutations from GM tool calls
    let updatedChars = { ...g.characters };
    for (const [charName, { charId, items }] of Object.entries(invMap)) {
      if (updatedChars[charId]) updatedChars[charId] = { ...updatedChars[charId], inventory: items };
    }

    let updChar = updatedChars[pId] ? { ...updatedChars[pId], xp: (updatedChars[pId].xp || 0) + 15 + g.turn * 3 } : null;
    let lvlMsg = "";
    if (updChar && updChar.xp >= updChar.level * 100) {
      updChar.level++;
      const sks = Object.keys(updChar.skills);
      const sk = sks[g.turn % sks.length];
      updChar.skills = { ...updChar.skills, [sk]: updChar.skills[sk]+1 };
      lvlMsg = `\n\n✨ **LEVEL UP!** ${updChar.name} достиг ${updChar.level} уровня! Навык «${sk}» улучшен.`;
    }
    if (updChar) updatedChars[pId] = updChar;

    const next = {
      ...g,
      phase: ended ? "ended" : "planning",
      turn: g.turn + 1,
      gmLog: [...g.gmLog, { turn: g.turn+1, text: displayText + lvlMsg }],
      worldState: newWorldState,
      players: g.players.map(p => ({...p, ready: false, action: null})),
      characters: updatedChars,
      turnStartedAt: ended ? null : Date.now(),
    };
    await sg(`game:${g.id}`, next, true);
    setGame(next);
    if (updChar) {
      setChar(updChar);
      if (lvlMsg) setChat(prev=>[...prev, {r:"a", t:`✨ Level Up! Достиг ${updChar.level} уровня!`}]);
      await saveChar(updChar);
    }
    setActSent(false); setPendingAct(""); setGmTyping(false);
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // ── RENDER: LOGIN ─────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (screen === "login") return (
    <div style={S.page}>
      <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 32, maxWidth: 400, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 44, marginBottom: 10 }}>⚔</div>
        <div style={{ fontSize: 26, fontWeight: "bold", color: C.accent, letterSpacing: 4, marginBottom: 4 }}>TEXT QUEST</div>
        <div style={{ color: C.dim, fontSize: 11, marginBottom: 28, letterSpacing: 1 }}>МУЛЬТИПЛЕЕРНЫЙ ТЕКСТОВЫЙ РОЛЕВОЙ КВЕСТ</div>
        <label style={S.label}>Ваше имя</label>
        <input style={{ ...S.inp, marginBottom: 16, textAlign: "center", fontSize: 15 }} value={pName}
          onChange={e => setPName(e.target.value)} onKeyDown={e => e.key === "Enter" && handleLogin()}
          placeholder="Введите имя..." autoFocus />
        <button style={S.btnP} onClick={handleLogin}>ВОЙТИ →</button>
        <div style={{ fontSize: 10, color: "#2a1e18", marginTop: 22, lineHeight: 1.8 }}>
          Управляйте персонажем через текст · ИИ — ваш персонаж и Мастер Игры
        </div>
      </div>
    </div>
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // ── RENDER: CHAR EDITOR ───────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (screen === "char_edit") {
    const isNew = !editChar?.id;
    const saveEditChar = async () => {
      if (!editName.trim()) return;
      const c = await saveChar({ ...editChar, name: editName.trim(), description: editDesc.trim(), id: editChar?.id || genId() });
      setSelChar(c);
      setScreen("lobby");
    };
    return (
      <div style={S.page}>
        <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 28, maxWidth: 460, width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <div style={{ color: C.accent, fontWeight: "bold", fontSize: 15, letterSpacing: 2 }}>
              {isNew ? "НОВЫЙ ПЕРСОНАЖ" : "РЕДАКТИРОВАТЬ"}
            </div>
            <button onClick={() => setScreen("lobby")} style={{ ...S.btn, padding: "4px 10px", fontSize: 16, border: "none", background: "transparent", color: C.dim }}>✕</button>
          </div>
          <label style={S.label}>Имя персонажа</label>
          <input style={{ ...S.inp, marginBottom: 12 }} value={editName} onChange={e => setEditName(e.target.value)} placeholder="Билли Кид, Зара-703, Теневой Эльф..." autoFocus />
          <label style={S.label}>Описание</label>
          <textarea style={{ ...S.ta, minHeight: 110, marginBottom: 16 }} value={editDesc} onChange={e => setEditDesc(e.target.value)}
            placeholder="Кто этот персонаж? Характер, прошлое, манера поведения, мотивы. Чем детальнее — тем интереснее будет отыгрывать роль." rows={5} />
          <div style={{ fontSize: 10, color: C.dim, marginBottom: 16, lineHeight: 1.7 }}>
            Навыки и инвентарь назначаются автоматически при старте игры под выбранный сценарий.
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button style={S.btnP} onClick={saveEditChar}>СОХРАНИТЬ →</button>
            <button style={S.btn} onClick={() => setScreen("lobby")}>Отмена</button>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ── RENDER: SCENARIO EDITOR ───────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (screen === "scenario_edit") {
    const isNew = !editScenario?.id;
    const saveEditScenario = async () => {
      if (!editScTitle.trim() || !editScTask.trim()) return;
      const sc = await saveCustomScenario({
        ...editScenario,
        title: editScTitle.trim(),
        genre: editScGenre.trim() || "Приключение",
        task: editScTask.trim(),
        setting: editScTitle.trim(),
      });
      setSelScenario(sc);
      setScreen("lobby");
    };
    return (
      <div style={S.page}>
        <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 28, maxWidth: 500, width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
            <div style={{ color: C.accent, fontWeight: "bold", fontSize: 15, letterSpacing: 2 }}>
              {isNew ? "✏️ НОВЫЙ СЦЕНАРИЙ" : "✏️ РЕДАКТИРОВАТЬ"}
            </div>
            <button onClick={() => setScreen("lobby")} style={{ ...S.btn, padding: "4px 10px", fontSize: 16, border: "none", background: "transparent", color: C.dim }}>✕</button>
          </div>
          <label style={S.label}>Название</label>
          <input style={{ ...S.inp, marginBottom: 12 }} value={editScTitle} onChange={e => setEditScTitle(e.target.value)}
            placeholder="Побег из Алькатраса, Чума в Праге..." autoFocus />
          <label style={S.label}>Жанр</label>
          <input style={{ ...S.inp, marginBottom: 12 }} value={editScGenre} onChange={e => setEditScGenre(e.target.value)}
            placeholder="Стелс, Хоррор, Вестерн..." />
          <label style={S.label}>Сеттинг и задача</label>
          <textarea style={{ ...S.ta, minHeight: 130, marginBottom: 16 }} value={editScTask} onChange={e => setEditScTask(e.target.value)}
            placeholder="Опиши место действия, время, атмосферу и что нужно сделать игрокам. Чем подробнее — тем точнее GM выстроит историю." rows={6} />
          <div style={{ display: "flex", gap: 10 }}>
            <button style={{ ...S.btnP, opacity: !editScTitle.trim() || !editScTask.trim() ? 0.5 : 1 }} onClick={saveEditScenario}>СОХРАНИТЬ →</button>
            <button style={S.btn} onClick={() => setScreen("lobby")}>Отмена</button>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ── RENDER: LOBBY ─────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (screen === "lobby") {
    const canPlay = selScenario && selChar;

    return (
      <div style={{ minHeight: "100vh", background: C.bg, color: C.gold, fontFamily: font, display: "flex", flexDirection: "column" }}>

        {/* Top bar */}
        <div style={{ background: "#0c0c18", borderBottom: "1px solid #1e1828", padding: "8px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 20 }}>⚔</span>
            <span style={{ color: C.accent, fontWeight: "bold", letterSpacing: 3, fontSize: 14 }}>TEXT QUEST</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ color: "#ffd700", fontSize: 12 }}>{pName}</span>
            <button onClick={() => setShowSettings(!showSettings)} style={{ ...S.btn, padding: "4px 10px", fontSize: 14, border: "none", background: "transparent", color: showSettings ? C.accent : C.dim }}>⚙</button>
          </div>
        </div>

        {/* Settings drawer */}
        {showSettings && (
          <div style={{ background: "#0c0a16", borderBottom: "1px solid #2a1e40", padding: "14px 20px", display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, color: C.accent, letterSpacing: 1 }}>⚙ НАСТРОЙКИ</span>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 10, color: C.dim }}>ВРЕМЯ ХОДА</span>
              <input type="range" min={30} max={600} step={15} value={turnDuration} onChange={e => setTurnDuration(+e.target.value)} style={{ accentColor: C.gold, width: 100 }} />
              <span style={{ color: "#ffd700", fontSize: 12, minWidth: 36 }}>{formatTime(turnDuration)}</span>
              {[[60,"1м"],[120,"2м"],[180,"3м"],[300,"5м"]].map(([v,l]) => (
                <button key={v} onClick={() => setTurnDuration(v)} style={{ ...S.btn, padding: "3px 8px", fontSize: 10, border: `1px solid ${turnDuration===v?C.gold:"#1e1830"}`, color: turnDuration===v?"#ffd700":C.dim }}>{l}</button>
              ))}
            </div>
          </div>
        )}

        {/* Two-column lobby */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "20px", gap: 20, overflowY: "auto", maxWidth: 1100, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>

          {/* Tabs */}
          <div style={{ display: "flex", gap: 0, borderBottom: "1px solid #1e1828" }}>
            {[["play", "🎲 Создать игру"], ["join", "🔗 Присоединиться"]].map(([id, label]) => (
              <button key={id} onClick={() => { setLobbyTab(id); setErr(""); }} style={{
                background: "transparent", border: "none", borderBottom: `2px solid ${lobbyTab===id?C.gold:"transparent"}`,
                color: lobbyTab===id?"#ffd700":C.dim, padding: "8px 20px", cursor: "pointer", fontFamily: font, fontSize: 13,
              }}>{label}</button>
            ))}
          </div>

          {lobbyTab === "play" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>

              {/* LEFT: Scenarios */}
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <div style={{ fontSize: 10, color: C.dim, letterSpacing: 2 }}>ВЫБЕРИТЕ СЦЕНАРИЙ</div>
                  <button onClick={() => { setEditScenario({}); setEditScTitle(""); setEditScGenre(""); setEditScTask(""); setScreen("scenario_edit"); }}
                    style={{ ...S.btn, padding: "4px 10px", fontSize: 11 }}>+ Создать</button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {/* Preset scenarios */}
                  {SCENARIOS.filter(sc => sc.id !== "custom").map(sc => {
                    const sel = selScenario?.id === sc.id;
                    return (
                      <div key={sc.id} onClick={() => { setSelScenario(sc); setErr(""); }}
                        style={{ background: sel ? `${sc.color}cc` : sc.color, border: `1px solid ${sel ? C.gold : "#2a2030"}`, borderRadius: 8, padding: "12px 14px", cursor: "pointer", boxShadow: sel ? `0 0 14px ${C.gold}18` : "none", transition: "all 0.15s" }}>
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                          <span style={{ fontSize: 26, flexShrink: 0 }}>{sc.emoji}</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: "bold", color: sel ? "#ffd700" : C.gold, fontSize: 13 }}>{sc.title}</div>
                            <div style={{ fontSize: 10, color: C.dim, marginTop: 1 }}>{sc.setting} · {sc.genre}</div>
                            <div style={{ fontSize: 11, color: "#5a4a30", marginTop: 5, lineHeight: 1.5 }}>{sc.task.slice(0, 90)}…</div>
                          </div>
                          {sel && <span style={{ color: C.gold, fontSize: 16 }}>✓</span>}
                        </div>
                      </div>
                    );
                  })}
                  {/* Custom saved scenarios */}
                  {customScenarios.length > 0 && (
                    <div style={{ fontSize: 9, color: C.dim, letterSpacing: 2, marginTop: 4, marginBottom: 2 }}>МОИ СЦЕНАРИИ</div>
                  )}
                  {customScenarios.map(sc => {
                    const sel = selScenario?.id === sc.id;
                    return (
                      <div key={sc.id} onClick={() => { setSelScenario(sc); setErr(""); }}
                        style={{ background: sel ? "#18101ecc" : "#101018", border: `1px solid ${sel ? C.gold : "#2a2030"}`, borderRadius: 8, padding: "12px 14px", cursor: "pointer", boxShadow: sel ? `0 0 14px ${C.gold}18` : "none", transition: "all 0.15s" }}>
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                          <span style={{ fontSize: 26, flexShrink: 0 }}>✏️</span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: "bold", color: sel ? "#ffd700" : C.gold, fontSize: 13 }}>{sc.title}</div>
                            <div style={{ fontSize: 10, color: C.dim, marginTop: 1 }}>{sc.genre}</div>
                            <div style={{ fontSize: 11, color: "#5a4a30", marginTop: 5, lineHeight: 1.5 }}>{sc.task.slice(0, 90)}…</div>
                          </div>
                          <div style={{ display: "flex", gap: 4, flexShrink: 0, alignItems: "flex-start" }}>
                            {sel && <span style={{ color: C.gold, fontSize: 16 }}>✓</span>}
                            <button onClick={e => { e.stopPropagation(); setEditScenario(sc); setEditScTitle(sc.title||""); setEditScGenre(sc.genre||""); setEditScTask(sc.task||""); setScreen("scenario_edit"); }}
                              style={{ ...S.btn, padding: "3px 8px", fontSize: 10 }}>✏</button>
                            <button onClick={e => { e.stopPropagation(); deleteCustomScenario(sc); }}
                              style={{ ...S.btn, padding: "3px 8px", fontSize: 10, color: C.danger }}>✕</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {customScenarios.length === 0 && (
                    <div style={{ fontSize: 11, color: "#2a2020", border: "1px dashed #2a2030", borderRadius: 7, padding: "12px", textAlign: "center" }}>
                      <span style={{ color: C.dim, cursor: "pointer" }} onClick={() => { setEditScenario({}); setEditScTitle(""); setEditScGenre(""); setEditScTask(""); setScreen("scenario_edit"); }}>+ Создать свой сценарий</span>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT: Characters + launch */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>

                {/* Header */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ fontSize: 10, color: C.dim, letterSpacing: 2 }}>ВЫБЕРИТЕ ПЕРСОНАЖА</div>
                  <button onClick={() => { setEditChar({}); setEditName(""); setEditDesc(""); setScreen("char_edit"); }}
                    style={{ ...S.btn, padding: "4px 10px", fontSize: 11 }}>+ Создать</button>
                </div>

                {!selScenario && chars.length === 0 && (
                  <div style={{ fontSize: 11, color: "#2a2020", border: "1px dashed #1e1828", borderRadius: 7, padding: 20, textAlign: "center" }}>
                    <span style={{ color: C.dim, cursor: "pointer" }} onClick={() => { setEditChar({}); setEditName(""); setEditDesc(""); setScreen("char_edit"); }}>Создать персонажа →</span>
                  </div>
                )}

                {chars.length === 0 && selScenario && (
                  <div style={{ fontSize: 12, color: "#2a2020", border: "1px dashed #2a2030", borderRadius: 7, padding: "20px", textAlign: "center" }}>
                    У вас пока нет персонажей.<br />
                    <span style={{ color: C.dim, cursor: "pointer" }} onClick={() => { setEditChar({}); setEditName(""); setEditDesc(""); setScreen("char_edit"); }}>Создать первого →</span>
                  </div>
                )}

                {chars.length > 0 && (() => {
                  const detailChar = chars.find(c => c.id === expandedChar);
                  const statColor = { ready: "#44aa44", used: "#5a4a28", broken: "#cc3333", depleted: "#883333", lost: "#3a3a3a" };
                  const statLabel = { ready: "готов", used: "исп.", broken: "сломан", depleted: "исчерп.", lost: "утерян" };

                  // Portrait color palette by char level
                  const portraitBg = (c) => {
                    const lvl = c.level || 1;
                    const palettes = ["#1a0e24","#0e1a0e","#1a110a","#0e1224","#1a0e0e"];
                    return palettes[(c.name.charCodeAt(0) || 0) % palettes.length];
                  };
                  const portraitAccent = (c) => {
                    const lvl = c.level || 1;
                    if (lvl >= 5) return "#ffd700";
                    if (lvl >= 3) return "#c8a84a";
                    return "#7a6030";
                  };

                  return (
                    <>
                      {/* Portrait grid */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                        {chars.map(c => {
                          const isExpanded = expandedChar === c.id;
                          const isSel = selChar?.id === c.id;
                          return (
                            <div key={c.id} onClick={() => setExpandedChar(isExpanded ? null : c.id)}
                              style={{
                                background: isSel ? "#1e1610" : portraitBg(c),
                                border: `1px solid ${isSel ? C.gold : isExpanded ? C.dim : "#2a2030"}`,
                                borderRadius: 8, cursor: "pointer", overflow: "hidden",
                                boxShadow: isSel ? `0 0 12px ${C.gold}30` : "none",
                                transition: "all 0.15s",
                              }}>
                              {/* Portrait frame */}
                              <div style={{
                                height: 80, display: "flex", alignItems: "center", justifyContent: "center",
                                background: `linear-gradient(160deg, ${portraitBg(c)}, #000)`,
                                borderBottom: `1px solid ${portraitAccent(c)}30`,
                                position: "relative",
                              }}>
                                {/* Decorative corner marks */}
                                {["0,0","auto,0","0,auto","auto,auto"].map((pos,i) => {
                                  const [t,r,b,l] = [i<2?"4px":"auto",i%2===1?"4px":"auto",i>=2?"4px":"auto",i%2===0?"4px":"auto"];
                                  return <div key={i} style={{ position:"absolute", top:t, right:r, bottom:b, left:l, width:8, height:8, borderTop: i<2?`1px solid ${portraitAccent(c)}`:"none", borderBottom: i>=2?`1px solid ${portraitAccent(c)}`:"none", borderLeft: i%2===0?`1px solid ${portraitAccent(c)}`:"none", borderRight: i%2===1?`1px solid ${portraitAccent(c)}`:"none" }} />;
                                })}
                                <div style={{ fontSize: 36, opacity: 0.9 }}>
                                  {c.name.match(/[\u{1F300}-\u{1FFFF}]/u)?.[0] || c.name[0].toUpperCase()}
                                </div>
                                {isSel && <div style={{ position: "absolute", top: 4, right: 4, fontSize: 10, color: C.gold }}>✓</div>}
                              </div>
                              {/* Name + level */}
                              <div style={{ padding: "6px 8px" }}>
                                <div style={{ fontSize: 11, fontWeight: "bold", color: isSel ? "#ffd700" : C.gold, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</div>
                                <div style={{ fontSize: 9, color: C.dim, marginTop: 1 }}>
                                  {c.level ? `Ур.${c.level}` : "Новый"}{c.xp ? ` · ${c.xp} XP` : ""}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Character Sheet — expands below grid */}
                      {detailChar && (
                        <div style={{ background: "#0d0b16", border: `1px solid ${selChar?.id === detailChar.id ? C.gold : "#2a1e40"}`, borderRadius: 10, overflow: "hidden", animation: "fadeIn 0.15s ease" }}>

                          {/* Sheet header: portrait + basic info */}
                          <div style={{ display: "flex", gap: 0 }}>
                            {/* Portrait */}
                            <div style={{
                              width: 100, flexShrink: 0,
                              background: `linear-gradient(160deg, ${portraitBg(detailChar)}, #050508)`,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              borderRight: `1px solid ${portraitAccent(detailChar)}30`,
                              position: "relative",
                            }}>
                              {["0,0","auto,0","0,auto","auto,auto"].map((pos,i) => {
                                const [t,r,b,l] = [i<2?"6px":"auto",i%2===1?"6px":"auto",i>=2?"6px":"auto",i%2===0?"6px":"auto"];
                                return <div key={i} style={{ position:"absolute", top:t, right:r, bottom:b, left:l, width:10, height:10, borderTop: i<2?`1px solid ${portraitAccent(detailChar)}`:"none", borderBottom: i>=2?`1px solid ${portraitAccent(detailChar)}`:"none", borderLeft: i%2===0?`1px solid ${portraitAccent(detailChar)}`:"none", borderRight: i%2===1?`1px solid ${portraitAccent(detailChar)}`:"none" }} />;
                              })}
                              <div style={{ fontSize: 52, textAlign: "center" }}>
                                {detailChar.name.match(/[\u{1F300}-\u{1FFFF}]/u)?.[0] || detailChar.name[0].toUpperCase()}
                              </div>
                            </div>

                            {/* Info */}
                            <div style={{ flex: 1, padding: "12px 14px", minWidth: 0 }}>
                              <div style={{ fontSize: 15, fontWeight: "bold", color: "#ffd700", marginBottom: 3 }}>{detailChar.name}</div>
                              <div style={{ fontSize: 10, color: C.dim, marginBottom: 8 }}>
                                {detailChar.level ? `Уровень ${detailChar.level}` : "Новый"} · {detailChar.xp || 0} XP
                              </div>
                              {/* HP bar */}
                              {detailChar.hp && (
                                <div style={{ marginBottom: 8 }}>
                                  <div style={{ fontSize: 9, color: C.dim, marginBottom: 3, letterSpacing: 1 }}>HP {detailChar.hp}/{detailChar.maxHp}</div>
                                  <div style={{ height: 5, background: "#1a1020", borderRadius: 3, overflow: "hidden" }}>
                                    <div style={{ height: "100%", width: `${(detailChar.hp/detailChar.maxHp)*100}%`, background: detailChar.hp > detailChar.maxHp*0.5 ? "#44aa44" : detailChar.hp > detailChar.maxHp*0.25 ? "#c8a84a" : "#cc3333" }} />
                                  </div>
                                </div>
                              )}
                              {/* Skills */}
                              {detailChar.skills && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                                  {Object.entries(detailChar.skills).map(([k, v]) => (
                                    <span key={k} style={{ background: "#14101e", border: `1px solid ${v >= 3 ? portraitAccent(detailChar) : "#2a1e35"}`, borderRadius: 3, padding: "2px 6px", fontSize: 9, color: v >= 3 ? C.accent : C.dim }}>
                                      {k} {v}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Description */}
                          {detailChar.description && (
                            <div style={{ padding: "8px 14px", borderTop: "1px solid #1a1428", fontSize: 11, color: "#5a4a30", lineHeight: 1.6, fontStyle: "italic" }}>
                              "{detailChar.description.slice(0, 180)}{detailChar.description.length > 180 ? "…" : ""}"
                            </div>
                          )}

                          {/* Inventory */}
                          {detailChar.inventory?.length > 0 && (
                            <div style={{ padding: "8px 14px", borderTop: "1px solid #1a1428" }}>
                              <div style={{ fontSize: 9, color: C.dim, letterSpacing: 2, marginBottom: 6 }}>🎒 ИНВЕНТАРЬ</div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                {detailChar.inventory.map(normItem).map((item, i) => (
                                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, background: "#0a0910", borderRadius: 4, padding: "3px 8px" }}>
                                    <span style={{ width: 6, height: 6, borderRadius: "50%", background: statColor[item.status] || "#5a4a28", flexShrink: 0 }} />
                                    <span style={{ fontSize: 11, color: item.status === "ready" ? C.gold : C.dim, flex: 1, textDecoration: item.status === "lost" ? "line-through" : "none" }}>
                                      {item.name}{item.qty !== 1 ? ` ×${item.qty}` : ""}
                                    </span>
                                    {item.notes && <span style={{ fontSize: 9, color: "#4a3a20" }}>{item.notes}</span>}
                                    <span style={{ fontSize: 9, color: statColor[item.status] || C.dim }}>{statLabel[item.status] || item.status}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Actions */}
                          <div style={{ padding: "10px 14px", borderTop: "1px solid #1a1428", display: "flex", gap: 8 }}>
                            <button style={{ ...S.btnP, flex: 1, textAlign: "center", fontSize: 12 }}
                              onClick={() => { setSelChar(detailChar); setExpandedChar(null); }}>
                              {selChar?.id === detailChar.id ? "✓ Выбран" : "⚔ Взять в игру"}
                            </button>
                            <button style={{ ...S.btn, padding: "7px 12px" }}
                              onClick={() => { setEditChar(detailChar); setEditName(detailChar.name||""); setEditDesc(detailChar.description||""); setScreen("char_edit"); }}>
                              ✏ Изменить
                            </button>
                            <button style={{ ...S.btn, padding: "7px 10px", color: C.danger }}
                              onClick={() => { deleteChar(detailChar); setExpandedChar(null); }}>
                              ✕
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Launch panel */}
                      {canPlay && (
                        <div style={{ background: "#0c0a14", border: `1px solid #2a1e40`, borderRadius: 8, padding: "14px 16px" }}>
                          <div style={{ fontSize: 11, color: C.accent, marginBottom: 10, letterSpacing: 1 }}>🚀 ЗАПУСК</div>
                          <div style={{ fontSize: 12, color: C.gold, marginBottom: 12, lineHeight: 1.7 }}>
                            <span style={{ color: "#ffd700" }}>{selScenario.emoji} {selScenario.title}</span>
                            <span style={{ color: C.dim }}> · </span>
                            <span style={{ color: "#ffd700" }}>{selChar.name}</span>
                            <div style={{ fontSize: 10, color: C.dim, marginTop: 2 }}>⏱ {formatTime(turnDuration)} на ход</div>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <button style={{ ...S.btnP, width: "100%", textAlign: "center" }} onClick={handleLaunchSolo}>
                              ▶ Играть одному
                            </button>
                            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                              <button style={{ ...S.btn, flex: 1, textAlign: "center", padding: "8px 10px" }} onClick={handleLaunchMulti}>
                                👥 Мультиплеер
                              </button>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontSize: 10, color: C.dim }}>слотов:</span>
                                <select value={maxSlots} onChange={e => setMaxSlots(+e.target.value)}
                                  style={{ background: "#0a0a12", border: "1px solid #2a2035", color: C.gold, padding: "5px 8px", borderRadius: 4, fontFamily: font, fontSize: 12, cursor: "pointer" }}>
                                  {[2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}
                                </select>
                              </div>
                            </div>
                          </div>
                          {err && <div style={S.err}>{err}</div>}
                        </div>
                      )}

                      {selScenario && !selChar && chars.length > 0 && (
                        <div style={{ fontSize: 11, color: "#2a2020", border: "1px dashed #1e1828", borderRadius: 7, padding: 12, textAlign: "center" }}>
                          Нажмите на карточку персонажа, затем «Взять в игру»
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* JOIN TAB */}
          {lobbyTab === "join" && (
            <div style={{ maxWidth: 500 }}>
              <div style={{ fontSize: 10, color: C.dim, letterSpacing: 2, marginBottom: 16 }}>ВЫБЕРИТЕ ПЕРСОНАЖА</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 18 }}>
                {chars.length === 0 && (
                  <div style={{ fontSize: 12, color: "#2a2020", border: "1px dashed #2a2030", borderRadius: 7, padding: 14, textAlign: "center" }}>
                    <span style={{ color: C.dim, cursor: "pointer" }} onClick={() => { setEditChar({}); setEditName(""); setEditDesc(""); setScreen("char_edit"); }}>Создать персонажа →</span>
                  </div>
                )}
                {chars.map(c => {
                  const sel = selChar?.id === c.id;
                  return (
                    <div key={c.id} onClick={() => setSelChar(sel ? null : c)}
                      style={{ background: sel ? "#1e1614" : "#0d0c14", border: `1px solid ${sel?C.gold:"#1e1828"}`, borderRadius: 7, padding: "10px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: "bold", color: sel ? "#ffd700" : C.gold, fontSize: 12 }}>{c.name} {c.level ? <span style={{ color: C.dim, fontWeight: "normal", fontSize: 10 }}>· Ур.{c.level}</span> : ""}</div>
                        <div style={{ fontSize: 10, color: "#4a3a28" }}>{(c.description||"").slice(0, 60)}…</div>
                      </div>
                      {sel && <span style={{ color: C.gold }}>✓</span>}
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: 10, color: C.dim, letterSpacing: 2, marginBottom: 8 }}>КОД ИГРЫ</div>
              <div style={{ display: "flex", gap: 8 }}>
                <input style={{ ...S.inp, flex: 1, letterSpacing: 3, fontSize: 16, textAlign: "center" }} value={joinCode}
                  onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="XXXXXX" maxLength={6}
                  onKeyDown={e => e.key === "Enter" && handleJoinGame()} />
                <button style={S.btnP} onClick={handleJoinGame}>ВОЙТИ →</button>
              </div>
              {err && <div style={S.err}>{err}</div>}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ── RENDER: WAITING ROOM ──────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (screen === "waiting" && waitingGame) {
    const g = waitingGame;
    const joined = g.players.length;
    const max = g.maxSlots ?? 4;
    const slots = Array.from({ length: max }, (_, i) => g.players[i] || null);
    return (
      <div style={S.page}>
        <div style={{ background: C.card, border: "1px solid #2a2035", borderRadius: 10, padding: 30, maxWidth: 460, width: "100%" }}>
          <div style={{ fontSize: 28, marginBottom: 8, textAlign: "center" }}>{g.scenario.emoji}</div>
          <div style={{ fontWeight: "bold", color: C.accent, letterSpacing: 2, fontSize: 16, textAlign: "center", marginBottom: 4 }}>{g.scenario.title}</div>
          <div style={{ color: C.dim, fontSize: 11, textAlign: "center", marginBottom: 22, letterSpacing: 1 }}>{g.scenario.setting} · {g.scenario.genre}</div>

          <div style={{ fontSize: 10, color: C.dim, letterSpacing: 2, marginBottom: 12 }}>СЛОТЫ ИГРОКОВ ({joined}/{max})</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20 }}>
            {slots.map((p, i) => (
              <div key={i} style={{
                background: p ? "#1a1208" : "#0a0a10",
                border: `1px solid ${p ? "#3a2a10" : "#1e1828"}`,
                borderRadius: 6, padding: "9px 14px", display: "flex", alignItems: "center", gap: 10,
              }}>
                <span style={{ fontSize: 14, opacity: p ? 1 : 0.3 }}>{p ? "👤" : "○"}</span>
                {p ? (
                  <div>
                    <span style={{ color: "#ffd700", fontSize: 13 }}>{p.name}</span>
                    {g.characters?.[p.id] && <span style={{ color: C.dim, fontSize: 10 }}> · {g.characters[p.id].name}</span>}
                    {p.id === pId && <span style={{ color: C.ok, fontSize: 10 }}> (вы)</span>}
                  </div>
                ) : (
                  <span style={{ color: "#2a2020", fontSize: 12 }}>Свободный слот</span>
                )}
              </div>
            ))}
          </div>

          <div style={{ background: "#0c0a12", border: "1px solid #2a1e30", borderRadius: 6, padding: "12px 16px", marginBottom: 20, textAlign: "center" }}>
            <div style={{ fontSize: 10, color: C.dim, letterSpacing: 2, marginBottom: 6 }}>КОД ДЛЯ ПРИГЛАШЕНИЯ</div>
            <div style={{ fontSize: 28, color: "#ffd700", letterSpacing: 8, fontWeight: "bold" }}>{g.id}</div>
            <div style={{ fontSize: 10, color: C.dim, marginTop: 4 }}>Поделитесь кодом с другими игроками</div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button style={{ ...S.btnP, flex: 1, textAlign: "center" }} onClick={handleStartFromWaiting}>
              ▶ Начать сейчас ({joined}/{max})
            </button>
            <button style={{ ...S.btn }} onClick={() => { setScreen("lobby"); setWaitingGame(null); }}>← Назад</button>
          </div>
          <div style={{ fontSize: 10, color: "#2a1e18", marginTop: 12, textAlign: "center", lineHeight: 1.7 }}>
            Игра начнётся автоматически когда присоединятся все игроки,<br />или нажмите «Начать сейчас»
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // ── RENDER: GAME ──────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (screen === "game" && game && char) {
    const waitFor = game.players.filter(p => !p.ready && p.id !== pId).map(p => p.name);
    const duration = game.settings?.turnDuration ?? 180;
    const timerExpired = countdown !== null && countdown <= 0;

    const renderLine = (line, j) => {
      const clean = line.replace(/\*\*/g, "").replace(/_/g, "");
      const isBold = line.startsWith("**") || line.startsWith("═") || line.startsWith("─");
      const isDim = line.startsWith("_") || line.startsWith("*_");
      return <div key={j} style={{ color: isBold ? C.accent : isDim ? C.dim : C.gold, fontWeight: isBold ? "bold" : "normal", fontSize: 13, lineHeight: 1.75 }}>{clean}</div>;
    };

    const timerEl = game.phase === "planning" && countdown !== null ? (
      <span style={{ color: timerColor(countdown, duration), fontSize: 12, fontWeight: "bold", letterSpacing: 1 }}>
        ⏱ {formatTime(countdown)}
      </span>
    ) : null;

    const gmPane = (
      <>
        <div style={{ background: "#0b0b16", borderBottom: "1px solid #1a1828", padding: "6px 12px", fontSize: 10, color: C.dim, letterSpacing: 2, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span>📜 ЛОГ МАСТЕРА ИГРЫ</span>
          {timerEl && <span>{timerEl}</span>}
        </div>
        <div ref={gmRef} style={{ flex: 1, overflowY: "auto", padding: "10px 12px", display: "flex", flexDirection: "column", gap: 10 }}>
          {game.gmLog.map((entry, i) => (
            <div key={i} style={{ background: C.card, border: "1px solid #1a1828", borderRadius: 6, padding: "12px 14px" }}>
              {i > 0 && <div style={{ fontSize: 9, color: C.dim, marginBottom: 6, letterSpacing: 2 }}>── ХОД {entry.turn} ─────────────</div>}
              {entry.text.split("\n").map(renderLine)}
            </div>
          ))}
          {gmTyping && (
            <div style={{ background: C.card, border: "1px solid #1a1828", borderRadius: 6, padding: "12px 14px", color: C.dim, fontSize: 12 }}>
              {game.phase === "intro" ? "✍ Мастер Игры готовит вводное слово..." : "⏳ Мастер Игры обрабатывает ход..."}
            </div>
          )}
        </div>
      </>
    );

    const statusColor = { ready: "#44aa44", used: "#5a4a28", broken: "#cc3333", depleted: "#883333", lost: "#3a3a3a" };
    const statusLabel = { ready: "готов", used: "исп.", broken: "сломан", depleted: "исчерпан", lost: "утерян" };

    const charPane = (
      <>
        {/* Accordion header */}
        <div style={{ background: "#0b0b16", borderBottom: "1px solid #1a1828", flexShrink: 0 }}>
          <div onClick={() => setCharInfoOpen(o => !o)}
            style={{ padding: "6px 12px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, color: C.dim, letterSpacing: 2 }}>🗡 {char.name.toUpperCase()}</span>
              <span style={{ fontSize: 10, color: C.dim }}>HP {char.hp}/{char.maxHp} · Ур.{char.level} · XP {char.xp}</span>
            </div>
            <span style={{ color: C.dim, fontSize: 11 }}>{charInfoOpen ? "▲" : "▼"}</span>
          </div>
          {charInfoOpen && (
            <div style={{ padding: "0 12px 10px", borderTop: "1px solid #14121e" }}>
              {/* Skills */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8, marginBottom: 8 }}>
                {Object.entries(char.skills).map(([k, v]) => (
                  <span key={k} style={{ background: "#14101e", border: "1px solid #2a1e35", borderRadius: 4, padding: "2px 7px", fontSize: 10, color: v >= 3 ? C.accent : C.gold }}>
                    {k} {v}
                  </span>
                ))}
              </div>
              {/* HP bar */}
              <div style={{ height: 4, background: "#1a1020", borderRadius: 2, marginBottom: 8, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(char.hp/char.maxHp)*100}%`, background: char.hp > char.maxHp*0.5 ? "#44aa44" : char.hp > char.maxHp*0.25 ? "#c8a84a" : "#cc3333", transition: "width 0.3s" }} />
              </div>
              {/* Inventory */}
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {char.inventory.map(normItem).map((item, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, background: "#0d0c14", borderRadius: 4, padding: "3px 8px" }}>
                    <span style={{ width: 7, height: 7, borderRadius: "50%", background: statusColor[item.status] || "#5a4a28", flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: item.status === "ready" ? C.gold : C.dim, flex: 1, textDecoration: item.status === "lost" ? "line-through" : "none" }}>
                      {item.name}{item.qty !== 1 ? ` ×${item.qty}` : ""}
                    </span>
                    {item.notes && <span style={{ fontSize: 9, color: "#4a3a20" }}>{item.notes}</span>}
                    <span style={{ fontSize: 9, color: statusColor[item.status] || C.dim }}>{statusLabel[item.status] || item.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div ref={chatRef} style={{ flex: 1, overflowY: "auto", padding: "10px 10px", display: "flex", flexDirection: "column", gap: 7 }}>
          {chat.map((m, i) => (
            <div key={i} style={{
              alignSelf: m.r === "u" ? "flex-end" : "flex-start",
              background: m.r === "u" ? "#1a1608" : "#14121e",
              border: `1px solid ${m.r === "u" ? "#2a2010" : "#1e1830"}`,
              borderRadius: 7, padding: "8px 11px", maxWidth: "88%",
              fontSize: 13, lineHeight: 1.7, color: m.r === "u" ? "#e0c870" : C.gold, whiteSpace: "pre-wrap",
            }}>
              {m.r === "a" && <div style={{ fontSize: 9, color: C.dim, marginBottom: 3, letterSpacing: 1 }}>{char.name.toUpperCase()}</div>}
              {m.t}
            </div>
          ))}
          {charTyping && <div style={{ alignSelf: "flex-start", color: C.dim, fontSize: 12, padding: "4px 8px" }}>⏳ {char.name} думает...</div>}
          {deciding && <div style={{ alignSelf: "flex-start", color: "#a0e040", fontSize: 12, padding: "4px 8px" }}>📋 {char.name} составляет рапорт для мастера...</div>}
        </div>
        {(game.phase === "planning" || game.phase === "intro") && !actSent && (
          <div style={{ borderTop: "1px solid #1a1828", padding: "8px 8px", flexShrink: 0 }}>
            <div style={{ display: "flex", gap: 7, marginBottom: 7, alignItems: "center" }}>
              <button style={{ ...S.btnAct, flex: 1, opacity: deciding||charTyping||gmTyping||game.phase==="intro" ? 0.5 : 1, cursor: deciding||charTyping||gmTyping||game.phase==="intro" ? "not-allowed" : "pointer" }}
                onClick={handleAct} disabled={deciding||charTyping||gmTyping||game.phase==="intro"}>
                {deciding ? "⚔ Решаю..." : "⚔ ДЕЙСТВУЙ"}
              </button>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input style={{ ...S.inp, flex: 1, fontSize: 12 }} value={chatIn}
                onChange={e => setChatIn(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendMsg(); } }}
                placeholder={`Скажи ${char.name}...`} disabled={charTyping||gmTyping||deciding} />
              <button style={S.btn} onClick={handleSendMsg} disabled={charTyping||gmTyping||deciding}>→</button>
            </div>
          </div>
        )}
        {actSent && game.phase !== "ended" && (
          <div style={{ background: "#0a120a", borderTop: "1px solid #1a3010", padding: "7px 10px", fontSize: 12, color: C.ok, flexShrink: 0, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>✓ Действие подтверждено</span>
            {waitFor.length > 0 ? <span style={{ color: C.dim, fontSize: 10 }}>Ожидание: {waitFor.join(", ")} {timerEl}</span> : timerEl}
          </div>
        )}
        {game.phase === "resolving" && (
          <div style={{ background: "#0a0a14", borderTop: "1px solid #1e1828", padding: "6px 10px", fontSize: 11, color: C.dim, flexShrink: 0 }}>⏳ Обработка хода...</div>
        )}
        {game.phase === "ended" && (
          <div style={{ background: "#181008", borderTop: "1px solid #4a3010", padding: "10px", textAlign: "center", flexShrink: 0 }}>
            <div style={{ color: "#ffd700", fontSize: 12, marginBottom: 8 }}>🏁 Игра завершена · {char.name} — XP: {char.xp} · Ур.{char.level}</div>
            <button style={S.btn} onClick={() => { setScreen("lobby"); loadChars(pId); }}>← В лобби</button>
          </div>
        )}
      </>
    );

    return (
      <div style={{ height: "100vh", background: C.bg, color: C.gold, fontFamily: font, display: "flex", flexDirection: "column" }}>
        <div style={{ background: "#0c0c18", borderBottom: "1px solid #1e1830", padding: "6px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span>{game.scenario.emoji}</span>
            <span style={{ color: C.accent, fontWeight: "bold", fontSize: 13 }}>{game.scenario.title}</span>
            <span style={{ color: C.dim, fontSize: 11 }}>
              {game.phase === "ended" ? "🏁 Завершено" : game.phase === "resolving" ? "⏳ Обработка..." : `Ход ${game.turn}`}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11 }}>
            <span style={{ color: C.dim }}>Код:</span>
            <span style={{ color: "#ffd700", letterSpacing: 2, fontWeight: "bold" }}>{game.id}</span>
            <span style={{ color: "#2a1e30" }}>│</span>
            {game.players.map(p => (
              <span key={p.id} style={{ color: p.ready ? C.ok : C.gold }}>{p.id===pId?`[${p.name}]`:p.name}{p.ready?"✓":""}</span>
            ))}
          </div>
        </div>
        <SplitPane left={gmPane} right={charPane} />
        <style>{`@keyframes pulse{from{box-shadow:0 0 4px #4a8010;}to{box-shadow:0 0 14px #a0e040;}} @keyframes fadeIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}`}</style>
      </div>
    );
  }

  return <div style={S.page}><div style={{ color: C.dim }}>Загрузка...</div></div>;
}
