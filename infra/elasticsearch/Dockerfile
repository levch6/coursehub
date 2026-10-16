# Elasticsearch with the official Ukrainian analyzer plugin (morfologik-based).
# Built-in language analyzers do not include Ukrainian.
ARG ES_VERSION=9.5.5
FROM docker.elastic.co/elasticsearch/elasticsearch:${ES_VERSION}
RUN bin/elasticsearch-plugin install --batch analysis-ukrainian
