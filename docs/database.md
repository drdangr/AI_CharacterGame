# База данных

Supabase Postgres. Схема определена в `supabase/migrations/001_initial.sql`.

## Таблицы

### profiles

Автоматически создаётся триггером при регистрации пользователя.

| Колонка | Тип | Описание |
|---------|-----|----------|
| `id` | UUID (PK) | FK → `auth.users(id)` |
| `display_name` | TEXT | Имя игрока |
| `created_at` | TIMESTAMPTZ | Дата создания |

Триггер `on_auth_user_created` вызывает функцию `handle_new_user()` — берёт `display_name` из метаданных регистрации или первую часть email.

### characters

Персонажи с постоянным прогрессом.

| Колонка | Тип | Описание |
|---------|-----|----------|
| `id` | UUID (PK) | Автогенерация |
| `user_id` | UUID | FK → `auth.users(id)` |
| `name` | TEXT | Имя персонажа |
| `description` | TEXT | Описание / предыстория |
| `hp` | INT | Текущее здоровье (100) |
| `max_hp` | INT | Максимальное здоровье (100) |
| `level` | INT | Уровень (1) |
| `xp` | INT | Опыт (0) |
| `skills` | JSONB | `{"скрытность":1,"бой":1,"убеждение":1,"ловкость":1,"смекалка":1}` |
| `inventory` | JSONB | Массив предметов |
| `created_at` | TIMESTAMPTZ | — |
| `updated_at` | TIMESTAMPTZ | Автообновление триггером |

### custom_scenarios

Пользовательские сценарии.

| Колонка | Тип | Описание |
|---------|-----|----------|
| `id` | UUID (PK) | Автогенерация |
| `user_id` | UUID | FK → `auth.users(id)` |
| `title` | TEXT | Название |
| `genre` | TEXT | Жанр (по умолчанию «Приключение») |
| `setting` | TEXT | Описание мира |
| `task` | TEXT | Задача игроков |
| `start_items` | JSONB | Стартовые предметы |
| `emoji` | TEXT | Эмодзи карточки |
| `color` | TEXT | Цвет карточки (#hex) |
| `created_at` | TIMESTAMPTZ | — |

### games

Активные игровые сессии. Удаляются через 10 сек после завершения.

| Колонка | Тип | Описание |
|---------|-----|----------|
| `id` | TEXT (PK) | 6-символьный код (например `AB3X7K`) |
| `host_id` | UUID | FK → `auth.users(id)`, создатель игры |
| `scenario` | JSONB | Снапшот сценария |
| `phase` | TEXT | `intro` / `planning` / `resolving` / `ended` |
| `turn` | INT | Номер хода (0 = intro) |
| `max_slots` | INT | Макс. игроков (1–5) |
| `players` | JSONB | Массив `[{userId, displayName, characterId, ready, action}]` |
| `gm_log` | JSONB | Массив `[{turn, text}]` |
| `world_state` | TEXT | Блок `[СОСТОЯНИЕ:]` из последнего хода GM |
| `characters` | JSONB | `{userId: CharacterSnapshot}` |
| `settings` | JSONB | `{turnDuration: 180}` |
| `turn_started_at` | BIGINT | `Date.now()` timestamp начала хода |
| `created_at` | TIMESTAMPTZ | — |
| `updated_at` | TIMESTAMPTZ | Автообновление триггером |

`REPLICA IDENTITY FULL` включён для Supabase Realtime.

## RLS-политики

### characters

- `characters_owner_all` — пользователь CRUD только своих персонажей (`auth.uid() = user_id`)

### custom_scenarios

- `scenarios_owner_all` — пользователь CRUD только своих сценариев (`auth.uid() = user_id`)

### games

| Политика | Тип | Условие |
|----------|-----|---------|
| `games_host_all` | ALL | `auth.uid() = host_id` |
| `games_read_open` | SELECT | `phase = 'planning'` и есть свободные слоты |
| `games_player_read` | SELECT | userId в массиве `players` |
| `games_player_update` | UPDATE | userId в массиве `players` |

Детальный контроль записи выполняется на сервере (service_role ключ обходит RLS).

## Индексы

| Индекс | Таблица | Назначение |
|--------|---------|------------|
| `idx_games_phase` | `games` | Ускоряет поиск открытых игр (partial: `phase = 'planning'`) |
| `idx_games_players` | `games` | GIN-индекс на JSONB `players` для поиска по userId |
| `idx_characters_user_id` | `characters` | Ускоряет запрос персонажей пользователя |

## Маппинг snake_case → camelCase

Supabase возвращает snake_case. Маппинг выполняется функцией `rowToGame()` в `server/src/services/gameLogic.ts`:

```
host_id       → hostId
max_slots     → maxSlots
gm_log        → gmLog
world_state   → worldState
turn_started_at → turnStartedAt
```

На клиенте аналогичный маппинг в `useRealtime.ts` и `api.ts`.

## Триггеры

| Триггер | Таблица | Действие |
|---------|---------|----------|
| `on_auth_user_created` | `auth.users` | Создаёт запись в `profiles` |
| `set_characters_updated_at` | `characters` | Обновляет `updated_at` |
| `set_games_updated_at` | `games` | Обновляет `updated_at` |
