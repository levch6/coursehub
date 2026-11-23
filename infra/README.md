# Інфраструктура

| Папка                      | Що там                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `caddy/`, `elasticsearch/` | Конфіг Caddy і образ Elasticsearch з українським аналізатором (для compose-файлів у корені)                                  |
| `tofu/`                    | [OpenTofu](https://opentofu.org): ресурси Google Cloud — мережа VPC, firewall, статичні IP, обидві VM, щоденні знімки дисків |
| `ansible/`                 | [Ansible](https://docs.ansible.com): система всередині VM — оновлення, swap, параметри ядра, SSH, Docker                     |

Зміни на серверах і в хмарі робляться лише через цей код: так сервер можна підняти з нуля, а кожна зміна видна в історії.

## Що потрібно локально

- OpenTofu 1.13, Ansible (ansible-core 2.22), ansible-lint, trivy, Google Cloud CLI: `brew install opentofu ansible ansible-lint trivy && brew install --cask gcloud-cli`.
- SSH-аліаси серверів у `~/.ssh/config` (`coursehub-scraper`, `coursehub-core`): адреса, користувач і ключ живуть там, а не в репозиторії.

## Локальні файли (не в git)

| Файл                        | Звідки                                     | Що в ньому                                                                               |
| --------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `tofu/terraform.tfvars`     | `terraform.tfvars.example`                 | ID проєкту, шляхи до публічних ключів SSH, адреси для SSH, чи створювати основний сервер |
| `tofu/backend.hcl`          | `backend.hcl.example`                      | Бакет GCS зі станом OpenTofu                                                             |
| `ansible/secrets/vault.yml` | `vault.example.yml`                        | Секрети production, зашифровані Ansible Vault                                            |
| пароль Vault                | Keychain macOS (`coursehub-ansible-vault`) | Його читає `ansible/vault-pass.sh`                                                       |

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

Основний сервер вимкнений, доки `core_enabled = false`. VM захищені від видалення (`deletion_protection`), статичні IP — від `tofu destroy` (`prevent_destroy`).

## Ansible

```bash
cd infra/ansible
ansible-galaxy collection install -r requirements.yml -p .collections
ansible-playbook site.yml --limit scraper --check --diff   # що зміниться, без змін
ansible-playbook site.yml --limit scraper                  # застосувати
```

Повторний запуск безпечний: змінюється лише те, що відрізняється від описаного.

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
