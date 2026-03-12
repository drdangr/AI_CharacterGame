# Установка и настройка

## Требования

- Node.js 18+
- npm
- Аккаунт [Supabase](https://supabase.com) (бесплатный план достаточен)
- API-ключ [Anthropic](https://console.anthropic.com)

## 1. Supabase

### Создание проекта

1. Зайти на [supabase.com](https://supabase.com) → **New Project**
2. Выбрать регион (рекомендуется `eu-central-1` для низкой задержки)
3. Запомнить пароль БД

### Миграция

Открыть **SQL Editor** в Supabase Dashboard и выполнить последовательно:

```
supabase/migrations/001_initial.sql     — таблицы profiles, characters, custom_scenarios, games + RLS
supabase/migrations/002_enable_realtime.sql  — Realtime для таблицы games
supabase/migrations/003_social_scenarios.sql — публикация сценариев, лайки, комментарии, пресеты
```

Или через Supabase CLI:

```bash
supabase db push
```

Миграция 003 добавляет:
- колонки `status` и `play_count` в `custom_scenarios`
- таблицы `scenario_likes` и `scenario_comments` с RLS
- RPC-функцию `increment_play_count`
- 4 пресетных сценария (системные, `user_id = NULL`)

### Включение Realtime

**Database → Replication** → добавить таблицу `games` в публикацию (если не выполнена миграция 002).

### Ключи

В **Settings → API** скопировать:

| Поле | Переменная | Где используется |
|------|-----------|-----------------|
| Project URL | `SUPABASE_URL`, `VITE_SUPABASE_URL` | Сервер + клиент |
| `anon` / `public` key | `VITE_SUPABASE_ANON_KEY` | Клиент |
| `service_role` key | `SUPABASE_SERVICE_ROLE_KEY` | Только сервер |

> `service_role` ключ обходит RLS — никогда не передавать на клиент.

### Подтверждение email (опционально)

Для тестирования удобно отключить: **Authentication → Providers → Email → Confirm email** → OFF.

Для продакшена рекомендуется оставить включённым.

## 2. Anthropic

1. Зарегистрироваться на [console.anthropic.com](https://console.anthropic.com)
2. Создать API-ключ в **Settings → API Keys**
3. Записать в `.env` как `ANTHROPIC_API_KEY`

Проект использует модель `claude-sonnet-4-20250514`. Расход: ~0.3–0.5 центов на игровой ход (в зависимости от количества tool-use раундов).

## 3. Переменные окружения

```bash
cp .env.example .env
```

Заполнить `.env`:

```env
# Anthropic
ANTHROPIC_API_KEY=sk-ant-api03-...

# Supabase (сервер)
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...

# Supabase (клиент)
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...

# Сервер
PORT=3001
CLIENT_URL=http://localhost:5173

# Клиент
VITE_API_URL=http://localhost:3001
```

`SUPABASE_URL` и `VITE_SUPABASE_URL` должны быть одинаковыми.

## 4. Установка зависимостей

```bash
cd server && npm install
cd ../client && npm install
```

## 5. Запуск

В двух терминалах:

```bash
# Терминал 1 — сервер
cd server && npm run dev

# Терминал 2 — клиент
cd client && npm run dev
```

Открыть [http://localhost:5173](http://localhost:5173).

При успешном запуске сервер выведет:

```
✅ ANTHROPIC_API_KEY загружен
✅ Supabase подключён к: https://xxxx.supabase.co
🚀 Text Quest сервер запущен на http://localhost:3001
```

## 6. Тесты

```bash
cd server && npm test
```

Покрытие:
- `gameLogic.test.ts` — 30 тестов (промпты, инвентарь, XP, tool handlers)
- `claude.test.ts` — 7 тестов (Anthropic SDK wrapper, tool-use цикл)

## 7. Деплой (продакшен)

Для развёртывания на Vercel + Railway см. [deploy.md](deploy.md).

## Типичные проблемы

| Проблема | Решение |
|----------|---------|
| `Невалидный токен` при API-запросах | Проверить совпадение `SUPABASE_URL` / `VITE_SUPABASE_URL`. Убедиться что Confirm email отключён для тестирования. Клиент вызывает `refreshSession()` автоматически. |
| `Только хост может запустить игру` | Раньше было вызвано отсутствием маппинга `host_id → hostId`. Исправлено через `rowToGame()`. При повторении — перезапустить сервер. |
| Realtime не работает | Проверить что таблица `games` добавлена в Realtime Replication (Database → Replication). |
| `ANTHROPIC_API_KEY` not found | Проверить что `.env` в корне проекта (не в `server/` или `client/`). |
| CORS ошибки | Проверить `CLIENT_URL` в `.env` (должен совпадать с URL клиента, включая `https://` для продакшена). |
| `Failed to fetch` | Чаще всего CORS — `CLIENT_URL` не совпадает с origin клиента или отсутствует протокол `https://`. |
| Генерация интро долгая (>20 сек) | Нормально — Claude API может отвечать до 30 секунд. UI показывает подсказку. |
