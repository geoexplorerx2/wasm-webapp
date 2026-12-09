-- =============================================================================
-- Migration 003 — Ingestion, Delivery & Audit (partitioned append-only logs)
-- Tables: webhook_events, delivery_attempts, dead_letter_events
-- =============================================================================
-- Run AFTER 001 and 002.
--
-- PARTITIONING
--   Monthly RANGE COLUMNS (created_at), pre-created from 2026-12 through
--   2027-12. NO permanent MAXVALUE partition (by design).
--
--   >>> IMPORTANT: because there is no MAXVALUE, inserts whose created_at is
--   >>> beyond the last boundary ('2028-01-01') FAIL with error 1526
--   >>> ("Table has no partition for value ..."). Keep future partitions
--   >>> pre-created ahead of live data via db/maintenance/partition_maintenance.sql.
--
-- MYSQL PARTITIONING RULES HONORED
--   1. Every PRIMARY/UNIQUE key must include every partitioning column
--      -> composite PRIMARY KEY (id, created_at).
--   2. InnoDB does not support FOREIGN KEYs on partitioned tables
--      -> tenant_id/endpoint_id/event_id/destination_id are plain columns;
--         referential integrity is enforced at the application layer.
--
-- PAYLOAD STORAGE
--   Raw bodies use MEDIUMBLOB (16 MB, binary-safe, no charset). The inline
--   offload threshold is 256 KB (application-controlled); larger bodies are
--   written to MinIO (storage_driver='minio', object_key set, payload NULL).
--   delivery_attempts.request_body / response_body store 8 KB truncated
--   snippets. BLOB columns ignore the table charset (utf8mb4).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- webhook_events — one row per received/forwarded event
-- -----------------------------------------------------------------------------
CREATE TABLE webhook_events (
    id                  BINARY(16)      NOT NULL,
    tenant_id           BIGINT UNSIGNED NOT NULL,
    endpoint_id         BIGINT UNSIGNED NOT NULL,
    direction           ENUM('inbound','outbound') NOT NULL DEFAULT 'inbound',
    type                VARCHAR(64)     NULL,
    idempotency_key     VARCHAR(255)    NULL,
    headers             JSON            NULL,
    metadata            JSON            NULL,
    payload             MEDIUMBLOB      NULL,
    storage_driver      ENUM('inline','minio') NOT NULL DEFAULT 'inline',
    object_key          VARCHAR(512)    NULL,
    payload_size_bytes  INT UNSIGNED    NOT NULL DEFAULT 0,
    payload_hash        BINARY(32)      NULL,
    payload_content_type VARCHAR(128)   NULL,
    signature_status    ENUM('not_required','verified','failed','skipped') NOT NULL,
    verification_error  VARCHAR(255)    NULL,
    status              ENUM('received','queued','delivering','delivered','partial','failed','dead_letter','replayed') NOT NULL DEFAULT 'received',
    created_at          DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id, created_at),
    KEY idx_ev_tenant_time        (tenant_id, created_at DESC),
    KEY idx_ev_endpoint_time      (endpoint_id, created_at DESC),
    KEY idx_ev_tenant_status_time (tenant_id, status, created_at DESC),
    KEY idx_ev_endpoint_idem_time (endpoint_id, idempotency_key, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
PARTITION BY RANGE COLUMNS (created_at) (
    PARTITION p202612 VALUES LESS THAN ('2027-01-01 00:00:00'),
    PARTITION p202701 VALUES LESS THAN ('2027-02-01 00:00:00'),
    PARTITION p202702 VALUES LESS THAN ('2027-03-01 00:00:00'),
    PARTITION p202703 VALUES LESS THAN ('2027-04-01 00:00:00'),
    PARTITION p202704 VALUES LESS THAN ('2027-05-01 00:00:00'),
    PARTITION p202705 VALUES LESS THAN ('2027-06-01 00:00:00'),
    PARTITION p202706 VALUES LESS THAN ('2027-07-01 00:00:00'),
    PARTITION p202707 VALUES LESS THAN ('2027-08-01 00:00:00'),
    PARTITION p202708 VALUES LESS THAN ('2027-09-01 00:00:00'),
    PARTITION p202709 VALUES LESS THAN ('2027-10-01 00:00:00'),
    PARTITION p202710 VALUES LESS THAN ('2027-11-01 00:00:00'),
    PARTITION p202711 VALUES LESS THAN ('2027-12-01 00:00:00'),
    PARTITION p202712 VALUES LESS THAN ('2028-01-01 00:00:00')
);

-- -----------------------------------------------------------------------------
-- delivery_attempts — one row per delivery attempt (full history)
-- -----------------------------------------------------------------------------
CREATE TABLE delivery_attempts (
    id                        BINARY(16)      NOT NULL,
    tenant_id                 BIGINT UNSIGNED NOT NULL,
    event_id                  BINARY(16)      NOT NULL,
    endpoint_id               BIGINT UNSIGNED NULL,
    destination_id            BIGINT UNSIGNED NOT NULL,
    subscription_id           BIGINT UNSIGNED NULL,
    attempt_number            INT UNSIGNED    NOT NULL DEFAULT 1,
    status                    ENUM('scheduled','in_flight','success','failed','dead_letter','skipped') NOT NULL DEFAULT 'scheduled',
    scheduled_for             DATETIME(6)     NOT NULL,
    request_url               VARCHAR(2048)   NOT NULL,
    request_headers           JSON            NULL,
    request_body              MEDIUMBLOB      NULL,
    response_status_code      SMALLINT UNSIGNED NULL,
    response_headers          JSON            NULL,
    response_body             MEDIUMBLOB      NULL,
    latency_ms                INT UNSIGNED    NULL,
    error_class               ENUM('none','network','timeout','tls','dns','http_4xx','http_5xx','rate_limited','validation','signature','internal') NULL,
    error_message             VARCHAR(1024)   NULL,
    retryable                 TINYINT(1)      NULL,
    next_retry_at             DATETIME(6)     NULL,
    is_replay                 TINYINT(1)      NOT NULL DEFAULT 0,
    replay_parent_attempt_id  BINARY(16)      NULL,
    started_at                DATETIME(6)     NULL,
    completed_at              DATETIME(6)     NULL,
    created_at                DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id, created_at),
    KEY idx_da_event_time            (event_id, created_at),
    KEY idx_da_tenant_time           (tenant_id, created_at DESC),
    KEY idx_da_destination_status_time (destination_id, status, created_at),
    KEY idx_da_tenant_status_time    (tenant_id, status, created_at DESC),
    KEY idx_da_due                   (status, scheduled_for)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
PARTITION BY RANGE COLUMNS (created_at) (
    PARTITION p202612 VALUES LESS THAN ('2027-01-01 00:00:00'),
    PARTITION p202701 VALUES LESS THAN ('2027-02-01 00:00:00'),
    PARTITION p202702 VALUES LESS THAN ('2027-03-01 00:00:00'),
    PARTITION p202703 VALUES LESS THAN ('2027-04-01 00:00:00'),
    PARTITION p202704 VALUES LESS THAN ('2027-05-01 00:00:00'),
    PARTITION p202705 VALUES LESS THAN ('2027-06-01 00:00:00'),
    PARTITION p202706 VALUES LESS THAN ('2027-07-01 00:00:00'),
    PARTITION p202707 VALUES LESS THAN ('2027-08-01 00:00:00'),
    PARTITION p202708 VALUES LESS THAN ('2027-09-01 00:00:00'),
    PARTITION p202709 VALUES LESS THAN ('2027-10-01 00:00:00'),
    PARTITION p202710 VALUES LESS THAN ('2027-11-01 00:00:00'),
    PARTITION p202711 VALUES LESS THAN ('2027-12-01 00:00:00'),
    PARTITION p202712 VALUES LESS THAN ('2028-01-01 00:00:00')
);

-- -----------------------------------------------------------------------------
-- dead_letter_events — one row per dead-letter episode (event + destination)
-- -----------------------------------------------------------------------------
CREATE TABLE dead_letter_events (
    id                BINARY(16)      NOT NULL,
    tenant_id         BIGINT UNSIGNED NOT NULL,
    event_id          BINARY(16)      NOT NULL,
    endpoint_id       BIGINT UNSIGNED NULL,
    destination_id    BIGINT UNSIGNED NOT NULL,
    subscription_id   BIGINT UNSIGNED NULL,
    last_attempt_id   BINARY(16)      NULL,
    attempts_count    INT UNSIGNED    NOT NULL,
    error_class       ENUM('none','network','timeout','tls','dns','http_4xx','http_5xx','rate_limited','validation','signature','internal') NOT NULL,
    error_message     VARCHAR(1024)   NULL,
    status            ENUM('pending','replayed','discarded') NOT NULL DEFAULT 'pending',
    replayed_at       DATETIME(6)     NULL,
    replay_attempt_id BINARY(16)      NULL,
    created_at        DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id, created_at),
    KEY idx_dl_tenant_status_time (tenant_id, status, created_at DESC),
    KEY idx_dl_event_time         (event_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
PARTITION BY RANGE COLUMNS (created_at) (
    PARTITION p202612 VALUES LESS THAN ('2027-01-01 00:00:00'),
    PARTITION p202701 VALUES LESS THAN ('2027-02-01 00:00:00'),
    PARTITION p202702 VALUES LESS THAN ('2027-03-01 00:00:00'),
    PARTITION p202703 VALUES LESS THAN ('2027-04-01 00:00:00'),
    PARTITION p202704 VALUES LESS THAN ('2027-05-01 00:00:00'),
    PARTITION p202705 VALUES LESS THAN ('2027-06-01 00:00:00'),
    PARTITION p202706 VALUES LESS THAN ('2027-07-01 00:00:00'),
    PARTITION p202707 VALUES LESS THAN ('2027-08-01 00:00:00'),
    PARTITION p202708 VALUES LESS THAN ('2027-09-01 00:00:00'),
    PARTITION p202709 VALUES LESS THAN ('2027-10-01 00:00:00'),
    PARTITION p202710 VALUES LESS THAN ('2027-11-01 00:00:00'),
    PARTITION p202711 VALUES LESS THAN ('2027-12-01 00:00:00'),
    PARTITION p202712 VALUES LESS THAN ('2028-01-01 00:00:00')
);

-- -----------------------------------------------------------------------------
-- Verify partitions were created:
--   SELECT PARTITION_NAME, PARTITION_ORDINAL_POSITION, PARTITION_DESCRIPTION
--   FROM information_schema.PARTITIONS
--   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'webhook_events'
--   ORDER BY PARTITION_ORDINAL_POSITION;
-- -----------------------------------------------------------------------------
