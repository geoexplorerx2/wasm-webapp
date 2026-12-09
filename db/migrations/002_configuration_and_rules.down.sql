-- =============================================================================
-- Migration 002 — DOWN (rollback)
-- Drop in reverse dependency order.
-- =============================================================================
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS destinations;
DROP TABLE IF EXISTS endpoints;
DROP TABLE IF EXISTS rules;
