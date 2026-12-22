-- =============================================================================
-- Migration 006 — Explicit transform_rule_id columns on destinations & subscriptions
-- =============================================================================
-- Replaces the untyped destination.metadata.transformRuleId convention with
-- first-class nullable FK columns matching filter_rule_id / validation_rule_id.
-- =============================================================================

ALTER TABLE destinations
    ADD COLUMN transform_rule_id BIGINT UNSIGNED NULL AFTER validation_rule_id,
    ADD KEY idx_destinations_transform_rule (transform_rule_id),
    ADD CONSTRAINT fk_destinations_transform_rule
        FOREIGN KEY (transform_rule_id) REFERENCES rules (id) ON DELETE SET NULL;

ALTER TABLE subscriptions
    ADD COLUMN transform_rule_id BIGINT UNSIGNED NULL AFTER validation_rule_id,
    ADD KEY idx_subscriptions_transform_rule (transform_rule_id),
    ADD CONSTRAINT fk_subscriptions_transform_rule
        FOREIGN KEY (transform_rule_id) REFERENCES rules (id) ON DELETE SET NULL;
