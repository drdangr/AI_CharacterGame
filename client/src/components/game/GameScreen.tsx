import { font } from "../ui/styles";
import { useGame } from "../../hooks/useGame";
import SplitPane from "./SplitPane";
import GmLog from "./GmLog";
import CharacterChat from "./CharacterChat";
import type { AuthUser, Game } from "../../types";

interface Props {
  user: AuthUser;
  initialGame: Game;
  onExit: () => void;
}

export default function GameScreen({ user, initialGame, onExit }: Props) {
  const {
    game, char, chat, chatIn, setChatIn,
    charTyping, gmTyping, deciding, actSent, countdown,
    handleSendMsg, handleAct,
  } = useGame(initialGame, user);

  return (
    <div style={{
      height: "100vh",
      background: "#080810",
      color: "#c8a84a",
      fontFamily: font,
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
    }}>
      <SplitPane
        left={<GmLog game={game} gmTyping={gmTyping} />}
        right={
          <CharacterChat
            user={user}
            game={game}
            char={char}
            chat={chat}
            chatIn={chatIn}
            setChatIn={setChatIn}
            charTyping={charTyping}
            gmTyping={gmTyping}
            deciding={deciding}
            actSent={actSent}
            countdown={countdown}
            onSendMsg={handleSendMsg}
            onAct={handleAct}
            onExit={onExit}
          />
        }
      />
    </div>
  );
}
