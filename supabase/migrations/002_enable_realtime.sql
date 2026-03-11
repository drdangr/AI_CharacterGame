-- Добавляем таблицу games в публикацию Supabase Realtime
-- REPLICA IDENTITY FULL уже установлен в 001_initial.sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.games;
