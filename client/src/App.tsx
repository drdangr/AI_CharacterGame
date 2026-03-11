import { useState } from "react";
import { useAuth } from "./hooks/useAuth";
import LoginScreen from "./components/auth/LoginScreen";
import LobbyScreen from "./components/lobby/LobbyScreen";
import GameScreen from "./components/game/GameScreen";
import { font } from "./components/ui/styles";
import type { Game } from "./types";

type Screen = "lobby" | "game";

export default function App() {
  const { user, loading, signOut } = useAuth();
  const [screen, setScreen] = useState<Screen>("lobby");
  const [activeGame, setActiveGame] = useState<Game | null>(null);

  if (loading) {
    return (
      <div style={{ height: "100vh", background: "#080810", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: "#c8a84a", fontFamily: font, fontSize: 14, letterSpacing: 2 }}>
          TEXT QUEST...
        </div>
      </div>
    );
  }

  if (!user) return <LoginScreen />;

  if (screen === "game" && activeGame) {
    return (
      <GameScreen
        user={user}
        initialGame={activeGame}
        onExit={() => {
          setActiveGame(null);
          setScreen("lobby");
        }}
      />
    );
  }

  return (
    <LobbyScreen
      user={user}
      onGameStart={(game: Game) => {
        setActiveGame(game);
        setScreen("game");
      }}
      onSignOut={signOut}
    />
  );
}
