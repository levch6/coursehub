-- One line per table: its name, rows and a checksum over every row, whatever their order.
-- Two databases with the same lines hold the same data.
SELECT format(
  'SELECT %L, count(*), md5(coalesce(string_agg(h, %L ORDER BY h), %L)) FROM (SELECT md5(t::text) AS h FROM %I t) r',
  tablename, '', '', tablename)
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename \gexec
