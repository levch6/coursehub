#!/usr/bin/env bash
# Scans the built images and every third-party image of the compose files with trivy.
# Writes a table for the run's summary; exits with 1 when a fixable CRITICAL is found.
set -euo pipefail
cd "$(dirname "$0")/.."

trivy_image=aquasec/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
summary=${GITHUB_STEP_SUMMARY:-/dev/stdout}

trivy() {
  # a volume for the vulnerability database: files made by root in $work could not be removed
  docker run --rm -v coursehub-trivy:/root/.cache -v /var/run/docker.sock:/var/run/docker.sock \
    "$trivy_image" image --quiet "$@"
}

# gosu, in the PostgreSQL image, is an old Go build that scanners flag for Go's TLS code: it only
# changes the user before the server starts and never opens a connection
skipped=usr/local/bin/gosu

third_party=$(grep -hoE '[a-z][a-z0-9./-]*:[a-zA-Z0-9.-]+@sha256:[0-9a-f]{64}' \
  compose.prod.yaml compose.monitoring.yaml infra/elasticsearch/Dockerfile | sort -u)

{
  echo '| Image | Severity | Package | Installed | Fixed in | Vulnerability |'
  echo '|---|---|---|---|---|---|'
} >>"$summary"

critical=0
for image in coursehub/api coursehub/scraper coursehub/web $third_party; do
  types=os,library
  [[ "$image" == *elasticsearch* ]] && types=os
  trivy --scanners vuln --pkg-types "$types" --skip-files "$skipped" --ignore-unfixed --severity HIGH,CRITICAL \
    --format json "$image" >"$work/report.json"
  jq -r --arg image "${image%%@*}" '
    [.Results[]?.Vulnerabilities[]?]
    | group_by([.Severity, .PkgName, .InstalledVersion])[]
    | "| \($image) | \(.[0].Severity) | \(.[0].PkgName) | \(.[0].InstalledVersion) | \([.[].FixedVersion] | unique | join("; ")) | \([.[].VulnerabilityID] | unique | join(", ")) |"
  ' "$work/report.json" | tee -a "$summary"
  found=$(jq '[.Results[]?.Vulnerabilities[]? | select(.Severity == "CRITICAL")] | length' "$work/report.json")
  echo "${image%%@*}: $found critical"
  critical=$((critical + found))
done

if [[ "$critical" -gt 0 ]]; then
  echo "::error::$critical critical vulnerabilities with a fix: update the image or rebuild it"
  exit 1
fi
