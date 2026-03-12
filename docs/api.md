# API Reference

Базовый URL:
- Локально: `http://localhost:3001`
- Продакшен: `https://aicharactergame-production.up.railway.app`

Все эндпоинты (кроме `/health`) требуют заголовок `Authorization: Bearer <supabase_jwt>`.

Клиент получает токен через `supabase.auth.refreshSession()` + `getSession()` для гарантии свежести.

## Healthcheck

```
GET /health
```

Ответ: `{ "status": "ok", "model": "claude-sonnet-4-20250514" }`

---

## AI эндпоинты (`/api/ai/*`)

### POST /api/ai/intro

Генерирует вводное сообщение GM. Переводит игру из фазы `intro` в `planning`.

**Доступ**: только хост.

**Тело запроса**:
```json
{ "gameId": "ABC123" }
```

**Ответ**:
```json
{
  "gmLog": [{ "turn": 0, "text": "Текст вступления GM..." }],
  "phase": "planning",
  "turnStartedAt": 1710000000000
}
```

---

### POST /api/ai/message

Персонаж отвечает игроку в чате. Stateless — не сохраняет в БД.

**Тело запроса**:
```json
{
  "gameId": "ABC123",
  "characterId": "uuid",
  "history": [
    { "role": "assistant", "content": "Привет, я Сухой Джек..." },
    { "role": "user", "content": "Что видишь вокруг?" }
  ],
  "lastGmText": "Текст последнего сообщения GM"
}
```

**Ответ**:
```json
{ "reply": "Вижу пыльную дорогу..." }
```

---

### POST /api/ai/report

Генерирует рапорт персонажа для GM. Использует CHAR_TOOLS (tool-use до 8 раундов).

**Тело запроса**:
```json
{
  "gameId": "ABC123",
  "characterId": "uuid",
  "chatHistory": [
    { "r": "u", "t": "Давай осмотрим банк" },
    { "r": "a", "t": "Хорошая идея, пойду с чёрного хода" }
  ],
  "lastGmText": "Текст последнего сообщения GM"
}
```

**Ответ**:
```json
{
  "report": "Подкрадываюсь к чёрному ходу банка...",
  "inventory": [
    { "name": "Кольт 1873", "qty": 1, "status": "ready", "notes": "6 патронов" }
  ]
}
```

---

### POST /api/ai/resolve

GM резолюция хода. Использует GM_TOOLS (tool-use до 8 раундов). Optimistic lock: переводит в `resolving` атомарно.

**Доступ**: только хост.

**Тело запроса**:
```json
{ "gameId": "ABC123" }
```

**Ответ**:
```json
{
  "game": { "...полный объект Game..." }
}
```

При окончании игры (`=== КОНЕЦ ИГРЫ ===` в ответе GM) фаза переходит в `ended`, сессия удаляется через 10 сек.

---

## Game эндпоинты (`/api/games/*`)

### POST /api/games

Создать новую игру.

**Тело запроса**:
```json
{
  "scenario": { "...объект Scenario..." },
  "characterId": "uuid",
  "maxSlots": 2,
  "turnDuration": 180
}
```

**Ответ**:
```json
{ "game": { "...объект Game..." } }
```

---

### GET /api/games/open

Список открытых игр (фаза `planning`, есть свободные слоты). На практике для мультиплеера игроки чаще присоединяются по 6-символьному коду через `/join`.

**Ответ**:
```json
{
  "games": [
    {
      "id": "ABC123",
      "scenario": { "emoji": "🤠", "title": "Золото Дикого Запада" },
      "players": [...],
      "max_slots": 2,
      "settings": { "turnDuration": 180 }
    }
  ]
}
```

---

### POST /api/games/:id/join

Присоединиться к игре по коду.

**Тело запроса**:
```json
{ "characterId": "uuid" }
```

**Ответ**:
```json
{ "game": { "...объект Game..." } }
```

---

### POST /api/games/:id/action

Отправить рапорт. Помечает игрока как `ready`.

**Тело запроса**:
```json
{
  "report": "Подкрадываюсь к банку...",
  "inventory": [{ "name": "Кольт", "qty": 1, "status": "ready", "notes": "" }]
}
```

**Ответ**:
```json
{
  "game": { "...объект Game..." },
  "allReady": true
}
```

---

### POST /api/games/:id/start

Хост подтверждает запуск из зала ожидания.

**Доступ**: только хост.

**Ответ**:
```json
{ "game": { "..." }, "message": "Игра готова к запуску." }
```

---

### POST /api/games/:id/recover

Сброс зависшей фазы `resolving` обратно в `planning`.

**Доступ**: только хост.

**Ответ**:
```json
{ "game": { "..." }, "message": "Игра восстановлена в фазу планирования" }
```

---

## Клиентские CRUD-операции (через Supabase RLS)

Персонажи, сценарии, лайки и комментарии редактируются напрямую из клиента через Supabase JS SDK с RLS-политиками.

### Персонажи

| Операция | Таблица | RLS |
|----------|---------|-----|
| `charactersApi.list(userId)` | `characters` | `user_id = auth.uid()` |
| `charactersApi.save(char)` | `characters` | `user_id = auth.uid()` |
| `charactersApi.delete(id)` | `characters` | `user_id = auth.uid()` |

### Сценарии

| Операция | Таблица | RLS |
|----------|---------|-----|
| `scenariosApi.listMy(userId)` | `custom_scenarios` | `user_id = auth.uid()` |
| `scenariosApi.listPublic(currentUserId)` | `custom_scenarios` | `status = 'public'` |
| `scenariosApi.save(sc)` | `custom_scenarios` | `user_id = auth.uid()` (insert/update) |
| `scenariosApi.delete(id)` | `custom_scenarios` | `user_id = auth.uid()` |
| `scenariosApi.toggleStatus(id, status)` | `custom_scenarios` | `user_id = auth.uid()` |

`listMy` возвращает все сценарии пользователя (local + public) с join на `profiles`, `scenario_likes`, `scenario_comments`.

`listPublic` возвращает все публичные сценарии (включая системные пресеты с `user_id = NULL`) с именем автора, количеством лайков/комментариев и флагом `likedByMe`.

### Лайки

| Операция | Таблица | RLS |
|----------|---------|-----|
| `scenariosApi.like(scenarioId, userId)` | `scenario_likes` | `user_id = auth.uid()` |
| `scenariosApi.unlike(scenarioId, userId)` | `scenario_likes` | `user_id = auth.uid()` |
| `scenariosApi.getLikes(scenarioId)` | `scenario_likes` + `profiles` | SELECT: все |

### Комментарии

| Операция | Таблица | RLS |
|----------|---------|-----|
| `scenariosApi.addComment(scenarioId, userId, text)` | `scenario_comments` | `user_id = auth.uid()` |
| `scenariosApi.deleteComment(commentId)` | `scenario_comments` | `user_id = auth.uid()` |
| `scenariosApi.getComments(scenarioId)` | `scenario_comments` + `profiles` | SELECT: все |

### Серверные RPC

| Функция | Описание |
|---------|----------|
| `increment_play_count(sc_id)` | Инкрементирует `play_count` сценария. Вызывается сервером при `phase = 'ended'`. |

---

## Tool-use в Claude

### CHAR_TOOLS (персонаж)

| Инструмент | Описание |
|-----------|----------|
| `read_inventory` | Прочитать инвентарь и характеристики |
| `update_item` | Обновить статус/количество/заметки предмета |

### GM_TOOLS (мастер)

| Инструмент | Описание |
|-----------|----------|
| `read_all_inventories` | Прочитать инвентари всех персонажей |
| `update_character_item` | Обновить предмет у конкретного персонажа |
| `add_character_item` | Добавить новый предмет персонажу |
