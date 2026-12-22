-- =============================================================================
-- Partition Maintenance (MySQL 8.0)
-- =============================================================================
-- Applies to the monthly RANGE COLUMNS (created_at) partitioned tables:
--     webhook_events, delivery_attempts, dead_letter_events
--
-- WHY THIS EXISTS
-- ---------------
-- MySQL does NOT auto-create partitions, and these tables intentionally have
-- NO permanent MAXVALUE partition. Consequences:
--   * Inserts with created_at beyond the last partition boundary FAIL with
--     error 1526 ("Table has no partition for value ..."). You MUST keep future
--     partitions pre-created ahead of live data.
--   * Retention is done by dropping whole partitions (instant, metadata-only),
--     after archiving them to MinIO.
--
-- TWO PROCEDURES
-- --------------
-- 1. sp_ensure_future_partitions(table, months_ahead)
--      Pre-creates the next monthly partitions so the table always has at least
--      `months_ahead` months of headroom. Run on a schedule (daily or weekly).
--      Example: CALL sp_ensure_future_partitions('webhook_events', 12);
--
-- 2. sp_drop_expired_partitions(table, retain_months)
--      Drops monthly partitions whose upper boundary is on/before the first day
--      of the month `retain_months` ago. ARCHIVE TO MINIO FIRST. This keeps the
--      hot window in MySQL. Example: CALL sp_drop_expired_partitions('webhook_events', 3);
--
-- CONTRACT
-- --------
-- Partition boundaries are first-of-month DATE literals, named pYYYYMM.
-- Both procedures read information_schema.PARTITIONS and build ALTER TABLE DDL.
-- The drop procedure snapshots expired partition names into a TEMPORARY table
-- first, then drops them one at a time (safe even though the catalog changes).
-- =============================================================================

DELIMITER $$

-- -----------------------------------------------------------------------------
-- Pre-create future monthly partitions.
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_ensure_future_partitions$$
CREATE PROCEDURE sp_ensure_future_partitions(
    IN p_table        VARCHAR(64),
    IN p_months_ahead INT
)
MODIFIES SQL DATA
COMMENT 'Pre-create future monthly RANGE COLUMNS(created_at) partitions'
BEGIN
    DECLARE v_last     DATE;
    DECLARE v_next     DATE;
    DECLARE v_target   DATE;
    DECLARE v_name     VARCHAR(16);
    DECLARE v_boundary VARCHAR(10);
    DECLARE v_sql      VARCHAR(1024);

    -- Allowlist table name before constructing dynamic DDL.
    IF p_table IS NULL OR p_table NOT IN ('webhook_events', 'delivery_attempts', 'dead_letter_events') THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'sp_ensure_future_partitions: disallowed table name';
    END IF;

    -- Highest existing partition boundary (first-of-month DATE literal).
    SELECT MAX(STR_TO_DATE(LEFT(TRIM(BOTH CHAR(39) FROM PARTITION_DESCRIPTION), 10), '%Y-%m-%d'))
      INTO v_last
      FROM information_schema.PARTITIONS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = p_table
       AND PARTITION_NAME IS NOT NULL
       AND PARTITION_DESCRIPTION NOT LIKE '%MAXVALUE%';

    IF v_last IS NULL THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'sp_ensure_future_partitions: no RANGE partitions found for table';
    END IF;

    IF p_months_ahead < 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'sp_ensure_future_partitions: p_months_ahead must be >= 1';
    END IF;

    -- Target: last day of the month `p_months_ahead` months from now.
    SET v_target = LAST_DAY(DATE_ADD(CURDATE(), INTERVAL p_months_ahead MONTH));

    SET v_next = v_last;
    WHILE v_next <= v_target DO
        SET v_name     = CONCAT('p', DATE_FORMAT(v_next, '%Y%m'));
        SET v_boundary = DATE_FORMAT(DATE_ADD(v_next, INTERVAL 1 MONTH), '%Y-%m-%d');
        SET v_sql = CONCAT(
            'ALTER TABLE `', p_table, '` ADD PARTITION (',
            'PARTITION ', v_name, ' VALUES LESS THAN (''', v_boundary, '''))'
        );
        SET @ddl = v_sql;
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;

        SET v_next = DATE_ADD(v_next, INTERVAL 1 MONTH);
    END WHILE;
END$$

-- -----------------------------------------------------------------------------
-- Drop expired monthly partitions (call AFTER MinIO archival).
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_drop_expired_partitions$$
CREATE PROCEDURE sp_drop_expired_partitions(
    IN p_table         VARCHAR(64),
    IN p_retain_months INT
)
MODIFIES SQL DATA
COMMENT 'Drop monthly partitions older than the retention window'
BEGIN
    DECLARE done       INT DEFAULT 0;
    DECLARE v_name     VARCHAR(64);
    DECLARE v_cutoff   DATE;
    DECLARE v_total    INT DEFAULT 0;
    DECLARE v_expired  INT DEFAULT 0;

    DECLARE cur CURSOR FOR
        SELECT partition_name
          FROM tmp_expired_partitions
         ORDER BY partition_name;

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

    -- Allowlist table name before constructing dynamic DDL.
    IF p_table IS NULL OR p_table NOT IN ('webhook_events', 'delivery_attempts', 'dead_letter_events') THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'sp_drop_expired_partitions: disallowed table name';
    END IF;

    IF p_retain_months < 1 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'sp_drop_expired_partitions: p_retain_months must be >= 1';
    END IF;

    -- Total partition count (to guard against dropping the last partition).
    SELECT COUNT(*) INTO v_total
      FROM information_schema.PARTITIONS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = p_table
       AND PARTITION_NAME IS NOT NULL;

    -- First day of the month `p_retain_months` ago.
    SET v_cutoff = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL p_retain_months MONTH), '%Y-%m-01');

    -- Snapshot the expired partition names into a temp table.
    DROP TEMPORARY TABLE IF EXISTS tmp_expired_partitions;
    CREATE TEMPORARY TABLE tmp_expired_partitions (
        partition_name VARCHAR(64) NOT NULL
    ) ENGINE=InnoDB;

    INSERT INTO tmp_expired_partitions (partition_name)
    SELECT PARTITION_NAME
      FROM information_schema.PARTITIONS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME   = p_table
       AND PARTITION_NAME IS NOT NULL
       AND PARTITION_DESCRIPTION NOT LIKE '%MAXVALUE%'
       AND STR_TO_DATE(LEFT(TRIM(BOTH CHAR(39) FROM PARTITION_DESCRIPTION), 10), '%Y-%m-%d') <= v_cutoff;

    SELECT COUNT(*) INTO v_expired FROM tmp_expired_partitions;

    -- Refuse to drop every partition (MySQL cannot drop the last one).
    IF v_expired >= v_total THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'sp_drop_expired_partitions: refusing to drop all partitions';
    END IF;

    OPEN cur;
    read_loop: LOOP
        FETCH cur INTO v_name;
        IF done THEN
            LEAVE read_loop;
        END IF;

        SET @ddl = CONCAT('ALTER TABLE `', p_table, '` DROP PARTITION `', v_name, '`');
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END LOOP;
    CLOSE cur;

    DROP TEMPORARY TABLE IF EXISTS tmp_expired_partitions;
END$$

DELIMITER ;

-- =============================================================================
-- Usage examples
-- =============================================================================
-- CALL sp_ensure_future_partitions('webhook_events',    12);
-- CALL sp_ensure_future_partitions('delivery_attempts', 12);
-- CALL sp_ensure_future_partitions('dead_letter_events',12);
--
-- -- After archiving to MinIO:
-- CALL sp_drop_expired_partitions('webhook_events',    3);
-- CALL sp_drop_expired_partitions('delivery_attempts', 3);
-- CALL sp_drop_expired_partitions('dead_letter_events',3);
--
-- Inspect current partitions:
--   SELECT PARTITION_NAME, PARTITION_ORDINAL_POSITION, PARTITION_DESCRIPTION, TABLE_ROWS
--   FROM information_schema.PARTITIONS
--   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'webhook_events'
--   ORDER BY PARTITION_ORDINAL_POSITION;
-- =============================================================================
