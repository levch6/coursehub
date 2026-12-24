# Elasticsearch with the official Ukrainian analyzer plugin (morfologik-based).
# Built-in language analyzers do not include Ukrainian. The plugin version follows the image.
# The base image is pinned by digest; Dependabot updates the tag and digest together.
FROM docker.elastic.co/elasticsearch/elasticsearch:9.6.0@sha256:af6b869f3145a0f58406a780a6a212e50f54ab52f7eee94b402790d45858cb17
RUN bin/elasticsearch-plugin install --batch analysis-ukrainian
# the user the base image runs as (elasticsearch, 1000:0), stated so no scanner assumes root
USER 1000:0
