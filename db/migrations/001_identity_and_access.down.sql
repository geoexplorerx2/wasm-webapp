-- =============================================================================
-- Migration 001 — DOWN (rollback)
-- Drop in reverse dependency order (children before parents).
-- =============================================================================
DROP TABLE IF EXISTS api_keys;
DROP TABLE IF EXISTS tenants;
DROP TABLE IF EXISTS plans;
