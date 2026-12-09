import type { RowDataPacket } from 'mysql2/promise';
import type { Rule } from '../../../domain/entities';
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
}
