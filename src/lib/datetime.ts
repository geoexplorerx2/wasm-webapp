/** Format a Date as a MySQL DATETIME(6) string in UTC (microsecond precision). */
export function toMySqlUtc6(d: Date = new Date()): string {
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const s = String(d.getUTCSeconds()).padStart(2, '0');
  const ms = String(d.getUTCMilliseconds()).padStart(3, '0');
  return `${y}-${mo}-${da} ${h}:${mi}:${s}.${ms}000`;
}

/** Current UTC time as a MySQL DATETIME(6) string. */
export function nowUtc6(): string {
  return toMySqlUtc6(new Date());
}
