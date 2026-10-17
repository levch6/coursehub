# CourseHub

Агрегатор онлайн-курсів: курси з Coursera, Udemy, Prometheus, EdEra та інших платформ в одному каталозі з нечітким пошуком, порівнянням і відстеженням цін.

## Структура

```
apps/api           NestJS: HTTP API + воркер черг (APP_ROLE=api | worker | all)
apps/scraper       NestJS: вузол скрапера — бере джоби `scrape`, віддає пачки курсів у `ingest`
apps/web           Next.js (App Router) + Tailwind
packages/contracts Спільні типи: черги ядра й скрапера (ScrapeJob, IngestBatch, RawCourse), API каталогу для web
fixtures/          Демо-дані: платформи, курси НБУ, курси у форматі RawCourse (сіди й FixtureAdapter)
infra/             Образ Elasticsearch з українським аналізатором, Caddyfile
docker-compose.yml PostgreSQL, Redis, Elasticsearch, Mailpit для локальної розробки
Dockerfile         Образи api, scraper і web (один рецепт, різні --target)
docker-compose.prod.yml     Основний сервер: Caddy, web, api, worker, PostgreSQL, Redis, Elasticsearch, бекап
docker-compose.scraper.yml  Сервер скрапера
.env.example, .env.production.example, .env.scraper.example  Змінні середовища для розробки й обох серверів
```

Скрапер спілкується з ядром лише через Redis (черги BullMQ) і не має доступу до PostgreSQL та Elasticsearch, тож його можна винести на окремий сервер. Поки такого сервера немає, він працює локально з `FixtureAdapter`, який читає курси з `fixtures/courses/<platform>.json`.

## Запуск

Потрібно: Node.js 22.18+, pnpm 9, Docker (виділити ≥ 4 ГБ RAM — Elasticsearch).

```bash
cp .env.example .env
pnpm install
pnpm infra:up      # PostgreSQL, Redis, Elasticsearch, Mailpit; чекає, поки всі стануть healthy
pnpm db:migrate    # схема бази (міграції TypeORM)
pnpm db:seed       # демо-дані: 5 платформ, 264 курси (повторний запуск не дублює їх і не скидає налаштувань джерел з адмінки)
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
pnpm sync coursera:errors edx        # два запуски (скрапер бере їх по черзі), перший з імітацією збоїв
```

Сценарії `FixtureAdapter` (імітують поведінку справжнього джерела):

| Сценарій     | Що відбувається                           | Очікуваний результат                           |
| ------------ | ----------------------------------------- | ---------------------------------------------- |
| `price-drop` | кожен третій платний курс дешевшає на 30% | `ok`, нові знімки в історії цін                |
| `errors`     | 40% сторінок курсів відповідають помилкою | `failed` (stop-loss > 30%), каталог не змінено |
| `empty`      | список курсів порожній                    | `failed`, каталог не змінено                   |
| `shrink`     | у списку лише 5% курсів                   | `failed`, каталог не змінено                   |

Курси, яких не бачили 3 успішні синки поспіль, приховуються як застарілі (не видаляються). Курс НБУ воркер оновлює щодня о 16:00 за Києвом і при старті. Після кожного успішного синку воркер оновлює документи платформи в пошуковому індексі.

Збій одного курсу (немає назви, невідомий код валюти, курс повторюється в списку) записується як помилка цього курсу і не зупиняє запуск; рішення про весь запуск ухвалює stop-loss. Синки за розкладом пропускаються, поки вузол скрапера офлайн (немає heartbeat), щоб у черзі не накопичувались повні сканування; ручний запуск ставиться в чергу. Якщо вузол упав посеред запуску, запуск закривається як `failed`, а не повторюється з половини.

## Пошук

`GET /api/search` (Elasticsearch): нечіткий пошук з виправленням помилок (`pyton` → Python, `програмуваня` → програмування), англійський і український морфологічні аналізатори, запити зі словами з різних полів (`python кпі`, `python coursera`), фільтри, сортування й лічильники фасетів для поточного запиту. Курси вимкнених в адмінці джерел у пошуку й лічильниках не показуються. `GET /api/search/suggest?q=` — підказки під час введення: курси, заклади, платформи. Якщо Elasticsearch недоступний або відповідає довше 1,5 с, пошук переходить на SQL (`degraded: true`), сайт продовжує працювати.

Повна перебудова індексу (`pnpm search:reindex`) заповнює новий індекс і перемикає на нього alias `courses`, тож пошук під час перебудови не зупиняється.

## Теми й дублікати

Категорії платформ («Data Science» на Coursera, «Development» на Udemy, «Програмування» на Prometheus…) зводяться до спільного дерева тем (`fixtures/categories.json`) через таблицю відповідностей (`fixtures/category-map.json`, у БД `platform_category_map`). Курс без жодної відомої категорії потрапляє в «Інше», а невідомі назви видно адміну (`GET /api/admin/categories/unmapped`). Фільтр за розділом включає його підрозділи; розділ разом із підрозділом звужує вибір до підрозділу.

Той самий курс на різних платформах (точний збіг нормалізованої назви й викладачів) не приховується: на сторінці курсу є блок «Цей курс є й на інших платформах», щоб порівняти умови.

## Акаунти

Реєстрація, вхід («Запамʼятати мене»), вихід, відновлення пароля листом (локально листи видно в Mailpit: http://localhost:8025), профіль із частотою сповіщень, обране з відстеженням ціни та порівняння до 4 курсів. Гість може шукати й порівнювати; вхід потрібен лише в момент дії «Стежити за ціною» (модальне вікно, після входу дія продовжується).

Сесія: access JWT (15 хв) і refresh JWT (30 днів з «Запамʼятати мене», інакше до закриття браузера, але не довше доби) в httpOnly-cookie з `SameSite=Lax`; кожне оновлення сесії видає нову пару токенів. Зміна чи скидання пароля завершує всі інші сесії: вони не можуть оновитися, а чинний access-токен доживає щонайбільше 15 хв. Паролі зберігаються лише як bcrypt-хеші (cost 12; до 72 байтів, тобто 36 кириличних символів), токен відновлення одноразовий, діє 1 годину й зберігається хешем. Обмеження: вхід і реєстрація — 10 спроб на хвилину з IP, зміна пароля — 5 на хвилину для акаунта.

## Історія цін і сповіщення

Знімок ціни зберігається, коли платформа змінює ціну (рух курсу НБУ сам по собі не рахується). На сторінці курсу й в обраному є графік історії цін з підказками й таблицею. Після кожного синку воркер перевіряє обране: якщо курс став дешевшим, ніж на момент додавання, і про цю ціну ще не повідомляли, створюється сповіщення. Лист надсилається одразу або в щоденному (9:00) / щотижневому (понеділок 9:00) дайджесті — за налаштуванням у профілі.

Перевірити локально: додайте курс Udemy в обране, виконайте `pnpm sync udemy:price-drop` і відкрийте Mailpit (http://localhost:8025).

## Адмінка

`/admin` — дашборд (курси, активні джерела, помилки за добу, останній успішний синк, стан вузла скрапера за heartbeat у Redis), джерела даних з розкладом (cron, київський час), лімітом курсів і кнопкою «Запустити зараз», журнал запусків з помилками окремих курсів, зіставлення незіставлених категорій. Розклад кожного активного джерела — job scheduler BullMQ, який запускає той самий синк, що й «Запустити зараз». Вимкнене джерело одразу зникає з каталогу й пошуку.

Адміністратором стає зареєстрований користувач: `pnpm user:admin <email>` (і повторний вхід).

## Деплой

Два стеки на двох серверах; між ними лише Redis через приватну мережу (Tailscale/WireGuard).

**Основний сервер** (Ubuntu 22.04+, 2 vCPU / 4 ГБ RAM: Elasticsearch займає ~1 ГБ), Docker з compose:

```bash
git clone <repo> coursehub && cd coursehub
cp .env.production.example .env      # домен, паролі, JWT-секрети, SMTP (як згенерувати — у файлі)
# Elasticsearch потребує більше memory map areas, ніж дає Ubuntu за замовчуванням
sudo sysctl -w vm.max_map_count=262144 && echo 'vm.max_map_count=262144' | sudo tee /etc/sysctl.d/99-elasticsearch.conf
docker compose -f docker-compose.prod.yml up -d --build
# демо-дані (за потреби) і пошуковий індекс:
docker compose -f docker-compose.prod.yml run --rm api node dist/database/seed.js
docker compose -f docker-compose.prod.yml run --rm api node dist/cli/search-reindex.js
docker compose -f docker-compose.prod.yml run --rm api node dist/cli/make-admin.js <email>
```

Паролі PostgreSQL і Redis підставляються в URL підключень як є, тому генеруйте їх через `openssl rand -hex 32` (у base64 трапляється `/`, і URL не розбирається); API і скрапер на старті перевіряють URL, а в production відмовляються стартувати зі слабкими чи однаковими JWT-секретами. `APP_URL` виводиться з `DOMAIN`.

Caddy сам отримує TLS-сертифікат для `DOMAIN` і додає HSTS та базові security-заголовки. Міграції застосовує одноразовий сервіс `migrate` перед стартом `api` і `worker`. Щоночі о 03:00 UTC `backup` робить `pg_dump` у `./backups` (зберігаються 7 днів; дамп спершу пишеться у `.tmp`, тож невдалий не затирає вдалий; збої видно в `docker compose -f docker-compose.prod.yml logs backup`). Бекапи лежать на тому ж диску, тож для справжнього сервера варто копіювати їх назовні. Логи контейнерів ротуються (3 × 10 МБ), памʼять кожного сервісу обмежена. Моніторинг доступності: `https://<домен>/health` (наприклад, UptimeRobot); `docker compose ps` показує стан healthcheck-ів api і web. Оновлення: `git pull && docker compose -f docker-compose.prod.yml up -d --build`; збірка образів займає 1–2 ГБ памʼяті, тож на сервері з 4 ГБ потрібен swap на 2–4 ГБ.

**Сервер скрапера**: `cp .env.scraper.example .env` (у `REDIS_URL` — пароль Redis і приватна IP основного сервера), потім `docker compose -f docker-compose.scraper.yml up -d --build`. На основному сервері `REDIS_PUBLISH` має вказувати на приватну IP (не на публічний інтерфейс).

## Команди

```bash
pnpm lint          # oxlint (api, scraper, contracts), eslint (web)
pnpm typecheck
pnpm test          # unit-тести (vitest: api, scraper, web)
pnpm test:integration  # інтеграційні тести на PostgreSQL (база coursehub_test), Elasticsearch (alias courses-test) і Redis, зокрема HTTP-тести всього API
pnpm build
pnpm format        # prettier
pnpm infra:down    # зупинити контейнери (дані лишаються у volumes)

pnpm db:revert                                        # відкотити останню міграцію
pnpm db:check                                         # сутності й міграції збігаються (після pnpm build)
pnpm --filter @coursehub/api db:generate src/database/migrations/<Name>  # міграція зі змін у сутностях
pnpm --filter @coursehub/api fixtures:generate        # перегенерувати демо-курси
```

CI (GitHub Actions) запускає format:check, lint, typecheck, test, test:integration (PostgreSQL і Redis у service-контейнерах, Elasticsearch з українським аналізатором збирається з `infra/elasticsearch`), build, перевірку міграцій (`db:check`) і збирання трьох Docker-образів на кожен push у `main` та на pull request.
