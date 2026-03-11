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
    res.status(401).json({ error: "Невалидный токен" });
    return;
  }

  req.user = {
    id: data.user.id,
    email: data.user.email ?? "",
  };

  next();
}
