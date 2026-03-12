# AI Text Quest

Мультиплеерная текстовая RPG с AI-персонажами и AI-мастером игры (GM) на базе Claude.

## Что это

Текстовый ролевой квест, где AI управляет мастером игры и персонажами. Игроки общаются со своим персонажем, вырабатывают план действий и отправляют рапорт GM. Мастер описывает последствия, мир реагирует.

Поддерживается соло и мультиплеер (2–5 игроков) с синхронизацией в реальном времени.

## Стек

- **Клиент**: React + Vite + TypeScript
- **Сервер**: Node.js + Express + TypeScript
- **БД / Auth / Realtime**: Supabase
- **AI**: Anthropic Claude (claude-sonnet-4-20250514)

## Быстрый старт

```bash
# 1. Склонировать и установить
git clone <repo-url>
cd AI_Text_Game_Characters
cd server && npm install && cd ..
cd client && npm install && cd ..

# 2. Настроить окружение
cp .env.example .env
# Заполнить .env: ANTHROPIC_API_KEY, Supabase ключи

# 3. Запустить БД
# Выполнить supabase/migrations/001_initial.sql в Supabase SQL Editor

# 4. Запустить
cd server && npm run dev   # порт 3001
cd client && npm run dev   # порт 5173
```

Подробная инструкция по установке: [docs/setup.md](docs/setup.md)

## Документация

| Документ | Описание |
|----------|----------|
| [docs/setup.md](docs/setup.md) | Установка, настройка окружения, запуск |
| [docs/architecture.md](docs/architecture.md) | Архитектура, структура проекта, потоки данных |
| [docs/api.md](docs/api.md) | REST API эндпоинты |
| [docs/game-mechanics.md](docs/game-mechanics.md) | Игровой цикл, промпты, XP, инвентарь |
| [docs/database.md](docs/database.md) | Схема БД, RLS-политики, миграции |
| [docs/multiplayer.md](docs/multiplayer.md) | Мультиплеер, Realtime, синхронизация |
| [docs/deploy.md](docs/deploy.md) | Деплой на Vercel + Railway |

## Тесты

```bash
cd server && npm test
```

## Лицензия

MIT
