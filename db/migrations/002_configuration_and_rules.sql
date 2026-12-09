-- =============================================================================
-- Migration 002 — Configuration & Rules
-- Tables: rules, endpoints, destinations, subscriptions
-- =============================================================================
-- Run AFTER 001 (these tables FK-reference plans/tenants).
--
-- Precedence note (application layer, not enforced here):
--   filter/validation rule : subscription override -> destination default
--   retry policy           : subscription override -> destination default
--   rate limit             : subscription override -> destination default -> plan ceiling
-- The columns below simply STORE the overrides; the effective values are
-- resolved at fan-out time and frozen onto each delivery_attempt.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- rules — WASM-evaluated filter / validation / transform definitions
-- -----------------------------------------------------------------------------
CREATE TABLE rules (
    id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id             BIGINT UNSIGNED NOT NULL,
    name                  VARCHAR(255)    NOT NULL,
    kind                  ENUM('filter','validation','transform') NOT NULL,
    expression            JSON            NOT NULL,
    schema_version        INT UNSIGNED    NOT NULL DEFAULT 1,
    compiled_artifact_key VARCHAR(255)    NULL,
    created_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_rules_tenant_kind (tenant_id, kind),
    CONSTRAINT fk_rules_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- endpoints — inbound ingest sources + signature verification settings
-- -----------------------------------------------------------------------------
CREATE TABLE endpoints (
    id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id             BIGINT UNSIGNED NOT NULL,
    name                  VARCHAR(255)    NOT NULL,
    endpoint_key          CHAR(26)        NOT NULL,
    status                ENUM('active','paused','deleted') NOT NULL DEFAULT 'active',
    signing_algorithm     VARCHAR(32)     NOT NULL DEFAULT 'none',
    signing_secret_enc    VARBINARY(512)  NULL,
    signing_secret_kid    VARCHAR(64)     NULL,
    signature_header      VARCHAR(64)     NULL,
    verification_config   JSON            NULL,
    idempotency_header    VARCHAR(64)     NULL,
    max_payload_bytes     INT UNSIGNED    NOT NULL DEFAULT 262144,
    ingest_timeout_ms     INT UNSIGNED    NOT NULL DEFAULT 5000,
    metadata              JSON            NULL,
    created_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_endpoints_key (endpoint_key),
    KEY idx_endpoints_tenant_status (tenant_id, status),
    CONSTRAINT fk_endpoints_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- destinations — outbound targets with signing, rate-limit, retry, rule refs
-- -----------------------------------------------------------------------------
CREATE TABLE destinations (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id           BIGINT UNSIGNED NOT NULL,
    name                VARCHAR(255)    NOT NULL,
    url                 VARCHAR(2048)   NOT NULL,
    method              VARCHAR(8)      NOT NULL DEFAULT 'POST',
    custom_headers      JSON            NULL,
    signing_algorithm   VARCHAR(32)     NOT NULL DEFAULT 'none',
    signing_secret_enc  VARBINARY(512)  NULL,
    signing_secret_kid  VARCHAR(64)     NULL,
    signature_header    VARCHAR(64)     NULL,
    filter_rule_id      BIGINT UNSIGNED NULL,
    validation_rule_id  BIGINT UNSIGNED NULL,
    retry_policy        JSON            NOT NULL,
    timeout_ms          INT UNSIGNED    NOT NULL DEFAULT 10000,
    rate_limit          JSON            NULL,
    max_payload_bytes   INT UNSIGNED    NOT NULL DEFAULT 1048576,
    status              ENUM('active','paused','deleted') NOT NULL DEFAULT 'active',
    metadata            JSON            NULL,
    created_at          DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at          DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_destinations_tenant_status (tenant_id, status),
    KEY idx_destinations_filter_rule (filter_rule_id),
    KEY idx_destinations_validation_rule (validation_rule_id),
    CONSTRAINT fk_destinations_tenant          FOREIGN KEY (tenant_id)          REFERENCES tenants (id) ON DELETE CASCADE,
    CONSTRAINT fk_destinations_filter_rule     FOREIGN KEY (filter_rule_id)     REFERENCES rules (id)   ON DELETE SET NULL,
    CONSTRAINT fk_destinations_validation_rule FOREIGN KEY (validation_rule_id) REFERENCES rules (id)   ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -----------------------------------------------------------------------------
-- subscriptions — M:N link between endpoints and destinations + overrides
-- -----------------------------------------------------------------------------
CREATE TABLE subscriptions (
    id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    tenant_id           BIGINT UNSIGNED NOT NULL,
    endpoint_id         BIGINT UNSIGNED NOT NULL,
    destination_id      BIGINT UNSIGNED NOT NULL,
    enabled             TINYINT(1)      NOT NULL DEFAULT 1,
    filter_rule_id      BIGINT UNSIGNED NULL,
    validation_rule_id  BIGINT UNSIGNED NULL,
    retry_policy        JSON            NULL,
    rate_limit          JSON            NULL,
    created_at          DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at          DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_subscriptions_endpoint_destination (endpoint_id, destination_id),
    KEY idx_subscriptions_destination (destination_id),
    KEY idx_subscriptions_tenant (tenant_id),
    KEY idx_subscriptions_filter_rule (filter_rule_id),
    KEY idx_subscriptions_validation_rule (validation_rule_id),
    CONSTRAINT fk_subscriptions_tenant          FOREIGN KEY (tenant_id)          REFERENCES tenants (id)      ON DELETE CASCADE,
    CONSTRAINT fk_subscriptions_endpoint        FOREIGN KEY (endpoint_id)        REFERENCES endpoints (id)    ON DELETE CASCADE,
    CONSTRAINT fk_subscriptions_destination     FOREIGN KEY (destination_id)     REFERENCES destinations (id) ON DELETE CASCADE,
    CONSTRAINT fk_subscriptions_filter_rule     FOREIGN KEY (filter_rule_id)     REFERENCES rules (id)        ON DELETE SET NULL,
    CONSTRAINT fk_subscriptions_validation_rule FOREIGN KEY (validation_rule_id) REFERENCES rules (id)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
