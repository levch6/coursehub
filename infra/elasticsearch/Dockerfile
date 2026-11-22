# Elasticsearch with the official Ukrainian analyzer plugin (morfologik-based).
# Built-in language analyzers do not include Ukrainian. The plugin version follows the image.
# The base image is pinned by digest; Dependabot updates the tag and digest together.
FROM docker.elastic.co/elasticsearch/elasticsearch:9.5.6@sha256:79b4f1de4c15e6eca824723086a51e5934406d614d410cc11be77748cafac537
RUN bin/elasticsearch-plugin install --batch analysis-ukrainian
