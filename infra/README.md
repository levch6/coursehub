# Інфраструктура

| Папка                      | Що там                                                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `monitoring/`              | Налаштування Prometheus, Loki, Alloy і Grafana, дашборди (для `compose.monitoring.yaml`)                                                                                                                                             |
| `caddy/`, `elasticsearch/` | Конфіг Caddy і образ Elasticsearch з українським аналізатором (для compose-файлів у корені)                                                                                                                                          |
| `redis/`                   | Права скрапера в Redis ядра (`scraper.acl`)                                                                                                                                                                                          |
| `postgres/`                | Окрема роль бази для сайту, перенос даних на нову мажорну версію PostgreSQL (`upgrade.sh`) і контрольні суми таблиць для звірки                                                                                                      |
| `tofu/`                    | [OpenTofu](https://opentofu.org): ресурси Google Cloud — мережа VPC, firewall, статичні IP, обидві VM, щоденні знімки дисків, перевірка доступності сайту з листом власнику (`monitoring.tf`), закритий реєстр образів (`images.tf`) |
| `ansible/`                 | [Ansible](https://docs.ansible.com): система всередині VM (оновлення, swap, параметри ядра, SSH, Docker) і застосунок (код, `.env`, `docker compose`)                                                                                |

Зміни на серверах і в хмарі робляться лише через цей код: так сервер можна підняти з нуля, а кожна зміна видна в історії.

## Що потрібно локально

- OpenTofu 1.13, Ansible (ansible-core 2.22), ansible-lint, trivy, Google Cloud CLI: `brew install opentofu ansible ansible-lint trivy && brew install --cask gcloud-cli`.
- SSH-аліаси серверів у `~/.ssh/config` (`coursehub-scraper`, `coursehub-core`): адреса, користувач і ключ живуть там, а не в репозиторії.

## Локальні файли (не в git)

| Файл                        | Звідки                                     | Що в ньому                                                                                                                         |
| --------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `tofu/terraform.tfvars`     | `terraform.tfvars.example`                 | ID проєкту, шляхи до публічних ключів SSH, адреси для SSH, чи створювати основний сервер, домен і адреса для сповіщень моніторингу |
| `tofu/backend.hcl`          | `backend.hcl.example`                      | Бакет GCS зі станом OpenTofu                                                                                                       |
| `ansible/secrets/vault.yml` | `vault.example.yml`                        | Секрети production, зашифровані Ansible Vault                                                                                      |
| пароль Vault                | Keychain macOS (`coursehub-ansible-vault`) | Його читає `ansible/vault-pass.sh`                                                                                                 |

## OpenTofu

```bash
gcloud auth application-default login             # один раз: OpenTofu діє від імені вашого акаунта
cd infra/tofu
tofu init -backend-config=backend.hcl
tofu plan -out=tfplan                             # що буде створено чи змінено; нічого не змінює
tofu apply tfplan                                 # застосовує саме переглянутий план
```

Бакет для стану створюється один раз до першого `init`:

```bash
gcloud storage buckets create gs://<bucket> --location=europe-central2 \
  --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets update gs://<bucket> --versioning
```

Основного сервера немає, доки `core_enabled = false`; `core_running` і `scraper_running` вмикають і зупиняють сервери, не чіпаючи диски й адреси. VM захищені від видалення (`deletion_protection`), статичні IP — від `tofu destroy` (`prevent_destroy`).

## Ansible

```bash
cd infra/ansible
ansible-galaxy collection install -r requirements.yml -p .collections --no-deps
ansible-playbook site.yml --limit scraper --check --diff   # що зміниться, без змін
ansible-playbook site.yml --limit scraper                  # застосувати
```

Повторний запуск безпечний: змінюється лише те, що відрізняється від описаного.

| Роль                   | Що робить                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base`                 | Оновлення й автоматичні оновлення безпеки, Docker теж (перезавантаження о 04:30 UTC), swap, параметри ядра, системний журнал (1 ГБ, 13 днів, файл на день) як єдиний лог, без rsyslog; посилений SSH (тунель лише до Grafana), без користувача `ubuntu` з образу, заборонені модулі ядра; `-e base_reboot_if_required=true` перезавантажує одразу, якщо потрібно |
| `docker`               | Docker Engine і compose з офіційного репозиторію, ліміт логів контейнерів                                                                                                                                                                                                                                                                                        |
| `coursehub_code`       | Окремий deploy key кожного сервера (лише читання, реєструється в GitHub через `gh`), ключі хоста GitHub з `api.github.com/meta`, код у `/opt/coursehub`                                                                                                                                                                                                          |
| `coursehub_images`     | Образи, які CI зібрав із цього коду: рахує їхні назви, завантажує ті, яких на сервері ще немає; після запуску контейнерів прибирає кеш збірок і образи без контейнерів                                                                                                                                                                                           |
| `coursehub_core`       | `.env` з Vault (адреса сайту — `coursehub_domain` з Vault або, без нього, зовнішня IP), `docker compose -f compose.prod.yaml up --wait`; база країн DB-IP для вибору мови; перенос на нову мажорну версію PostgreSQL лише з `-e coursehub_core_postgres_upgrade=true`                                                                                            |
| `coursehub_monitoring` | Prometheus, Loki, Alloy і Grafana поруч із основним стеком (`docker compose -f compose.monitoring.yaml up`), сервіс systemd, що вимірює контейнери; окремий тег `monitoring`                                                                                                                                                                                     |
| `coursehub_scraper`    | `.env` з адресою Redis основного сервера в приватній мережі; перед стартом питає ядро, чи не йде запуск скрапера, і тоді зупиняється (`-e coursehub_scraper_allow_running=true` — деплоїти все одно); `docker compose -f compose.scraper.yaml up`                                                                                                                |

```bash
ansible-playbook site.yml --limit core --tags code,app           # лише код і застосунок
ansible-playbook jobs.yml --tags seed,reindex                     # разові дії: демо-дані, пошуковий індекс
ansible-playbook jobs.yml --tags admin -e coursehub_admin_email=<email>
ansible-playbook jobs.yml --tags restore-test                     # чи відновлюється найновіший дамп бази
ansible-playbook jobs.yml --tags translate                        # машинний переклад зараз
ansible-playbook jobs.yml --tags drop-old-postgres                # дані попередньої версії PostgreSQL після переносу
```

Разові дії винесено в `jobs.yml`: у ролі тег `app` вибрав би їх разом з усією роллю.

### Образи

CI на `main` збирає `api`, `scraper`, `web` і `elasticsearch` та кладе їх у закритий Artifact Registry (`tofu/images.tf`), деплой їх лише завантажує. Назва образу — хеш файлів, з яких його зібрано (`scripts/image-tags.sh`): та сама назва в CI і на сервері, нічого зайвого не збирається й не перезапускається.

- **Закритий, бо** Next.js кладе в кожну збірку сайту власні ключі режиму попереднього перегляду: хто їх має, той може вимкнути кеш сторінок.
- **Постійних ключів немає.** CI входить за токеном, який GitHub підписує для workflow `ci.yml` на `main` (Workload Identity Federation), і може лише додавати образи, не замінювати. Деплой бере на комп'ютері адміна перепустку на годину, лише на читання, і передає її серверу на час завантаження; у самих серверів прав у Google Cloud немає.
- **Налаштування** (`tofu output images`): у Vault — `coursehub_images_registry` і `coursehub_images_reader`; у секретах репозиторію на GitHub — `IMAGES_REGISTRY`, `IMAGES_PROVIDER`, `IMAGES_WRITER` і `SITE_URL` (`https://<домен>`, вбудовується в образ `web`; має збігатися з `coursehub_domain`).
- **Повернутися до старішої версії:** `ansible-playbook site.yml -e coursehub_version=<sha>`. Реєстр тримає п'ять останніх версій кожного образу, старші видаляє через тиждень.
- **Без реєстру** (GitHub чи Google недоступні): `-e coursehub_images_registry=''` збирає образи на сервері.

### Grafana і логи

Назовні не відкрита: порт 3001 слухає лише `127.0.0.1` сервера. З компʼютера, що має SSH-доступ:

```bash
ssh -N -L 3001:127.0.0.1:3001 coursehub-core                     # тунель, доки команда працює
cd infra/ansible && ansible-vault view secrets/vault.yml | grep grafana   # пароль користувача admin
open http://localhost:3001
```

Дашборди лежать у `monitoring/grafana/dashboards`. Зміни в браузері не зберігаються: експортуйте JSON, покладіть у репозиторій і застосуйте `ansible-playbook site.yml --limit core --tags code,monitoring`.

Логи контейнерів — у дашборді «Логи»: Alloy читає системний журнал (членом групи `systemd-journal`, без root і без сокета Docker), Loki зберігає їх 13 днів. Політика конфіденційності обіцяє 14, тож термін у `monitoring/loki/loki.yml` і `base_journal_max_age` змінюються лише разом із її текстом.

### Секрети (Ansible Vault)

Ansible Vault — не сервер (на відміну від HashiCorp Vault), а шифрування файлів самим Ansible: `secrets/vault.yml` зашифрований AES-256 паролем, який лежить лише в Keychain. Під час запуску Ansible розшифровує його в пам'яті на машині адміна й записує на сервер готовий `.env` з правами 600. Файл не комітиться навіть зашифрованим.

```bash
security add-generic-password -a "$USER" -s coursehub-ansible-vault -w "$(openssl rand -base64 32)"   # пароль, один раз
cp vault.example.yml secrets/vault.yml && ansible-vault encrypt secrets/vault.yml
ansible-vault edit secrets/vault.yml              # змінити значення
```

Пароль Vault варто мати й у менеджері паролів: без нього файл не розшифрувати.

## Перевірки

Git hooks запускають `tofu fmt`, `tofu validate`, trivy (типові помилки конфігурації; свідомі винятки позначені в коді коментарем `trivy:ignore` з поясненням) і ansible-lint у профілі production.
