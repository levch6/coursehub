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
pnpm dev           # contracts (watch), api + worker, scraper, web
```

| Що                       | Адреса                            |
| ------------------------ | --------------------------------- |
| Сайт                     | http://localhost:3000             |
| API каталогу             | http://localhost:4000/api/courses |
| API, стан залежностей    | http://localhost:4000/health      |
| Mailpit (локальна пошта) | http://localhost:8025             |
| Elasticsearch            | http://localhost:9200             |

Перевірка зв'язку ядро ↔ скрапер (при запущеному `pnpm dev`):

```bash
pnpm smoke:queue             # джерело prometheus з fixtures/courses
pnpm smoke:queue unknown     # завершиться помилкою: такого джерела немає
```

## Команди

```bash
pnpm lint          # oxlint (api, scraper, contracts), eslint (web)
pnpm typecheck
pnpm test          # vitest
pnpm build
pnpm format        # prettier
pnpm infra:down    # зупинити контейнери (дані лишаються у volumes)

pnpm db:revert                                        # відкотити останню міграцію
pnpm --filter @coursehub/api db:generate src/database/migrations/<Name>  # міграція зі змін у сутностях
pnpm --filter @coursehub/api fixtures:generate        # перегенерувати демо-курси
```

CI (GitHub Actions) запускає format:check, lint, typecheck, test і build на кожен push у `main` та на pull request.
