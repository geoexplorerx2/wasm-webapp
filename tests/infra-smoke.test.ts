import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';

const root = process.cwd();

describe('Infrastructure and build smoke checks', () => {
  it('verifies server-wasm/compute.wasm matches committed SHA-256 sidecar', async () => {
    const wasmBytes = await readFile(path.join(root, 'server-wasm', 'compute.wasm'));
    const sidecar = await readFile(path.join(root, 'server-wasm', 'compute.wasm.sha256'), 'utf8');
    const expected = sidecar.trim().split(/\s+/)[0]?.toLowerCase();
    const actual = createHash('sha256').update(wasmBytes).digest('hex');
    assert.equal(actual, expected);
  });

  it('scopes deferred DBaaS services under profiles and avoids CLI password args', async () => {
    const compose = await readFile(path.join(root, 'docker-compose.yml'), 'utf8');
    assert.match(compose, /profiles:\s*\["dbaas"\]/);
    assert.match(compose, /MYSQL_PWD=/);
    assert.match(compose, /REDISCLI_AUTH=/);
    assert.doesNotMatch(compose, /redis-cli -a/);
  });

  it('validates partition stored procedures allowlist table names', async () => {
    const sql = await readFile(path.join(root, 'db', 'maintenance', 'partition_maintenance.sql'), 'utf8');
    assert.match(sql, /p_table NOT IN \('webhook_events', 'delivery_attempts', 'dead_letter_events'\)/);
  });

  it('gates legacy Emscripten browser demo behind --with-browser-demo in build-wasm.sh', async () => {
    const script = await readFile(path.join(root, 'scripts', 'build-wasm.sh'), 'utf8');
    assert.match(script, /--with-browser-demo/);
    assert.match(script, /compute\.wasm\.sha256/);
  });

  it('keeps application RuleEvaluator free of infrastructure imports', async () => {
    const source = await readFile(path.join(root, 'src', 'application', 'services', 'rule-evaluator.ts'), 'utf8');
    assert.doesNotMatch(source, /infrastructure\//);
  });
});
