# Деплой

Клиент деплоится на **Vercel**, сервер на **Railway**. Оба подключены к одному GitHub-репозиторию и одному Supabase-проекту.

```
┌──────────────┐         ┌───────────────┐         ┌───────────┐
│   Vercel     │  HTTP   │   Railway     │  SDK    │  Claude   │
│  React/Vite  │ ──────► │  Express/Node │ ──────► │  Sonnet 4 │
│  (статика)   │         │  (процесс)    │         │           │
└──────┬───────┘         └──────┬────────┘         └───────────┘
       │                        │
       │  Supabase JS           │  Supabase JS (service_role)
       ▼                        ▼
┌─────────────────────────────────────────┐
│             Supabase                     │
│   Auth + Postgres + Realtime             │
└─────────────────────────────────────────┘
```

## Предварительные требования

- GitHub-репозиторий с актуальным кодом
- Аккаунт [Vercel](https://vercel.com) (Hobby план — бесплатно)
- Аккаунт [Railway](https://railway.app) (Trial — $5 кредитов/мес бесплатно)
- Настроенный проект Supabase (см. [setup.md](setup.md))

## Шаг 1: Railway (сервер)

Railway нужен для сервера, потому что Claude API отвечает до 30 секунд, а Vercel Serverless Functions на бесплатном плане имеют таймаут 10 секунд.

### Настройка

1. Зайти на [railway.app](https://railway.app), авторизоваться через GitHub
2. **New Project** → **Deploy from GitHub Repo** → выбрать репозиторий
3. Открыть настройки сервиса:
   - **Root Directory**: `server`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`

### Переменные окружения

В разделе **Variables** добавить:

| Переменная | Значение |
|------------|----------|
| `ANTHROPIC_API_KEY` | `sk-ant-api03-...` |
| `SUPABASE_URL` | `https://xxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` (service role key) |
| `CLIENT_URL` | `https://your-app.vercel.app` (заполнить после шага 2) |

`PORT` устанавливается Railway автоматически — указывать не нужно.

### Домен

**Settings** → **Networking** → **Generate Domain** → скопировать URL (например `https://xxx.up.railway.app`).

Проверить: `https://xxx.up.railway.app/health` должен вернуть `{"status":"ok"}`.

## Шаг 2: Vercel (клиент)

### Настройка

1. Зайти на [vercel.com](https://vercel.com) → **Add New Project** → **Import Git Repository**
2. Выбрать репозиторий
3. Настройки проекта:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: оставить по умолчанию (`npm run build`)
   - **Output Directory**: оставить по умолчанию (`dist`)

### Переменные окружения

| Переменная | Значение |
|------------|----------|
| `VITE_SUPABASE_URL` | `https://xxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | `eyJ...` (anon/public key) |
| `VITE_API_URL` | `https://xxx.up.railway.app` (URL из шага 1) |

4. Нажать **Deploy**

## Шаг 3: Связка

После получения Vercel URL (например `https://ai-text-quest.vercel.app`):

1. Вернуться в Railway → **Variables**
2. Обновить `CLIENT_URL` = `https://ai-text-quest.vercel.app`
3. Railway автоматически передеплоит с новым CORS origin

Для поддержки нескольких origins (prod + localhost для dev) можно указать через запятую:

```
CLIENT_URL=https://ai-text-quest.vercel.app,http://localhost:5173
```

## Шаг 4: Supabase

Убедиться, что в **Authentication → URL Configuration**:

- **Site URL** = `https://ai-text-quest.vercel.app`
- **Redirect URLs** включает `https://ai-text-quest.vercel.app/**`

## Проверка

1. Открыть Vercel URL в браузере
2. Зарегистрироваться / войти
3. Создать персонажа и сценарий
4. Запустить соло-игру — должен прийти ответ от GM

## Обновление

При пуше в `main`:
- Vercel автоматически пересобирает клиент
- Railway автоматически пересобирает сервер

## Типичные проблемы

| Проблема | Решение |
|----------|---------|
| CORS ошибки | Проверить `CLIENT_URL` в Railway — должен совпадать с Vercel URL |
| `Невалидный токен` | Проверить что `SUPABASE_URL` в Railway совпадает с `VITE_SUPABASE_URL` в Vercel |
| Таймаут при генерации | На Railway нет лимита — проверить что `ANTHROPIC_API_KEY` действителен |
| Пустая страница на Vercel | Проверить что Root Directory = `client`, Framework = `Vite` |
| `Cannot find module` на Railway | Проверить Build Command: `npm install && npm run build` |
