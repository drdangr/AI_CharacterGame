# AI Text Quest — Multiplayer RPG

Текстовая RPG с AI-персонажами и GM на базе Claude. Мультиплеер, аутентификация и хранение данных через Supabase.

## Архитектура

```
client/    React + Vite + TypeScript (порт 5173)
server/    Node.js + Express + TypeScript (порт 3001)
supabase/  SQL-миграции
```

---

## 1. Supabase — создание проекта

1. Зайти на [supabase.com](https://supabase.com) → **New Project**
2. Выбрать регион (например, `eu-central-1`)
3. Открыть **SQL Editor** и выполнить содержимое файла:
   ```
   supabase/migrations/001_initial.sql
   ```
4. Включить Realtime: **Database → Replication** → добавить таблицу `games`
5. Собрать ключи из **Settings → API**:
   - `Project URL` → `SUPABASE_URL` / `VITE_SUPABASE_URL`
   - `anon / public` key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (только на сервере!)

---

## 2. Настройка окружения

Один `.env` в корне проекта для всего:

```bash
cp .env.example .env
```

Заполнить поля в `.env`:

```env
ANTHROPIC_API_KEY=sk-ant-...          # ваш ключ с platform.anthropic.com

SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...      # Service Role (только сервер)

VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...         # Anon key (клиент)
VITE_API_URL=http://localhost:3001

PORT=3001
CLIENT_URL=http://localhost:5173
```

---

## 3. Запуск

### Установка зависимостей

```bash
# Server
cd server && npm install

# Client
cd client && npm install
```

### Запуск dev-серверов (два терминала)

```bash
# Терминал 1 — сервер
cd server && npm run dev

# Терминал 2 — клиент
cd client && npm run dev
```

Откройте [http://localhost:5173](http://localhost:5173)

---

## 4. Тесты

```bash
cd server && npm test
```

Покрытие:
- `gameLogic.test.ts` — 30 тестов (промпты, инвентарь, XP/level-up, tool handlers)
- `claude.test.ts` — 7 тестов (Anthropic SDK wrapper, tool-use loop)

---

## 5. Функциональность

### Игра
- **Соло или мультиплеер** (2+ игрока)
- **Фазы**: intro → planning → resolving → planning → ... → ended
- **GM** генерирует нарратив и реагирует на действия всех игроков
- **Персонаж** разговаривает с игроком в режиме реального времени
- **ДЕЙСТВУЙ** — генерирует рапорт от имени персонажа для GM

### Прогресс персонажа
- XP, уровень, навыки сохраняются **постоянно** в Supabase
- Инвентарь обновляется через tool-use (CHAR_TOOLS / GM_TOOLS)
- Формула: `xp += 15 + turn * 3`, level up при `xp >= level * 100`

### Мультиплеер
- Realtime через Supabase Postgres Changes (без polling)
- Хост запускает резолюцию автоматически когда все игроки готовы
- Таймер хода (по умолчанию 180 сек), по истечении — автоматический рапорт
- Race condition protection: optimistic lock на фазе `resolving`

### Данные

| Слой                            | Хранилище                                            |
|---------------------------------|------------------------------------------------------|
| Чат с персонажем                | Локальный React state (не в БД)                      |
| GM-нарратив, рапорты, фаза, ход | Таблица `games` (удаляется после `ended`)            |
| Персонажи, профили, сценарии    | Таблицы `characters`, `profiles`, `custom_scenarios` |
| Встроенные сценарии (4 шт.)     | Константы в клиенте (`PRESET_SCENARIOS`)             |

---

## 6. API эндпоинты

### AI (`/api/ai/*`)
| Метод | Путь              | Назначение                          |
|-------|-------------------|-------------------------------------|
| POST  | `/api/ai/intro`   | GM intro, переход intro→planning    |
| POST  | `/api/ai/message` | Ответ персонажа (stateless)         |
| POST  | `/api/ai/report`  | Рапорт персонажа с tool-use         |
| POST  | `/api/ai/resolve` | GM резолюция хода (optimistic lock) |

### Games (`/api/games/*`)
| Метод | Путь                     | Назначение                        |
|-------|--------------------------|-----------------------------------|
| POST  | `/api/games`             | Создать игру                      |
| GET   | `/api/games/open`        | Открытые игры для присоединения   |
| POST  | `/api/games/:id/join`    | Присоединиться                    |
| POST  | `/api/games/:id/action`  | Отправить рапорт (ready=true)     |
| POST  | `/api/games/:id/start`   | Хост стартует из зала ожидания    |
| POST  | `/api/games/:id/recover` | Сброс застрявшей фазы `resolving` |

---

## 7. Структура проекта

```
AI_Text_Game_Characters/
├── client/src/
│   ├── components/
│   │   ├── auth/LoginScreen.tsx
│   │   ├── editor/CharacterEditor.tsx
│   │   ├── editor/ScenarioEditor.tsx
│   │   ├── game/GameScreen.tsx + GmLog, CharacterChat, CharacterSheet, SplitPane, Timer
│   │   ├── lobby/LobbyScreen.tsx + CharacterCard, ScenarioCard, WaitingRoom
│   │   └── ui/styles.ts
│   ├── hooks/useAuth.ts, useGame.ts, useRealtime.ts
│   ├── services/api.ts, supabase.ts
│   ├── types/index.ts
│   └── App.tsx
├── server/src/
│   ├── middleware/auth.ts
│   ├── routes/ai.ts, games.ts
│   ├── services/claude.ts, gameLogic.ts
│   ├── services/*.test.ts
│   └── index.ts
└── supabase/migrations/001_initial.sql
```
