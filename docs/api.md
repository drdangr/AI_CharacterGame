# API Reference

Базовый URL: `http://localhost:3001`

Все эндпоинты (кроме `/health`) требуют заголовок `Authorization: Bearer <supabase_jwt>`.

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

Список открытых игр (фаза `planning`, есть свободные слоты).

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

Персонажи и сценарии редактируются напрямую из клиента через Supabase JS SDK с RLS-политиками:

| Операция | Таблица | RLS |
|----------|---------|-----|
| `charactersApi.list(userId)` | `characters` | `user_id = auth.uid()` |
| `charactersApi.save(char)` | `characters` | `user_id = auth.uid()` |
| `charactersApi.delete(id)` | `characters` | `user_id = auth.uid()` |
| `scenariosApi.list(userId)` | `custom_scenarios` | `user_id = auth.uid()` |
| `scenariosApi.save(sc)` | `custom_scenarios` | `user_id = auth.uid()` |
| `scenariosApi.delete(id)` | `custom_scenarios` | `user_id = auth.uid()` |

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
