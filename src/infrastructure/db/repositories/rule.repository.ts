import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Rule, RuleKind } from '../../../domain/entities';
import type { RuleRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type RuleRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  name: string;
  kind: Rule['kind'];
  expression: unknown;
  schema_version: number;
  compiled_artifact_key: string | null;
  created_at: string;
  updated_at: string;
};

function map(row: RuleRow): Rule {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    kind: row.kind,
    expression: row.expression,
    schemaVersion: row.schema_version,
    compiledArtifactKey: row.compiled_artifact_key,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlRuleRepository implements RuleRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<Rule | null> {
    const [rows] = await this.pool.execute<RuleRow[]>('SELECT * FROM rules WHERE id = ?', [id]);
    return rows[0] ? map(rows[0]) : null;
  }

  async listByTenant(tenantId: number, kind?: RuleKind): Promise<Rule[]> {
    const [rows] = kind
      ? await this.pool.execute<RuleRow[]>(
          'SELECT * FROM rules WHERE tenant_id = ? AND kind = ? ORDER BY id DESC',
          [tenantId, kind],
        )
      : await this.pool.execute<RuleRow[]>('SELECT * FROM rules WHERE tenant_id = ? ORDER BY id DESC', [tenantId]);
    return rows.map(map);
  }

  async create(data: Omit<Rule, 'id' | 'createdAt' | 'updatedAt'>): Promise<Rule> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO rules (tenant_id, name, kind, expression, schema_version, compiled_artifact_key)
       VALUES (?,?,?,?,?,?)`,
      [
        data.tenantId,
        data.name,
        data.kind,
        JSON.stringify(data.expression),
        data.schemaVersion,
        data.compiledArtifactKey,
      ],
    );
    const created = await this.findById(res.insertId);
    if (!created) throw new Error('Failed to load created rule');
    return created;
  }

  async update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Rule, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Rule | null> {
    const mapCols: Record<string, [string, (v: unknown) => string | number | Buffer | null]> = {
      name: ['name', (v) => String(v)],
      kind: ['kind', (v) => String(v)],
      expression: ['expression', (v) => JSON.stringify(v)],
      schemaVersion: ['schema_version', (v) => Number(v)],
      compiledArtifactKey: ['compiled_artifact_key', (v) => (v === null ? null : String(v))],
    };
    const sets: string[] = [];
    const values: Array<string | number | Buffer | null> = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || !mapCols[k]) continue;
      const [col, ser] = mapCols[k];
      sets.push(`${col} = ?`);
      values.push(ser(v));
    }
    if (sets.length === 0) {
      const existing = await this.findById(id);
      return existing && existing.tenantId === tenantId ? existing : null;
    }
    values.push(id, tenantId);
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE rules SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`,
      values,
    );
    if (res.affectedRows === 0) return null;
    return this.findById(id);
  }

  async delete(id: number, tenantId: number): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>('DELETE FROM rules WHERE id = ? AND tenant_id = ?', [
      id,
      tenantId,
    ]);
    return res.affectedRows > 0;
  }
}
