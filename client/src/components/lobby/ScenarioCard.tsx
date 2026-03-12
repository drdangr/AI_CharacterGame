import { useState } from "react";
import { C, font } from "../ui/styles";
import { scenariosApi } from "../../services/api";
import type { Scenario, ScenarioLike, ScenarioComment } from "../../types";

interface Props {
  sc: Scenario;
  selected: boolean;
  currentUserId: string;
  onSelect: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onStatusToggle?: () => void;
  onLikeToggle?: () => void;
}

export default function ScenarioCard({
  sc, selected, currentUserId, onSelect, onEdit, onDelete, onStatusToggle, onLikeToggle,
}: Props) {
  const [likesOpen, setLikesOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likes, setLikes] = useState<ScenarioLike[]>([]);
  const [comments, setComments] = useState<ScenarioComment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loadingLikes, setLoadingLikes] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isOwner = sc.userId != null && sc.userId === currentUserId;

  const handleLikesOpen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (likesOpen) { setLikesOpen(false); return; }
    setCommentsOpen(false);
    setLikesOpen(true);
    setLoadingLikes(true);
    try {
      setLikes(await scenariosApi.getLikes(sc.id));
    } catch { /* ignore */ }
    setLoadingLikes(false);
  };

  const handleCommentsOpen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (commentsOpen) { setCommentsOpen(false); return; }
    setLikesOpen(false);
    setCommentsOpen(true);
    setLoadingComments(true);
    try {
      setComments(await scenariosApi.getComments(sc.id));
    } catch { /* ignore */ }
    setLoadingComments(false);
  };

  const handleLikeToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (sc.likedByMe) {
        await scenariosApi.unlike(sc.id, currentUserId);
      } else {
        await scenariosApi.like(sc.id, currentUserId);
      }
      onLikeToggle?.();
    } catch { /* ignore */ }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const text = newComment.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    try {
      const added = await scenariosApi.addComment(sc.id, currentUserId, text);
      setComments((prev) => [...prev, added]);
      setNewComment("");
      onLikeToggle?.();
    } catch { /* ignore */ }
    setSubmitting(false);
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await scenariosApi.deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onLikeToggle?.();
    } catch { /* ignore */ }
  };

  const iconBtn: React.CSSProperties = {
    background: "transparent", border: "none", cursor: "pointer",
    fontFamily: font, fontSize: 10, padding: "2px 4px", display: "flex", alignItems: "center", gap: 3,
  };

  return (
    <div
      onClick={onSelect}
      style={{
        background: selected ? "#1a1028" : sc.color ?? "#0a0a14",
        border: `1px solid ${selected ? "#e8c76b" : "#2a2035"}`,
        borderRadius: 8,
        padding: 12,
        cursor: "pointer",
        transition: "border-color 0.15s",
        position: "relative",
      }}
    >
      {/* Header: emoji + title */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
        <span style={{ fontSize: 20 }}>{sc.emoji}</span>
        <span style={{ fontSize: 13, color: selected ? "#e8c76b" : C.gold, fontWeight: "bold", flex: 1 }}>
          {sc.title}
        </span>
      </div>

      {/* Author name */}
      <div style={{ fontSize: 9, color: C.dim, marginBottom: 3, paddingLeft: 28 }}>
        {sc.authorName ?? "Text Quest"} · {sc.genre}
      </div>

      {/* Task excerpt */}
      <div style={{
        fontSize: 11, color: "#9a8a5a", lineHeight: 1.4, overflow: "hidden",
        display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as const,
      }}>
        {sc.task}
      </div>

      {/* Social stats row */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
        {/* Play count */}
        <span style={{ ...iconBtn, color: C.dim, cursor: "default" }} title="Сыграли раз">
          🎮 <span>{sc.playCount ?? 0}</span>
        </span>

        {/* Like button */}
        <button
          onClick={handleLikeToggle}
          style={{ ...iconBtn, color: sc.likedByMe ? "#e05050" : C.dim }}
          title={sc.likedByMe ? "Убрать лайк" : "Лайкнуть"}
        >
          {sc.likedByMe ? "❤️" : "🤍"} <span>{sc.likesCount ?? 0}</span>
        </button>

        {/* Likes list toggle */}
        {(sc.likesCount ?? 0) > 0 && (
          <button onClick={handleLikesOpen} style={{ ...iconBtn, color: C.dim }} title="Кто лайкнул">
            👥
          </button>
        )}

        {/* Comments toggle */}
        <button onClick={handleCommentsOpen} style={{ ...iconBtn, color: C.dim }} title="Комментарии">
          💬 <span>{sc.commentsCount ?? 0}</span>
        </button>
      </div>

      {/* Owner controls */}
      {isOwner && (
        <div style={{ position: "absolute", top: 8, right: 8, display: "flex", gap: 4, alignItems: "center" }}>
          {/* Status toggle */}
          {onStatusToggle && (
            <button
              onClick={(e) => { e.stopPropagation(); onStatusToggle(); }}
              style={{
                background: sc.status === "public" ? "#0a2010" : "#1a1020",
                border: `1px solid ${sc.status === "public" ? "#2a6a30" : C.dim}`,
                color: sc.status === "public" ? "#50d070" : C.dim,
                padding: "2px 6px", borderRadius: 4, cursor: "pointer",
                fontFamily: font, fontSize: 8, letterSpacing: 0.5,
              }}
              title={sc.status === "public" ? "Сделать приватным" : "Опубликовать"}
            >
              {sc.status === "public" ? "PUBLIC" : "LOCAL"}
            </button>
          )}
          {onEdit && (
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
              style={{ background: "transparent", border: `1px solid ${C.dim}`, color: C.dim, padding: "2px 6px", borderRadius: 4, cursor: "pointer", fontFamily: font, fontSize: 9 }}
            >
              ✏️
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              style={{ background: "transparent", border: "1px solid #441111", color: "#883333", padding: "2px 6px", borderRadius: 4, cursor: "pointer", fontFamily: font, fontSize: 9 }}
            >
              🗑
            </button>
          )}
        </div>
      )}

      {/* Likes popup */}
      {likesOpen && (
        <div onClick={(e) => e.stopPropagation()} style={{
          marginTop: 8, background: "#0a0a14", border: "1px solid #2a2035",
          borderRadius: 6, padding: 8, maxHeight: 120, overflowY: "auto",
        }}>
          {loadingLikes ? (
            <div style={{ color: C.dim, fontSize: 10 }}>Загрузка...</div>
          ) : likes.length === 0 ? (
            <div style={{ color: C.dim, fontSize: 10 }}>Нет лайков</div>
          ) : (
            likes.map((l) => (
              <div key={l.id} style={{ fontSize: 10, color: C.gold, padding: "2px 0" }}>
                {l.displayName}
              </div>
            ))
          )}
        </div>
      )}

      {/* Comments popup */}
      {commentsOpen && (
        <div onClick={(e) => e.stopPropagation()} style={{
          marginTop: 8, background: "#0a0a14", border: "1px solid #2a2035",
          borderRadius: 6, padding: 8, maxHeight: 200, overflowY: "auto",
        }}>
          {loadingComments ? (
            <div style={{ color: C.dim, fontSize: 10 }}>Загрузка...</div>
          ) : comments.length === 0 ? (
            <div style={{ color: C.dim, fontSize: 10, marginBottom: 6 }}>Пока нет комментариев</div>
          ) : (
            comments.map((c) => (
              <div key={c.id} style={{ fontSize: 10, padding: "3px 0", borderBottom: "1px solid #1a1820" }}>
                <span style={{ color: C.accent, fontWeight: "bold" }}>{c.displayName}</span>
                <span style={{ color: C.dim, marginLeft: 6 }}>
                  {new Date(c.createdAt).toLocaleDateString("ru")}
                </span>
                {c.userId === currentUserId && (
                  <button
                    onClick={() => handleDeleteComment(c.id)}
                    style={{ background: "transparent", border: "none", color: "#883333", cursor: "pointer", fontFamily: font, fontSize: 8, marginLeft: 4 }}
                  >
                    ✕
                  </button>
                )}
                <div style={{ color: "#9a8a5a", marginTop: 2 }}>{c.text}</div>
              </div>
            ))
          )}

          {/* Add comment form */}
          <form onSubmit={handleAddComment} style={{ display: "flex", gap: 4, marginTop: 6 }}>
            <input
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Комментарий..."
              maxLength={1000}
              style={{
                flex: 1, background: "#0f0f1a", border: "1px solid #2a2035",
                color: C.gold, padding: "4px 6px", borderRadius: 4,
                fontFamily: font, fontSize: 10, outline: "none",
              }}
            />
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              style={{
                background: "#2a1e06", border: `1px solid ${C.dim}`,
                color: C.gold, padding: "4px 8px", borderRadius: 4,
                cursor: "pointer", fontFamily: font, fontSize: 10,
                opacity: submitting ? 0.5 : 1,
              }}
            >
              ↩
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
