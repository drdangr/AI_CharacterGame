-- ═══════════════════════════════════════════════════════════════════════════════
-- Text Quest — Social Scenarios: publish, likes, comments
-- ═══════════════════════════════════════════════════════════════════════════════

-- ── ALTER custom_scenarios ───────────────────────────────────────────────────

ALTER TABLE public.custom_scenarios
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'local'
    CHECK (status IN ('local', 'public'));

ALTER TABLE public.custom_scenarios
  ADD COLUMN IF NOT EXISTS play_count INT NOT NULL DEFAULT 0;

-- Делаем user_id nullable для системных (пресетных) сценариев
ALTER TABLE public.custom_scenarios
  ALTER COLUMN user_id DROP NOT NULL;

-- FK к profiles для Supabase join-запросов
ALTER TABLE public.custom_scenarios
  ADD CONSTRAINT custom_scenarios_user_id_profiles_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- ── Обновляем RLS для custom_scenarios ──────────────────────────────────────

-- Удаляем старую единственную политику «owner_all»
DROP POLICY IF EXISTS "scenarios_owner_all" ON public.custom_scenarios;

-- Владелец видит все свои сценарии (любой статус)
CREATE POLICY "scenarios_owner_select" ON public.custom_scenarios
  FOR SELECT USING (auth.uid() = user_id);

-- Все авторизованные видят публичные сценарии
CREATE POLICY "scenarios_public_select" ON public.custom_scenarios
  FOR SELECT USING (status = 'public');

-- Вставлять может любой авторизованный (user_id = свой)
CREATE POLICY "scenarios_owner_insert" ON public.custom_scenarios
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Обновлять/удалять — только автор
CREATE POLICY "scenarios_owner_update" ON public.custom_scenarios
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "scenarios_owner_delete" ON public.custom_scenarios
  FOR DELETE USING (auth.uid() = user_id);

-- ── SCENARIO LIKES ──────────────────────────────────────────────────────────

CREATE TABLE public.scenario_likes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id UUID NOT NULL REFERENCES public.custom_scenarios(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(scenario_id, user_id),
  CONSTRAINT scenario_likes_user_id_profiles_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE
);

ALTER TABLE public.scenario_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "likes_select_all" ON public.scenario_likes
  FOR SELECT USING (true);

CREATE POLICY "likes_insert_own" ON public.scenario_likes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "likes_delete_own" ON public.scenario_likes
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_scenario_likes_scenario ON public.scenario_likes(scenario_id);
CREATE INDEX idx_scenario_likes_user ON public.scenario_likes(user_id);

-- ── SCENARIO COMMENTS ───────────────────────────────────────────────────────

CREATE TABLE public.scenario_comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id UUID NOT NULL REFERENCES public.custom_scenarios(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text        TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT scenario_comments_user_id_profiles_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE
);

ALTER TABLE public.scenario_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "comments_select_all" ON public.scenario_comments
  FOR SELECT USING (true);

CREATE POLICY "comments_insert_own" ON public.scenario_comments
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "comments_delete_own" ON public.scenario_comments
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_scenario_comments_scenario ON public.scenario_comments(scenario_id);

-- ── SEED: пресетные сценарии ────────────────────────────────────────────────

INSERT INTO public.custom_scenarios (id, user_id, title, genre, setting, task, start_items, emoji, color, status, play_count)
VALUES
  (
    gen_random_uuid(), NULL,
    'Золото Дикого Запада', 'Экстракшен',
    'Дикий Запад, 1882 год',
    'В городок Дёрт-Крик едет конвой Wells Fargo с золотом. Похитите груз из охраняемого банка и доберитесь до точки выхода на северной окраине до прихода подкрепления.',
    '["Кольт 1873 (6 патронов)","Лассо","Фляга с виски"]'::jsonb,
    '🤠', '#3a2010', 'public', 0
  ),
  (
    gen_random_uuid(), NULL,
    'Орбитальный Взлом', 'Sci-fi',
    'Орбитальная станция «Гермес-7», 2387 год',
    'На станции хранится квантовый ИИ-чип стоимостью в триллион кредитов. Похитите его и доберитесь до стыковочного отсека до прихода патруля.',
    '["Плазменный резак","Голо-декой","Нейросканер"]'::jsonb,
    '🚀', '#0a1a2a', 'public', 0
  ),
  (
    gen_random_uuid(), NULL,
    'Логово Дракона', 'Данжн',
    'Средневековое фэнтези, подземелье Громового Пика',
    'Дракон Скарол спит на горе сокровищ. Унесите хоть что-нибудь ценное и выберитесь живыми из пещеры.',
    '["Короткий меч","Факел ×3","Верёвка 10м","Зелье лечения"]'::jsonb,
    '⚔️', '#1a1010', 'public', 0
  ),
  (
    gen_random_uuid(), NULL,
    'Ограбление Оперы', 'Стелс',
    'Париж, 1923 год',
    'В сейфе директора парижской оперы хранится легендарный бриллиант «Слеза Марии». Вечером премьеры — идеальное прикрытие. Возьмите камень и исчезните до антракта.',
    '["Смокинг/Вечернее платье","Отмычки","Флакон хлороформа"]'::jsonb,
    '🎭', '#1a1020', 'public', 0
  );

-- ── RPC: инкремент play_count ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.increment_play_count(sc_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE public.custom_scenarios
    SET play_count = play_count + 1
    WHERE id = sc_id;
END;
$$;

-- ── Индекс для быстрого поиска публичных сценариев ──────────────────────────
CREATE INDEX idx_scenarios_status ON public.custom_scenarios(status)
  WHERE status = 'public';
