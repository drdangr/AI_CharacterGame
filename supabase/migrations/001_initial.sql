-- ═══════════════════════════════════════════════════════════════════════════════
-- Text Quest — Initial Database Schema
-- Run this in Supabase SQL Editor: https://app.supabase.com → SQL Editor → New Query
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── PROFILES ──────────────────────────────────────────────────────────────────
-- Автоматически создаётся триггером при регистрации пользователя
CREATE TABLE public.profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Триггер: авто-создание профиля при signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1))
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── CHARACTERS ────────────────────────────────────────────────────────────────
-- Персонажи пользователей с постоянным прогрессом
CREATE TABLE public.characters (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT DEFAULT '',
  hp          INT  DEFAULT 100,
  max_hp      INT  DEFAULT 100,
  level       INT  DEFAULT 1,
  xp          INT  DEFAULT 0,
  skills      JSONB DEFAULT '{"скрытность":1,"бой":1,"убеждение":1,"ловкость":1,"смекалка":1}',
  inventory   JSONB DEFAULT '[]',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;

-- Пользователь может CRUD только свои персонажи
CREATE POLICY "characters_owner_all" ON public.characters
  FOR ALL USING (auth.uid() = user_id);

-- ── CUSTOM SCENARIOS ──────────────────────────────────────────────────────────
-- Пользовательские сценарии (пресеты хранятся в коде клиента)
CREATE TABLE public.custom_scenarios (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  genre       TEXT DEFAULT 'Приключение',
  setting     TEXT DEFAULT '',
  task        TEXT NOT NULL,
  start_items JSONB DEFAULT '["Нож","Верёвка","Загадочный предмет"]',
  emoji       TEXT DEFAULT '✏️',
  color       TEXT DEFAULT '#101018',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.custom_scenarios ENABLE ROW LEVEL SECURITY;

-- Пользователь может CRUD только свои сценарии
CREATE POLICY "scenarios_owner_all" ON public.custom_scenarios
  FOR ALL USING (auth.uid() = user_id);

-- ── GAMES ─────────────────────────────────────────────────────────────────────
-- Активные игровые сессии (временные — удаляются после завершения партии)
-- Весь стейт игры хранится как JSONB для быстрой синхронизации
CREATE TABLE public.games (
  id              TEXT PRIMARY KEY,   -- 6-символьный код (например: "AB3X7K")
  host_id         UUID NOT NULL REFERENCES auth.users(id),
  scenario        JSONB NOT NULL,     -- снапшот выбранного сценария
  phase           TEXT NOT NULL DEFAULT 'intro'
                    CHECK (phase IN ('intro', 'planning', 'resolving', 'ended')),
  turn            INT  DEFAULT 0,
  max_slots       INT  DEFAULT 2,
  players         JSONB NOT NULL DEFAULT '[]',
  -- players: [{ userId, displayName, characterId, ready, action }]
  gm_log          JSONB NOT NULL DEFAULT '[]',
  -- gm_log: [{ turn, text }]
  world_state     TEXT,
  characters      JSONB NOT NULL DEFAULT '{}',
  -- characters: { userId: CharacterSnapshot }
  settings        JSONB DEFAULT '{"turnDuration":180}',
  turn_started_at BIGINT,             -- Date.now() timestamp
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

-- REPLICA IDENTITY FULL нужен для Supabase Realtime (получаем OLD и NEW значения)
ALTER TABLE public.games REPLICA IDENTITY FULL;

-- Хост может делать всё
CREATE POLICY "games_host_all" ON public.games
  FOR ALL USING (auth.uid() = host_id);

-- Все аутентифицированные пользователи видят открытые игры (для вкладки "Присоединиться")
CREATE POLICY "games_read_open" ON public.games
  FOR SELECT USING (
    phase = 'planning'
    AND jsonb_array_length(players) < max_slots
  );

-- Участники игры могут читать свою игру
CREATE POLICY "games_player_read" ON public.games
  FOR SELECT USING (
    players @> jsonb_build_array(
      jsonb_build_object('userId', auth.uid()::text)
    )
  );

-- Участники могут обновлять состояние игры (детальный контроль — на сервере)
CREATE POLICY "games_player_update" ON public.games
  FOR UPDATE USING (
    players @> jsonb_build_array(
      jsonb_build_object('userId', auth.uid()::text)
    )
  );

-- ── UPDATED_AT ТРИГГЕРЫ ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_characters_updated_at
  BEFORE UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER set_games_updated_at
  BEFORE UPDATE ON public.games
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── ИНДЕКСЫ ───────────────────────────────────────────────────────────────────
-- Ускоряет запрос открытых игр
CREATE INDEX idx_games_phase ON public.games(phase)
  WHERE phase = 'planning';

-- Ускоряет поиск игрока в JSONB массиве
CREATE INDEX idx_games_players ON public.games USING GIN (players);

-- Ускоряет запрос персонажей пользователя
CREATE INDEX idx_characters_user_id ON public.characters(user_id);

-- ── ПРОВЕРКА УСТАНОВКИ ────────────────────────────────────────────────────────
-- Выполни эти запросы после миграции чтобы убедиться в корректности:
--
-- SELECT tablename FROM pg_tables WHERE schemaname = 'public';
-- -- Ожидается: profiles, characters, custom_scenarios, games
--
-- SELECT tablename, rowsecurity FROM pg_tables
-- WHERE schemaname = 'public'
-- AND tablename IN ('profiles','characters','custom_scenarios','games');
-- -- rowsecurity = true для characters, custom_scenarios, games
--
-- SELECT tgname FROM pg_trigger WHERE tgname = 'on_auth_user_created';
-- -- Ожидается 1 строка
--
-- SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
-- -- После включения Realtime: games должна быть в списке
