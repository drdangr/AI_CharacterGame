import { useState, useEffect, useCallback } from "react";
import { charactersApi, scenariosApi, gamesApi, aiApi } from "../../services/api";
import CharacterCard from "./CharacterCard";
import ScenarioCard from "./ScenarioCard";
import CharacterEditor from "../editor/CharacterEditor";
import ScenarioEditor from "../editor/ScenarioEditor";
import WaitingRoom from "./WaitingRoom";
import { C, S, font } from "../ui/styles";
import type { AuthUser, Character, Game, Scenario } from "../../types";

interface Props {
  user: AuthUser;
  onGameStart: (game: Game) => void;
  onSignOut: () => void;
}

type Tab = "play" | "join";
type Screen = "lobby" | "char_edit" | "scenario_edit" | "waiting";

export default function LobbyScreen({ user, onGameStart, onSignOut }: Props) {
  const [screen, setScreen] = useState<Screen>("lobby");
  const [chars, setChars] = useState<Character[]>([]);
  const [myScenarios, setMyScenarios] = useState<Scenario[]>([]);
  const [publicScenarios, setPublicScenarios] = useState<Scenario[]>([]);
  const [openGames, setOpenGames] = useState<Partial<Game>[]>([]);
  const [selScenario, setSelScenario] = useState<Scenario | null>(null);
  const [selChar, setSelChar] = useState<Character | null>(null);
  const [editChar, setEditChar] = useState<Partial<Character> | null>(null);
  const [editScenario, setEditScenario] = useState<Partial<Scenario> | null>(null);
  const [lobbyTab, setLobbyTab] = useState<Tab>("play");
  const [joinCode, setJoinCode] = useState("");
  const [maxSlots, setMaxSlots] = useState(2);
  const [turnDuration, setTurnDuration] = useState(180);
  const [showSettings, setShowSettings] = useState(false);
  const [waitingGame, setWaitingGame] = useState<Game | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [cs, myScs, pubScs] = await Promise.all([
        charactersApi.list(user.id),
        scenariosApi.listMy(user.id),
        scenariosApi.listPublic(user.id),
      ]);
      setChars(cs);
      setMyScenarios(myScs);
      setPublicScenarios(pubScs);
    } catch {
      setErr("Ошибка загрузки данных");
    }
  }, [user.id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadOpenGames = async () => {
    try {
      const { games } = await gamesApi.getOpenGames();
      setOpenGames(games);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (lobbyTab === "join") loadOpenGames();
  }, [lobbyTab]);

  const handleDeleteChar = async (c: Character) => {
    if (!window.confirm(`Удалить персонажа "${c.name}"?`)) return;
    await charactersApi.delete(c.id);
    if (selChar?.id === c.id) setSelChar(null);
    await loadAll();
  };

  const handleDeleteScenario = async (sc: Scenario) => {
    if (!window.confirm(`Удалить сценарий "${sc.title}"?`)) return;
    await scenariosApi.delete(sc.id);
    if (selScenario?.id === sc.id) setSelScenario(null);
    await loadAll();
  };

  const handleToggleStatus = async (sc: Scenario) => {
    await scenariosApi.toggleStatus(sc.id, sc.status);
    await loadAll();
  };

  const launchGame = async (multi: boolean) => {
    if (!selScenario || !selChar) { setErr("Выберите сценарий и персонажа"); return; }
    setErr(""); setLoading(true);
    try {
      const { game } = await gamesApi.createGame({
        scenario: selScenario,
        characterId: selChar.id,
        maxSlots: multi ? maxSlots : 1,
        turnDuration,
      });
      if (multi) {
        setWaitingGame(game);
        setScreen("waiting");
      } else {
        const introData = await aiApi.generateIntro(game.id);
        onGameStart({
          ...game,
          phase: introData.phase as Game["phase"],
          gmLog: introData.gmLog,
          turnStartedAt: introData.turnStartedAt,
        });
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Ошибка создания игры");
    } finally {
      setLoading(false);
    }
  };

  const handleJoinGame = async (gameId?: string) => {
    setErr("");
    const code = (gameId ?? joinCode).trim().toUpperCase();
    if (!code) return;
    if (!selChar) { setErr("Сначала выберите персонажа"); return; }
    setLoading(true);
    try {
      const { game } = await gamesApi.joinGame(code, selChar.id);
      setWaitingGame(game);
      setScreen("waiting");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Ошибка подключения");
    } finally {
      setLoading(false);
    }
  };

  // Deduplicated: public scenarios excluding own (own are shown separately)
  const otherPublic = publicScenarios.filter((ps) => ps.userId !== user.id);

  if (screen === "char_edit") {
    return (
      <CharacterEditor
        user={user}
        editing={editChar}
        onSave={() => { loadAll(); setScreen("lobby"); }}
        onCancel={() => setScreen("lobby")}
      />
    );
  }

  if (screen === "scenario_edit") {
    return (
      <ScenarioEditor
        user={user}
        editing={editScenario}
        onSave={() => { loadAll(); setScreen("lobby"); }}
        onCancel={() => setScreen("lobby")}
      />
    );
  }

  if (screen === "waiting" && waitingGame) {
    return (
      <WaitingRoom
        user={user}
        game={waitingGame}
        onGameStart={onGameStart}
        onCancel={() => { setWaitingGame(null); setScreen("lobby"); }}
      />
    );
  }

  return (
    <div style={{ ...S["page"], alignItems: "flex-start", padding: 0, overflow: "hidden" }}>
      <div style={{ width: "100%", maxWidth: 900, margin: "0 auto", padding: "16px 16px 0", display: "flex", flexDirection: "column", height: "100vh", gap: 0 }}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div>
            <span style={{ fontSize: 18, color: C.accent, letterSpacing: 3, fontWeight: "bold" }}>TEXT QUEST</span>
            <span style={{ fontSize: 11, color: C.dim, marginLeft: 12 }}>{user.displayName}</span>
          </div>
          <button style={S["btn"]} onClick={onSignOut}>Выйти</button>
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 0, marginBottom: 16, borderRadius: 6, overflow: "hidden", border: "1px solid #2a2035", flexShrink: 0 }}>
          {(["play", "join"] as Tab[]).map((t) => (
            <button key={t} onClick={() => setLobbyTab(t)} style={{
              flex: 1, padding: "9px 0", fontFamily: font, fontSize: 12, cursor: "pointer",
              background: lobbyTab === t ? "#2a1e06" : "#0a0a12",
              color: lobbyTab === t ? "#ffd700" : C.dim,
              border: "none", borderRight: t === "play" ? "1px solid #2a2035" : "none",
            }}>
              {t === "play" ? "🎮 Новая игра" : "🔗 Присоединиться"}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", gap: 16, paddingBottom: 16 }}>

          {/* ── PLAY TAB ── */}
          {lobbyTab === "play" && (
            <>
              {/* Characters */}
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 11, color: C.dim, letterSpacing: 1, textTransform: "uppercase" }}>Ваши персонажи</span>
                  <button style={{ ...S["btn"], fontSize: 11 }} onClick={() => { setEditChar(null); setScreen("char_edit"); }}>+ Новый</button>
                </div>
                {chars.length === 0 ? (
                  <div style={{ color: C.dim, fontSize: 12, textAlign: "center", padding: "12px 0" }}>
                    Создайте первого персонажа чтобы начать
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
                    {chars.map((c) => (
                      <CharacterCard
                        key={c.id} char={c}
                        selected={selChar?.id === c.id}
                        onSelect={() => setSelChar(c)}
                        onEdit={() => { setEditChar(c); setScreen("char_edit"); }}
                        onDelete={() => handleDeleteChar(c)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* My Scenarios */}
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 11, color: C.dim, letterSpacing: 1, textTransform: "uppercase" }}>Мои сценарии</span>
                  <button style={{ ...S["btn"], fontSize: 11 }} onClick={() => { setEditScenario(null); setScreen("scenario_edit"); }}>+ Свой</button>
                </div>
                {myScenarios.length === 0 ? (
                  <div style={{ color: C.dim, fontSize: 12, textAlign: "center", padding: "12px 0" }}>
                    У вас пока нет сценариев
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8 }}>
                    {myScenarios.map((sc) => (
                      <ScenarioCard
                        key={sc.id} sc={sc}
                        selected={selScenario?.id === sc.id}
                        currentUserId={user.id}
                        onSelect={() => setSelScenario(sc)}
                        onEdit={() => { setEditScenario(sc); setScreen("scenario_edit"); }}
                        onDelete={() => handleDeleteScenario(sc)}
                        onStatusToggle={() => handleToggleStatus(sc)}
                        onLikeToggle={loadAll}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Public Scenarios */}
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 11, color: C.dim, letterSpacing: 1, textTransform: "uppercase" }}>Публичные сценарии</span>
                  <button style={{ ...S["btn"], fontSize: 10 }} onClick={loadAll}>↻ Обновить</button>
                </div>
                {otherPublic.length === 0 ? (
                  <div style={{ color: C.dim, fontSize: 12, textAlign: "center", padding: "12px 0" }}>
                    Нет публичных сценариев от других игроков
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8 }}>
                    {otherPublic.map((sc) => (
                      <ScenarioCard
                        key={sc.id} sc={sc}
                        selected={selScenario?.id === sc.id}
                        currentUserId={user.id}
                        onSelect={() => setSelScenario(sc)}
                        onLikeToggle={loadAll}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Settings + Launch */}
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: showSettings ? 14 : 0 }}>
                  <button style={{ ...S["btn"], fontSize: 11 }} onClick={() => setShowSettings(!showSettings)}>
                    ⚙️ {showSettings ? "Скрыть" : "Настройки"}
                  </button>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      style={{ ...S["btnP"], opacity: loading ? 0.6 : 1 }}
                      onClick={() => launchGame(false)}
                      disabled={loading || !selChar || !selScenario}
                    >
                      {loading ? "..." : "▶ Соло"}
                    </button>
                    <button
                      style={{ ...S["btnP"], background: "#0a1e20", borderColor: "#2a6a50", color: "#50d0a0", opacity: loading ? 0.6 : 1 }}
                      onClick={() => launchGame(true)}
                      disabled={loading || !selChar || !selScenario}
                    >
                      {loading ? "..." : "👥 Мульти"}
                    </button>
                  </div>
                </div>

                {showSettings && (
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <div style={{ flex: 1, minWidth: 160 }}>
                      <label style={S["label"]}>Время хода: {Math.floor(turnDuration / 60)}:{(turnDuration % 60).toString().padStart(2, "0")}</label>
                      <input type="range" min={30} max={600} step={30} value={turnDuration}
                        onChange={(e) => setTurnDuration(+e.target.value)} style={{ width: "100%", accentColor: C.gold }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <label style={S["label"]}>Игроков в мульти: {maxSlots}</label>
                      <input type="range" min={2} max={5} step={1} value={maxSlots}
                        onChange={(e) => setMaxSlots(+e.target.value)} style={{ width: "100%", accentColor: C.gold }} />
                    </div>
                  </div>
                )}

                {err && <div style={{ ...S["err"], marginTop: 8 }}>{err}</div>}
              </div>
            </>
          )}

          {/* ── JOIN TAB ── */}
          {lobbyTab === "join" && (
            <>
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <label style={S["label"]}>Код игры</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    style={{ ...S["inp"], flex: 1, textTransform: "uppercase", letterSpacing: 3, fontSize: 16, textAlign: "center" }}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                    onKeyDown={(e) => e.key === "Enter" && handleJoinGame()}
                    placeholder="ABC123"
                    maxLength={6}
                  />
                  <button style={{ ...S["btnP"], opacity: loading ? 0.6 : 1 }} onClick={() => handleJoinGame()} disabled={loading}>
                    {loading ? "..." : "ВОЙТИ"}
                  </button>
                </div>
                {err && <div style={S["err"]}>{err}</div>}
              </div>

              {/* Open games list */}
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <span style={{ fontSize: 11, color: C.dim, letterSpacing: 1, textTransform: "uppercase" }}>Открытые игры</span>
                  <button style={{ ...S["btn"], fontSize: 10 }} onClick={loadOpenGames}>↻ Обновить</button>
                </div>
                {openGames.length === 0 ? (
                  <div style={{ color: C.dim, fontSize: 12, textAlign: "center", padding: "12px 0" }}>
                    Нет открытых игр. Создайте новую или введите код.
                  </div>
                ) : (
                  openGames.map((g) => (
                    <div key={g.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "#0a0a12", borderRadius: 6, marginBottom: 6, border: "1px solid #2a2035" }}>
                      <div>
                        <span style={{ fontSize: 16, marginRight: 8 }}>{(g.scenario as Scenario)?.emoji}</span>
                        <span style={{ color: C.gold, fontSize: 13 }}>{(g.scenario as Scenario)?.title}</span>
                        <span style={{ color: C.dim, fontSize: 11, marginLeft: 8 }}>
                          {(g.players as unknown[])?.length ?? 0}/{g.maxSlots} игроков
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <span style={{ color: C.dim, fontSize: 12, letterSpacing: 2 }}>{g.id}</span>
                        <button style={{ ...S["btn"], fontSize: 11 }} onClick={() => handleJoinGame(g.id)}>
                          Войти
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Character selection for joining */}
              <div style={{ background: C.card, borderRadius: 8, padding: 14, border: "1px solid #1e1828" }}>
                <label style={S["label"]}>Ваш персонаж для этой игры</label>
                {chars.length === 0 ? (
                  <div style={{ color: C.dim, fontSize: 12 }}>Нет персонажей. <button style={{ ...S["btn"], fontSize: 11 }} onClick={() => { setEditChar(null); setScreen("char_edit"); }}>Создать</button></div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8 }}>
                    {chars.map((c) => (
                      <CharacterCard key={c.id} char={c}
                        selected={selChar?.id === c.id}
                        onSelect={() => setSelChar(c)}
                        onEdit={() => { setEditChar(c); setScreen("char_edit"); }}
                        onDelete={() => handleDeleteChar(c)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
