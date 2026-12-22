-- =============================================================================
-- Migration 005 — Reconcile enterprise plan from Migration 001 with 004 schema
-- =============================================================================
-- Migration 001 seeded `enterprise`, while Migration 004 added DBaaS columns
-- and upserted only `free`, `starter`, `pro`, and `business`. This leaves
-- `enterprise` with zeroed DBaaS entitlements and no regional_prices map.
-- Populate coherent enterprise DBaaS limits and regional pricing idempotently.
-- =============================================================================

UPDATE plans
   SET description = 'High-volume enterprise tier with dedicated DBaaS capacity and 180-day backups',
       price = '{"currency":"USD","amount_cents":29900,"billing_period":"month","regional_prices":{"US":{"currency":"USD","amount_cents":29900,"billing_period":"month"},"IR":{"currency":"IRR","amount_cents":149500000,"billing_period":"month"},"TR":{"currency":"TRY","amount_cents":1039000,"billing_period":"month"},"EU":{"currency":"EUR","amount_cents":27900,"billing_period":"month"}}}',
       max_db_instances = 100,
       max_db_storage_gb = 2000,
       max_db_memory_mb = 65536,
       allowed_db_engines = JSON_ARRAY('mysql', 'postgres', 'redis', 'qdrant'),
       backup_retention_days = 180,
       is_active = 1
 WHERE code = 'enterprise';
