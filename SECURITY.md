# Security policy

## Reporting a vulnerability

Please report security issues privately, through GitHub's private vulnerability reporting:
[open a report](https://github.com/levch6/coursehub/security/advisories/new) (the Security tab of this
repository, then "Report a vulnerability"). Do not open a public issue or pull request for a
vulnerability, and do not disclose it publicly before it is fixed.

A useful report says what is affected (a file, an endpoint or a page), how to reproduce the issue
and what an attacker could gain. You will get a first answer within 7 days, and you will be told
when the fix is deployed.

## Scope

- The code in this repository: the API and worker (`apps/api`), the scraper (`apps/scraper`), the
  web app (`apps/web`), shared packages, the Docker and Compose files and the infrastructure code.
- The deployed site, as far as testing it does not harm others: use your own accounts only, never
  read or change other users' data, and do not run load tests, denial-of-service attempts or
  automated scanners against it.

Only the current `main` branch is supported: it is what runs in production, and fixes land there.
