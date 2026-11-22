# Elasticsearch with the official Ukrainian analyzer plugin (morfologik-based).
# Built-in language analyzers do not include Ukrainian. The plugin version follows the image.
# The base image is pinned by digest; Dependabot updates the tag and digest together.
FROM docker.elastic.co/elasticsearch/elasticsearch:9.5.5@sha256:13b4a40bb095774f5fda635e45fd5677cc6a26565e42b24997b0c72b88e75984
RUN bin/elasticsearch-plugin install --batch analysis-ukrainian
