# Архитектура

## Общая схема

```
┌──────────────┐     HTTP/JSON      ┌───────────────┐     SDK       ┌───────────┐
│   Client     │ ◄────────────────► │   Server      │ ◄───────────► │  Claude   │
│  React+Vite  │                    │  Express+TS   │               │  Sonnet 4 │
│  Vercel      │                    │  Railway      │               │           │
└──────┬───────┘                    └──────┬────────┘               └───────────┘
       │                                   │
       │  Supabase JS (anon key)           │  Supabase JS (service_role key)
       │  Auth, RLS CRUD                   │  Auth verify, DB writes
       ▼                                   ▼
┌──────────────────────────────────────────────────┐
│                  Supabase                         │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐   │
│  │ Auth     │  │ Postgres │  │ Realtime     │   │
│  │ (JWT)    │  │ (RLS)    │  │ (PG Changes) │   │
│  └──────────┘  └──────────┘  └──────────────┘   │
└──────────────────────────────────────────────────┘
```

**Продакшен URL:**
- Клиент: [aicharactergame.vercel.app](https://aicharactergame.vercel.app)
- Сервер: `aicharactergame-production.up.railway.app`

## Слои

### Клиент (`client/`)

React SPA без маршрутизатора. Навигация через состояние `App.tsx`:

```
LoginScreen → LobbyScreen → WaitingRoom → GameScreen
```

| Папка | Назначение |
|-------|------------|
| `components/auth/` | Экран входа / регистрации |
| `components/lobby/` | Лобби, выбор сценария и персонажа, зал ожидания |
| `components/game/` | Игровой экран: GM-лог, чат с персонажем, лист персонажа |
| `components/editor/` | Редакторы персонажей и сценариев |
| `components/ui/` | Общие стили, цветовая палитра, шрифты |
| `hooks/` | `useAuth`, `useGame`, `useRealtime` |
| `services/` | `api.ts` (HTTP-клиент), `supabase.ts` (инициализация) |
| `types/` | TypeScript-типы (`Scenario`, `ScenarioLike`, `ScenarioComment` и др.) |

### Сервер (`server/`)

Express API без фреймворков. Все маршруты требуют Supabase JWT (кроме `/health`).

Особенности:
- Загрузка `.env` условная — только если файл существует (Railway предоставляет переменные через платформу)
- CORS поддерживает несколько origins через запятую в `CLIENT_URL`
- Маппинг `snake_case → camelCase` выполняется через `rowToGame()` при каждом чтении из БД

| Файл | Назначение |
|------|------------|
| `index.ts` | Точка входа, CORS (multi-origin), middleware, маршруты |
| `middleware/auth.ts` | Верификация JWT через `supabase.auth.getUser()` |
| `routes/ai.ts` | AI-эндпоинты: intro, message, report, resolve |
| `routes/games.ts` | CRUD игр: создание, присоединение, действия |
| `services/claude.ts` | Обёртки над Anthropic SDK: простой вызов и tool-use цикл |
| `services/gameLogic.ts` | Промпты, tool handlers, XP, маппинг БД (`rowToGame`) |
| `services/clients.ts` | Lazy-синглтоны Supabase и Anthropic клиентов |

### База данных (`supabase/`)

6 таблиц: `profiles`, `characters`, `custom_scenarios`, `games`, `scenario_likes`, `scenario_comments`.

`custom_scenarios` хранит и пользовательские, и пресетные (системные) сценарии. Пресетные имеют `user_id = NULL` и `status = 'public'`. Пользовательские создаются с `status = 'local'` и могут быть опубликованы (`status = 'public'`).

`scenario_likes` и `scenario_comments` обеспечивают социальные функции (лайки и комментарии к публичным сценариям).

Подробности в [database.md](database.md).

## Потоки данных

### Авторизация

1. Клиент вызывает `supabase.auth.signInWithPassword()`
2. Supabase возвращает JWT (`access_token`)
3. Каждый запрос к серверу содержит `Authorization: Bearer <token>`
4. Сервер валидирует через `supabase.auth.getUser(token)` с `service_role` ключом

### Игровой ход

```
Игрок пишет в чат    →  POST /api/ai/message  →  Claude отвечает от лица персонажа
Игрок жмёт ДЕЙСТВУЙ  →  POST /api/ai/report   →  Claude генерирует рапорт с tool-use
Рапорт отправляется   →  POST /api/games/:id/action  →  Обновляет players[].ready=true
Все готовы (хост)     →  POST /api/ai/resolve  →  GM описывает последствия с tool-use
Результат пишется в БД  →  Supabase Realtime  →  Все клиенты получают обновление
```

### Realtime-синхронизация

Клиент подписывается на `postgres_changes` для таблицы `games` (фильтр по `id`). Любое обновление строки игры триггерит коллбэк `handleGameUpdate`:

- Обновление фазы, хода, персонажей
- Добавление записи в GM-лог
- Смена готовности игроков

## Структура файлов

```
AI_Text_Game_Characters/
├── client/
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx                         # Корневой компонент, навигация
│       ├── main.tsx                        # Точка входа React
│       ├── components/
│       │   ├── auth/LoginScreen.tsx        # Вход / регистрация
│       │   ├── editor/
│       │   │   ├── CharacterEditor.tsx     # Создание / редактирование персонажа
│       │   │   └── ScenarioEditor.tsx      # Создание / редактирование сценария
│       │   ├── game/
│       │   │   ├── GameScreen.tsx          # Основной игровой экран
│       │   │   ├── GmLog.tsx              # Панель GM-нарратива
│       │   │   ├── CharacterChat.tsx      # Чат с персонажем + кнопка ДЕЙСТВУЙ
│       │   │   ├── CharacterSheet.tsx     # Лист персонажа (HP, навыки, инвентарь)
│       │   │   ├── SplitPane.tsx          # Разделитель left/right панелей
│       │   │   └── Timer.tsx              # Таймер хода
│       │   ├── lobby/
│       │   │   ├── LobbyScreen.tsx        # Главное меню, выбор режима
│       │   │   ├── CharacterCard.tsx      # Карточка персонажа
│       │   │   ├── ScenarioCard.tsx       # Карточка сценария
│       │   │   └── WaitingRoom.tsx        # Зал ожидания мультиплеера
│       │   └── ui/styles.ts               # Цвета, шрифты, общие стили
│       ├── hooks/
│       │   ├── useAuth.ts                 # Авторизация (Supabase Auth)
│       │   ├── useGame.ts                 # Игровая логика клиента
│       │   └── useRealtime.ts            # Подписка на Supabase Realtime
│       ├── services/
│       │   ├── api.ts                     # HTTP-клиент с JWT-токеном (refreshSession)
│       │   └── supabase.ts               # Инициализация Supabase клиента
│       └── types/index.ts                 # Типы (Scenario, ScenarioLike, ScenarioComment и др.)
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── start.sh                           # Скрипт запуска для Railway
│   └── src/
│       ├── index.ts                       # Express app, CORS (multi-origin), маршруты
│       ├── middleware/auth.ts             # JWT-верификация через supabase.auth.getUser()
│       ├── routes/
│       │   ├── ai.ts                      # /api/ai/* — AI-эндпоинты
│       │   └── games.ts                   # /api/games/* — управление играми
│       ├── services/
│       │   ├── claude.ts                  # Anthropic SDK wrapper
│       │   ├── gameLogic.ts              # Промпты, tools, XP, утилиты, rowToGame()
│       │   ├── clients.ts                # Lazy-синглтоны Supabase/Anthropic
│       │   ├── claude.test.ts            # Тесты Claude wrapper
│       │   └── gameLogic.test.ts         # Тесты игровой логики
│       └── types.ts                       # Серверные типы + Express расширение
├── supabase/migrations/
│   ├── 001_initial.sql                    # Основная схема БД
│   ├── 002_enable_realtime.sql            # Включение Realtime
│   └── 003_social_scenarios.sql           # Публикация, лайки, комментарии, пресеты
├── docs/                                  # Документация
├── vercel.json                            # Конфигурация деплоя Vercel
├── .env.example                           # Шаблон переменных окружения
└── .gitignore
```
