import { formatTime, timerColor, C, font } from "../ui/styles";

interface Props {
  countdown: number | null;
  turnDuration: number;
}

export default function Timer({ countdown, turnDuration }: Props) {
  if (countdown === null) return null;
  const color = timerColor(countdown, turnDuration);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px", background: "#0a0812", border: `1px solid ${color}40`, borderRadius: 5 }}>
      <span style={{ color: C.dim, fontSize: 10 }}>⏱</span>
      <span style={{ color, fontSize: 13, fontFamily: font, fontWeight: "bold", letterSpacing: 1 }}>
        {formatTime(countdown)}
      </span>
    </div>
  );
}
