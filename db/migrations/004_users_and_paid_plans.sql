-- =============================================================================
-- Migration 004 — Users, Sessions, Paid Multi-Service Plans (Webhooks + DBaaS)
-- Tables: users, user_sessions, tenant_subscriptions (+ extends plans)
-- =============================================================================

CREATE TABLE users (
    id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id      BIGINT UNSIGNED NOT NULL,
    email          VARCHAR(255)    NOT NULL,
    password_hash  VARCHAR(255)    NOT NULL,
    full_name      VARCHAR(255)    NOT NULL,
    role           ENUM('owner','admin','member') NOT NULL DEFAULT 'owner',
    status         ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
    created_at     DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at     DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_tenant_status (tenant_id, status),
    CONSTRAINT fk_users_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE user_sessions (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id     BIGINT UNSIGNED NOT NULL,
    token_hash  BINARY(32)      NOT NULL,
    expires_at  DATETIME(6)     NOT NULL,
    created_at  DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_user_sessions_token_hash (token_hash),
    KEY idx_user_sessions_user_exp (user_id, expires_at),
    CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Extend plans with DBaaS entitlements alongside existing webhook quotas.
ALTER TABLE plans
    ADD COLUMN max_db_instances      INT UNSIGNED NOT NULL DEFAULT 0 AFTER price,
    ADD COLUMN max_db_storage_gb     INT UNSIGNED NOT NULL DEFAULT 0 AFTER max_db_instances,
    ADD COLUMN max_db_memory_mb      INT UNSIGNED NOT NULL DEFAULT 0 AFTER max_db_storage_gb,
    ADD COLUMN allowed_db_engines    JSON         NULL               AFTER max_db_memory_mb,
    ADD COLUMN backup_retention_days INT UNSIGNED NOT NULL DEFAULT 0 AFTER allowed_db_engines;

UPDATE plans
   SET allowed_db_engines = JSON_ARRAY('mysql', 'postgres', 'redis', 'qdrant')
 WHERE allowed_db_engines IS NULL;

ALTER TABLE plans
    MODIFY COLUMN allowed_db_engines JSON NOT NULL;

-- Tenant billing subscriptions (links tenant -> plan with billing status).
CREATE TABLE tenant_subscriptions (
    id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id             BIGINT UNSIGNED NOT NULL,
    plan_id               BIGINT UNSIGNED NOT NULL,
    billing_status        ENUM('active','trialing','past_due','canceled','pending_payment') NOT NULL DEFAULT 'active',
    billing_provider_ref  VARCHAR(255)    NULL,
    current_period_start  DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    current_period_end    DATETIME(6)     NULL,
    created_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_tenant_subscriptions_tenant (tenant_id),
    KEY idx_tenant_subscriptions_plan (plan_id),
    CONSTRAINT fk_tenant_subscriptions_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE,
    CONSTRAINT fk_tenant_subscriptions_plan   FOREIGN KEY (plan_id)   REFERENCES plans (id)   ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Seed / update default multi-service plans: Free, Starter, Pro, Business.
INSERT INTO plans (
    code, name, description, quota_limits, price,
    max_db_instances, max_db_storage_gb, max_db_memory_mb, allowed_db_engines, backup_retention_days, is_active
) VALUES
(
    'free', 'Free', 'Sandbox tier for testing webhooks and a single Redis/Postgres instance',
    '{"max_endpoints":2,"max_destinations":2,"max_events_per_month":2500,"max_payload_bytes":131072,"retention_days":30,"rate_limit_rps":5}',
    '{"currency":"USD","amount_cents":0,"billing_period":"month","regional_prices":{"US":{"currency":"USD","amount_cents":0,"billing_period":"month"},"IR":{"currency":"IRR","amount_cents":0,"billing_period":"month"},"TR":{"currency":"TRY","amount_cents":0,"billing_period":"month"},"EU":{"currency":"EUR","amount_cents":0,"billing_period":"month"}}}',
    1, 2, 256, '["postgres","redis"]', 0, 1
),
(
    'starter', 'Starter', 'Entry paid tier for production webhooks and managed databases',
    '{"max_endpoints":10,"max_destinations":10,"max_events_per_month":50000,"max_payload_bytes":262144,"retention_days":90,"rate_limit_rps":25}',
    '{"currency":"USD","amount_cents":1900,"billing_period":"month","regional_prices":{"US":{"currency":"USD","amount_cents":1900,"billing_period":"month"},"IR":{"currency":"IRR","amount_cents":9500000,"billing_period":"month"},"TR":{"currency":"TRY","amount_cents":65000,"billing_period":"month"},"EU":{"currency":"EUR","amount_cents":1800,"billing_period":"month"}}}',
    2, 20, 1024, '["mysql","postgres","redis"]', 7, 1
),
(
    'pro', 'Pro', 'Scale tier for high-throughput webhooks and vector/SQL DBaaS clusters',
    '{"max_endpoints":50,"max_destinations":50,"max_events_per_month":1000000,"max_payload_bytes":1048576,"retention_days":180,"rate_limit_rps":100}',
    '{"currency":"USD","amount_cents":4900,"billing_period":"month","regional_prices":{"US":{"currency":"USD","amount_cents":4900,"billing_period":"month"},"IR":{"currency":"IRR","amount_cents":24500000,"billing_period":"month"},"TR":{"currency":"TRY","amount_cents":169000,"billing_period":"month"},"EU":{"currency":"EUR","amount_cents":4500,"billing_period":"month"}}}',
    10, 100, 4096, '["mysql","postgres","redis","qdrant"]', 30, 1
),
(
    'business', 'Business', 'Multi-region production tier with dedicated DBaaS capacity and 90-day backups',
    '{"max_endpoints":250,"max_destinations":250,"max_events_per_month":10000000,"max_payload_bytes":5242880,"retention_days":365,"rate_limit_rps":500}',
    '{"currency":"USD","amount_cents":14900,"billing_period":"month","regional_prices":{"US":{"currency":"USD","amount_cents":14900,"billing_period":"month"},"IR":{"currency":"IRR","amount_cents":74500000,"billing_period":"month"},"TR":{"currency":"TRY","amount_cents":519000,"billing_period":"month"},"EU":{"currency":"EUR","amount_cents":13900,"billing_period":"month"}}}',
    50, 500, 16384, '["mysql","postgres","redis","qdrant"]', 90, 1
)
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    description = VALUES(description),
    quota_limits = VALUES(quota_limits),
    price = VALUES(price),
    max_db_instances = VALUES(max_db_instances),
    max_db_storage_gb = VALUES(max_db_storage_gb),
    max_db_memory_mb = VALUES(max_db_memory_mb),
    allowed_db_engines = VALUES(allowed_db_engines),
    backup_retention_days = VALUES(backup_retention_days),
    is_active = VALUES(is_active);
