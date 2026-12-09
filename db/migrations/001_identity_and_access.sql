-- =============================================================================
-- Migration 001 — Identity & Access
-- Tables: plans, tenants, api_keys  (+ seed data for default plans)
-- =============================================================================
-- Target: MySQL 8.0 (InnoDB) via WAMP Server on Windows 11.
-- Database: smart_platform
-- Run in numeric order: 001 -> 002 -> 003 -> partition_maintenance.sql
--
-- Setup (WAMP):
--   * Use your WAMP MySQL client — phpMyAdmin (http://localhost/phpmyadmin) or
--     the MySQL CLI (e.g. C:\wamp64\bin\mysql\mysql8.x.x\bin\mysql.exe -u root -p).
--   * Create the database, then select it:
--       CREATE DATABASE IF NOT EXISTS smart_platform
--         CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
--       USE smart_platform;
--
-- >>> MySQL 8.0 REQUIRED — verify your WAMP version BEFORE running:
--       SELECT VERSION(), @@version_comment;
--     * 8.0.x ("MySQL Community Server") -> OK, proceed.
--     * 10.x ("MariaDB Server") or 5.7.x -> the utf8mb4_0900_ai_ci collation is
--       NOT supported and must be swapped to utf8mb4_unicode_ci (see handoff
--       notes). DESC indexes are only *honored* on 8.0+ (older engines accept
--       but silently ignore them — harmless, just no perf benefit).
--
-- Conventions:
--   * All timestamps are DATETIME(6) stored in UTC. Keep the session (or server)
--     time zone at UTC: SET time_zone = '+00:00';
--   * Config tables use BIGINT UNSIGNED AUTO_INCREMENT primary keys and enforce
--     referential integrity with real FOREIGN KEY constraints.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- plans — pricing/quota catalog (predictable regional pricing)
-- -----------------------------------------------------------------------------
CREATE TABLE plans (
    id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    code          VARCHAR(32)     NOT NULL,
    name          VARCHAR(128)    NOT NULL,
    description   VARCHAR(512)    NULL,
    quota_limits  JSON            NOT NULL,
    price         JSON            NULL,
    is_active     TINYINT(1)      NOT NULL DEFAULT 1,
    created_at    DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_plans_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- tenants — multi-tenant root with localization + quota overrides
-- -----------------------------------------------------------------------------
CREATE TABLE tenants (
    id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    ulid          CHAR(26)        NOT NULL,
    name          VARCHAR(255)    NOT NULL,
    slug          VARCHAR(64)     NOT NULL,
    plan_id       BIGINT UNSIGNED NULL,
    status        ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
    locale        CHAR(5)         NOT NULL DEFAULT 'en_US',
    timezone      VARCHAR(64)     NOT NULL DEFAULT 'UTC',
    quota_limits  JSON            NULL,
    metadata      JSON            NULL,
    deleted_at    DATETIME(6)     NULL,
    created_at    DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_tenants_ulid (ulid),
    UNIQUE KEY uq_tenants_slug (slug),
    KEY idx_tenants_plan_id (plan_id),
    KEY idx_tenants_status (status),
    CONSTRAINT fk_tenants_plan FOREIGN KEY (plan_id) REFERENCES plans (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- api_keys — scoped, hashed, prefix-lookup, expirable
-- -----------------------------------------------------------------------------
CREATE TABLE api_keys (
    id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id     BIGINT UNSIGNED NOT NULL,
    name          VARCHAR(255)    NOT NULL,
    key_prefix    CHAR(12)        NOT NULL,
    key_hash      BINARY(32)      NOT NULL,
    scopes        JSON            NOT NULL,
    status        ENUM('active','revoked','expired') NOT NULL DEFAULT 'active',
    expires_at    DATETIME(6)     NULL,
    last_used_at  DATETIME(6)     NULL,
    revoked_at    DATETIME(6)     NULL,
    created_at    DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at    DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_api_keys_key_prefix (key_prefix),
    KEY idx_api_keys_tenant_status (tenant_id, status),
    KEY idx_api_keys_expires_at (expires_at),
    CONSTRAINT fk_api_keys_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- Seed: default plans (starter, pro, enterprise)
-- -----------------------------------------------------------------------------
INSERT INTO plans (code, name, description, quota_limits, price, is_active) VALUES
('starter', 'Starter', 'Entry tier for small integrations',
 '{"max_endpoints":5,"max_destinations":5,"max_events_per_month":10000,"max_payload_bytes":262144,"retention_days":90,"rate_limit_rps":10}',
 '{"currency":"USD","amount_cents":0,"billing_period":"month"}',
 1),
('pro', 'Pro', 'Standard tier for production workloads',
 '{"max_endpoints":50,"max_destinations":50,"max_events_per_month":1000000,"max_payload_bytes":1048576,"retention_days":180,"rate_limit_rps":100}',
 '{"currency":"USD","amount_cents":4900,"billing_period":"month"}',
 1),
('enterprise', 'Enterprise', 'High-volume tier with extended retention',
 '{"max_endpoints":500,"max_destinations":500,"max_events_per_month":100000000,"max_payload_bytes":10485760,"retention_days":365,"rate_limit_rps":1000}',
 '{"currency":"USD","amount_cents":29900,"billing_period":"month"}',
 1);
