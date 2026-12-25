#!/usr/bin/env bash
# Builds the production images of this commit and pushes those the registry does not have yet.
# Run by CI on main (.github/workflows/ci.yml); needs REGISTRY, REGISTRY_TOKEN and SITE_URL.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${REGISTRY:?}" "${REGISTRY_TOKEN:?}" "${SITE_URL:?}"

tags=$(scripts/image-tags.sh)
app=$(jq -r .app <<<"$tags")
search=$(jq -r .search <<<"$tags")

docker login --username oauth2accesstoken --password-stdin "https://${REGISTRY%%/*}" <<<"$REGISTRY_TOKEN"

# publish <name:tag> <docker build arguments>
publish() {
  local image=$1
  shift
  if docker manifest inspect "$REGISTRY/$image" >/dev/null 2>&1; then
    echo "$image: already there"
    return
  fi
  # one manifest per image: a build record beside it would count as two more versions, and the
  # registry keeps the newest five
  docker build --provenance=false --tag "$REGISTRY/$image" "$@"
  docker push --quiet "$REGISTRY/$image"
}

publish "api:$app" --target api .
publish "scraper:$app" --target scraper .
publish "web:$app" --target web --build-arg SITE_URL="$SITE_URL" .
publish "elasticsearch:$search" infra/elasticsearch
