-- 1. Check database availability
SELECT current_database(), now();

-- 2. Check Alembic migration revision
SELECT version_num FROM alembic_version;

-- 3. Check invalid foreign-key constraints
SELECT conrelid::regclass AS table_name, conname AS constraint_name
FROM pg_constraint
WHERE contype = 'f' AND NOT convalidated;

-- 4. Check database size
SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;

-- 5. Inventory application tables and indexes
SELECT schemaname, tablename, indexname
FROM pg_indexes
WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
ORDER BY schemaname, tablename, indexname;
