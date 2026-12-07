# Elasticsearch with the official Ukrainian analyzer plugin (morfologik-based).
# Built-in language analyzers do not include Ukrainian. The plugin version follows the image.
# The base image is pinned by digest; Dependabot updates the tag and digest together.
FROM docker.elastic.co/elasticsearch/elasticsearch:9.5.7@sha256:8aa3b18f6a26880f4c2fa1ffb37a48213e201b0b6a1a47412c66b1f5d533de91
RUN bin/elasticsearch-plugin install --batch analysis-ukrainian
# the user the base image runs as (elasticsearch, 1000:0), stated so no scanner assumes root
USER 1000:0
