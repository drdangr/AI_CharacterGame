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

Открыть **SQL Editor** в Supabase Dashboard и выполнить:

```
supabase/migrations/001_initial.sql
```

Это создаст таблицы `profiles`, `characters`, `custom_scenarios`, `games`, триггеры и RLS-политики.

### Включение Realtime

**Database → Replication** → добавить таблицу `games` в публикацию.

Или выполнить:

```
supabase/migrations/002_enable_realtime.sql
```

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

## Типичные проблемы

| Проблема | Решение |
|----------|---------|
| `Невалидный токен` при API-запросах | Проверить совпадение `SUPABASE_URL` / `VITE_SUPABASE_URL`. Включить/выключить Confirm email. |
| `Только хост может запустить игру` | Перезапустить сервер после обновления кода. |
| Realtime не работает | Проверить что таблица `games` добавлена в Realtime Replication. |
| `ANTHROPIC_API_KEY` not found | Проверить что `.env` в корне проекта (не в `server/` или `client/`). |
| CORS ошибки | Проверить `CLIENT_URL` в `.env` (должен совпадать с URL клиента). |
