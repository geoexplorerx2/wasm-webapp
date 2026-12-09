-- =============================================================================
-- Migration 003 — DOWN (rollback)
-- Drop in reverse dependency order.
-- =============================================================================
DROP TABLE IF EXISTS dead_letter_events;
DROP TABLE IF EXISTS delivery_attempts;
DROP TABLE IF EXISTS webhook_events;
