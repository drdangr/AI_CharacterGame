// Общие стили — портировано из монолита (константы C и S)
import type { CSSProperties } from "react";

export const C = {
  bg: "#080810",
  card: "#0f0f1a",
  gold: "#c8a84a",
  dim: "#5a4a28",
  accent: "#e8c76b",
  danger: "#cc3333",
  ok: "#44aa44",
  border: "#1e1828",
};

export const font = '"Courier New", "Lucida Console", monospace';

export const S: Record<string, CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: C.bg,
    color: C.gold,
    fontFamily: font,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  inp: {
    width: "100%",
    background: "#0a0a12",
    border: "1px solid #2a2035",
    color: C.gold,
    padding: "9px 12px",
    borderRadius: 5,
    fontFamily: font,
    fontSize: 13,
    boxSizing: "border-box",
    outline: "none",
  },
  ta: {
    width: "100%",
    background: "#0a0a12",
    border: "1px solid #2a2035",
    color: C.gold,
    padding: "9px 12px",
    borderRadius: 5,
    fontFamily: font,
    fontSize: 12,
    boxSizing: "border-box",
    resize: "vertical",
    outline: "none",
  },
  btn: {
    background: "#15101a",
    border: `1px solid ${C.dim}`,
    color: C.gold,
    padding: "7px 16px",
    borderRadius: 5,
    cursor: "pointer",
    fontFamily: font,
    fontSize: 12,
  },
  btnP: {
    background: "#2a1e06",
    border: `1px solid ${C.accent}`,
    color: "#ffd700",
    padding: "8px 20px",
    borderRadius: 5,
    cursor: "pointer",
    fontFamily: font,
    fontSize: 13,
    fontWeight: "bold",
  },
  btnAct: {
    background: "#1a2808",
    border: "1px solid #4a8010",
    color: "#a0e040",
    padding: "8px 18px",
    borderRadius: 5,
    cursor: "pointer",
    fontFamily: font,
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  label: {
    fontSize: 10,
    color: C.dim,
    marginBottom: 4,
    display: "block",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  err: { color: C.danger, fontSize: 11, marginTop: 4 },
  sep: { border: "none", borderTop: "1px solid #1a1820", margin: "14px 0" },
};

// Цвет портрета персонажа по первой букве имени
const portraitColors = ["#1a0a2e", "#0a1a0e", "#1a0e0a", "#0a0e1a", "#1a1a0a"];
export function charPortraitBg(name: string): string {
  return portraitColors[name.charCodeAt(0) % portraitColors.length];
}

// Цвет уровня
export function levelColor(level: number): string {
  if (level >= 5) return "#ffd700";
  if (level >= 3) return "#c8a84a";
  return "#a07830";
}

// Цвет статуса предмета инвентаря
export const statusColors: Record<string, string> = {
  ready: "#44aa44",
  used: "#5a4a28",
  broken: "#cc3333",
  depleted: "#883333",
  lost: "#3a3a3a",
};

export const statusLabels: Record<string, string> = {
  ready: "готов",
  used: "исп.",
  broken: "сломан",
  depleted: "исчерпан",
  lost: "утерян",
};

export function formatTime(secs: number): string {
  if (secs <= 0) return "0:00";
  return `${Math.floor(secs / 60)}:${(secs % 60).toString().padStart(2, "0")}`;
}

export function timerColor(secs: number, total: number): string {
  const r = secs / total;
  return r > 0.5 ? "#44aa44" : r > 0.25 ? "#c8a84a" : "#cc3333";
}
