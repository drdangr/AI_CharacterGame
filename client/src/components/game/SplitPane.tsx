import { useState, useRef, useEffect, type ReactNode } from "react";

// Портировано из монолита дословно — перетаскиваемый разделитель
interface Props {
  left: ReactNode;
  right: ReactNode;
}

export default function SplitPane({ left, right }: Props) {
  const [split, setSplit] = useState(55);
  const dragging = useRef(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mv = (e: MouseEvent | TouchEvent) => {
      if (!dragging.current || !ref.current) return;
      const x = (e as MouseEvent).clientX ?? (e as TouchEvent).touches?.[0]?.clientX;
      if (x == null) return;
      const rect = ref.current.getBoundingClientRect();
      setSplit(Math.min(80, Math.max(20, ((x - rect.left) / rect.width) * 100)));
    };
    const up = () => {
      dragging.current = false;
      document.body.style.cursor = "";
    };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
    window.addEventListener("touchmove", mv, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("mousemove", mv);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("touchmove", mv);
      window.removeEventListener("touchend", up);
    };
  }, []);

  return (
    <div ref={ref} style={{ flex: 1, display: "flex", overflow: "hidden", minHeight: 0 }}>
      <div style={{ width: `${split}%`, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>
        {left}
      </div>
      <div
        onMouseDown={(e) => { dragging.current = true; document.body.style.cursor = "col-resize"; e.preventDefault(); }}
        onTouchStart={() => { dragging.current = true; }}
        style={{
          width: 6, flexShrink: 0, cursor: "col-resize",
          background: "#0e0c18", borderLeft: "1px solid #1e1a2e", borderRight: "1px solid #1e1a2e",
          display: "flex", alignItems: "center", justifyContent: "center", userSelect: "none",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} style={{ width: 2, height: 2, borderRadius: "50%", background: "#c8a84a", opacity: 0.35 }} />
          ))}
        </div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>
        {right}
      </div>
    </div>
  );
}
