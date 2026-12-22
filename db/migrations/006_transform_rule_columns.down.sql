-- Rollback Migration 006
ALTER TABLE subscriptions
    DROP FOREIGN KEY fk_subscriptions_transform_rule,
    DROP KEY idx_subscriptions_transform_rule,
    DROP COLUMN transform_rule_id;

ALTER TABLE destinations
    DROP FOREIGN KEY fk_destinations_transform_rule,
    DROP KEY idx_destinations_transform_rule,
    DROP COLUMN transform_rule_id;
