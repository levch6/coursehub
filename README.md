# CourseHub

Агрегатор онлайн-курсів: курси з Coursera, Udemy, Prometheus, EdEra та інших платформ в одному каталозі з нечітким пошуком, порівнянням і відстеженням цін.

## Структура

```
apps/api           NestJS: HTTP API + воркер черг (APP_ROLE=api | worker | all)
apps/scraper       NestJS: вузол скрапера — бере джоби `scrape`, віддає пачки курсів у `ingest`
apps/web           Next.js (App Router) + Tailwind
packages/contracts Спільні типи: черги ядра й скрапера (ScrapeJob, IngestBatch, RawCourse), API каталогу для web
fixtures/          Демо-дані: платформи, курси НБУ, курси у форматі RawCourse (сіди й FixtureAdapter)
infra/             Образ Elasticsearch з українським аналізатором
docker-compose.yml PostgreSQL, Redis, Elasticsearch, Mailpit для локальної розробки
```

Скрапер спілкується з ядром лише через Redis (черги BullMQ) і не має доступу до PostgreSQL та Elasticsearch, тож його можна винести на окремий сервер. Поки такого сервера немає, він працює локально з `FixtureAdapter`, який читає курси з `fixtures/courses/<platform>.json`.

## Запуск

Потрібно: Node.js 22.18+, pnpm 9, Docker (виділити ≥ 4 ГБ RAM — Elasticsearch).

```bash
cp .env.example .env
pnpm install
pnpm infra:up      # PostgreSQL, Redis, Elasticsearch, Mailpit; чекає, поки всі стануть healthy
pnpm db:migrate    # схема бази (міграції TypeORM)
pnpm db:seed       # демо-дані: 5 платформ, 264 курси (повторний запуск оновлює, а не дублює)
pnpm search:reindex  # пошуковий індекс з бази (воркер також будує його сам, якщо індексу немає)
pnpm dev           # contracts (watch), api + worker, scraper, web
```

| Що                       | Адреса                            |
| ------------------------ | --------------------------------- |
| Сайт                     | http://localhost:3000             |
| API каталогу             | http://localhost:4000/api/courses |
| API, стан залежностей    | http://localhost:4000/health      |
| Mailpit (локальна пошта) | http://localhost:8025             |
| Elasticsearch            | http://localhost:9200             |

## Синхронізація

Запуск синку (при запущеному `pnpm dev`): ядро ставить джобу в чергу `scrape`, скрапер віддає курси пачками в `ingest`, воркер ядра нормалізує їх у проміжну таблицю й записує в каталог лише після успішного завершення всього запуску.

```bash
pnpm sync prometheus                 # синк однієї платформи
pnpm sync coursera:errors edx        # два запуски паралельно, перший з імітацією збоїв
```

Сценарії `FixtureAdapter` (імітують поведінку справжнього джерела):

| Сценарій     | Що відбувається                           | Очікуваний результат                           |
| ------------ | ----------------------------------------- | ---------------------------------------------- |
| `price-drop` | кожен третій платний курс дешевшає на 30% | `ok`, нові знімки в історії цін                |
| `errors`     | 40% сторінок курсів відповідають помилкою | `failed` (stop-loss > 30%), каталог не змінено |
| `empty`      | список курсів порожній                    | `failed`, каталог не змінено                   |
| `shrink`     | у списку лише 5% курсів                   | `failed`, каталог не змінено                   |

Курси, яких не бачили 3 успішні синки поспіль, приховуються як застарілі (не видаляються). Курс НБУ воркер оновлює щодня о 16:00 за Києвом і при старті. Після кожного успішного синку воркер оновлює документи платформи в пошуковому індексі.

## Пошук

`GET /api/search` (Elasticsearch): нечіткий пошук з виправленням помилок (`pyton` → Python, `програмуваня` → програмування), англійський і український морфологічні аналізатори, фільтри, сортування й лічильники фасетів для поточного запиту. `GET /api/search/suggest?q=` — підказки під час введення: курси, заклади, платформи. Якщо Elasticsearch недоступний, пошук переходить на SQL (`degraded: true`), сайт продовжує працювати.

Повна перебудова індексу (`pnpm search:reindex`) заповнює новий індекс і перемикає на нього alias `courses`, тож пошук під час перебудови не зупиняється.

## Теми й дублікати

Категорії платформ («Data Science» на Coursera, «Development» на Udemy, «Програмування» на Prometheus…) зводяться до спільного дерева тем (`fixtures/categories.json`) через таблицю відповідностей (`fixtures/category-map.json`, у БД `platform_category_map`). Курс без жодної відомої категорії потрапляє в «Інше», а невідомі назви видно адміну (`GET /api/admin/categories/unmapped`). Фільтр за розділом включає його підрозділи; розділ разом із підрозділом звужує вибір до підрозділу.

Той самий курс на різних платформах (точний збіг нормалізованої назви й викладачів) не приховується: на сторінці курсу є блок «Цей курс є й на інших платформах», щоб порівняти умови.

## Акаунти

Реєстрація, вхід («Запам'ятати мене»), вихід, відновлення пароля листом (локально листи видно в Mailpit: http://localhost:8025), профіль із частотою сповіщень, обране з відстеженням ціни та порівняння до 4 курсів. Гість може шукати й порівнювати; вхід потрібен лише в момент дії «Стежити за ціною» (модальне вікно, після входу дія продовжується).

Сесія: access JWT (15 хв) і refresh JWT (30 днів з «Запам'ятати мене», інакше до закриття браузера) в httpOnly-cookie з `SameSite=Lax`; refresh ротується, зміна чи скидання пароля завершує всі інші сесії. Паролі зберігаються лише як bcrypt-хеші (cost 12), токен відновлення одноразовий, діє 1 годину й зберігається хешем. Спроби входу обмежені (10 на хвилину з IP).

## Історія цін і сповіщення

Знімок ціни зберігається, коли платформа змінює ціну (рух курсу НБУ сам по собі не рахується). На сторінці курсу й в обраному є графік історії цін з підказками й таблицею. Після кожного синку воркер перевіряє обране: якщо курс став дешевшим, ніж на момент додавання, і про цю ціну ще не повідомляли, створюється сповіщення. Лист надсилається одразу або в щоденному (9:00) / щотижневому (понеділок 9:00) дайджесті — за налаштуванням у профілі.

Перевірити локально: додайте курс Udemy в обране, виконайте `pnpm sync udemy:price-drop` і відкрийте Mailpit (http://localhost:8025).

## Адмінка

`/admin` — дашборд (курси, активні джерела, помилки за добу, останній успішний синк, стан вузла скрапера за heartbeat у Redis), джерела даних з розкладом (cron, київський час), лімітом курсів і кнопкою «Run Now», журнал запусків з помилками окремих курсів, зіставлення немапнутих категорій. Розклад кожного активного джерела — job scheduler BullMQ, який запускає той самий синк, що й «Run Now».

Адміністратором стає зареєстрований користувач: `pnpm user:admin <email>` (і повторний вхід).

## Деплой

Два стеки на двох серверах; між ними лише Redis через приватну мережу (Tailscale/WireGuard).

**Основний сервер** (Ubuntu 22.04+, 2 vCPU / 4 ГБ RAM: Elasticsearch займає ~1 ГБ), Docker з compose:

```bash
git clone <repo> coursehub && cd coursehub
cp .env.production.example .env      # домен, паролі, JWT-секрети (openssl rand -base64 48), SMTP
docker compose -f docker-compose.prod.yml up -d --build
# демо-дані (за потреби) і пошуковий індекс:
docker compose -f docker-compose.prod.yml run --rm api node dist/database/seed.js
docker compose -f docker-compose.prod.yml run --rm api node dist/cli/search-reindex.js
docker compose -f docker-compose.prod.yml run --rm api node dist/cli/make-admin.js <email>
```

Caddy сам отримує TLS-сертифікат для `DOMAIN`. Міграції застосовує одноразовий сервіс `migrate` перед стартом `api` і `worker`. Щоночі `backup` робить `pg_dump` у `./backups` (зберігаються 7 днів). Моніторинг доступності: `https://<домен>/health` (наприклад, UptimeRobot). Оновлення: `git pull && docker compose -f docker-compose.prod.yml up -d --build`.

**Сервер скрапера**: `REDIS_URL=redis://:<REDIS_PASSWORD>@<приватна IP основного сервера>:6379 docker compose -f docker-compose.scraper.yml up -d --build`. На основному сервері `REDIS_PUBLISH` має вказувати на приватну IP (не на публічний інтерфейс).

## Команди

```bash
pnpm lint          # oxlint (api, scraper, contracts), eslint (web)
pnpm typecheck
pnpm test          # unit-тести (vitest)
pnpm test:integration  # інтеграційні тести на PostgreSQL (база coursehub_test) і Elasticsearch (alias courses-test)
pnpm build
pnpm format        # prettier
pnpm infra:down    # зупинити контейнери (дані лишаються у volumes)

pnpm db:revert                                        # відкотити останню міграцію
pnpm --filter @coursehub/api db:generate src/database/migrations/<Name>  # міграція зі змін у сутностях
pnpm --filter @coursehub/api fixtures:generate        # перегенерувати демо-курси
```

CI (GitHub Actions) запускає format:check, lint, typecheck, test, test:integration (PostgreSQL у service-контейнері, Elasticsearch з українським аналізатором збирається з `infra/elasticsearch`) і build на кожен push у `main` та на pull request.
