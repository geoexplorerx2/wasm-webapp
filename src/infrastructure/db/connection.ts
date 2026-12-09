import mysql, { type Pool } from 'mysql2/promise';
import { config } from '../../config';

export type DbPool = Pool;

/**
 * Create the MySQL connection pool for smart_platform.
 *
 * dateStrings:true keeps DATETIME/DATE columns as raw UTC strings (no JS Date
 * conversion and no timezone shift), which preserves DATETIME(6) microsecond
 * precision and matches the app's own UTC string convention.
 */
export function createPool(): DbPool {
  return mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    waitForConnections: true,
    connectionLimit: config.db.connectionLimit,
    charset: 'utf8mb4',
    dateStrings: true,
    decimalNumbers: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
  });
}

export async function closePool(pool: DbPool): Promise<void> {
  await pool.end();
}
