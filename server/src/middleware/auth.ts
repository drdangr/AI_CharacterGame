import { Request, Response, NextFunction } from "express";
import { getSupabase } from "../services/clients";

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Требуется авторизация" });
    return;
  }

  const token = authHeader.slice(7);
  const { data, error } = await getSupabase().auth.getUser(token);

  if (error || !data.user) {
    const msg = error?.message ?? "no user";
    console.warn("[auth] Невалидный токен:", msg);
    // В dev показываем реальную ошибку Supabase — помогает отладить email confirmation и т.п.
    const devHint = process.env.NODE_ENV !== "production" ? ` (${msg})` : "";
    res.status(401).json({ error: `Невалидный токен${devHint}` });
    return;
  }

  req.user = {
    id: data.user.id,
    email: data.user.email ?? "",
  };

  next();
}
