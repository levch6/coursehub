#!/usr/bin/env bash
# Names the production images after what they are built from, as JSON: {"app": …, "search": …}.
# CI pushes an image under its name and a deploy asks for the same name, so an image is built
# once per content: a commit that changes only docs or infrastructure needs no new one, and
# nothing on the servers is recreated for it.
#
#   app     api, scraper and web: the files .dockerignore lets into the build, and SITE_URL,
#           which is built into the web image
#   search  Elasticsearch: infra/elasticsearch
set -euo pipefail
cd "$(dirname "$0")/.."

# git's own list of files with the hash of each, the same on every machine for the same commit
list() { LC_ALL=C git -c core.quotepath=off ls-files --stage -- "$@"; }

excluded=()
while IFS= read -r pattern; do
  [[ -z "$pattern" || "$pattern" == '#'* ]] && continue
  if [[ "$pattern" == '!'* ]]; then
    echo "image-tags: .dockerignore has an exception ($pattern), which this script does not read" >&2
    exit 1
  fi
  excluded+=(":(exclude,glob)$pattern" ":(exclude,glob)$pattern/**")
done <.dockerignore

app=$({
  list . "${excluded[@]}"
  list .dockerignore
  echo "SITE_URL=${SITE_URL:-}"
} | git hash-object --stdin)
search=$(list infra/elasticsearch | git hash-object --stdin)

printf '{"app": "%s", "search": "%s"}\n' "$app" "$search"
