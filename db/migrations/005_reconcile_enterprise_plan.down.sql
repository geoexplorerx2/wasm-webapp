-- Rollback Migration 005 — Revert enterprise plan to Migration 001/004 defaults
UPDATE plans
   SET description = 'High-volume tier with extended retention',
       price = '{"currency":"USD","amount_cents":29900,"billing_period":"month"}',
       max_db_instances = 0,
       max_db_storage_gb = 0,
       max_db_memory_mb = 0,
       allowed_db_engines = JSON_ARRAY('mysql', 'postgres', 'redis', 'qdrant'),
       backup_retention_days = 0
 WHERE code = 'enterprise';
