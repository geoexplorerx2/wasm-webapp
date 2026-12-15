-- =============================================================================
-- Migration 004 — DOWN (rollback)
-- =============================================================================
DROP TABLE IF EXISTS tenant_subscriptions;
DROP TABLE IF EXISTS user_sessions;
DROP TABLE IF EXISTS users;

ALTER TABLE plans
    DROP COLUMN backup_retention_days,
    DROP COLUMN allowed_db_engines,
    DROP COLUMN max_db_memory_mb,
    DROP COLUMN max_db_storage_gb,
    DROP COLUMN max_db_instances;
