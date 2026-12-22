import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RuleEvaluator } from '../src/application/services/rule-evaluator';
import { createComputeAdapter } from '../src/infrastructure/compute';
import { NodeCryptoComputeAdapter } from '../src/infrastructure/compute/node-compute-adapter';
import { WasmComputeAdapter } from '../src/infrastructure/compute/wasm-compute-adapter';

describe('ComputeAdapter Wasm/Node parity and fallback', () => {
  it('loads WasmComputeAdapter with checksum verification and matches Node oracle', async () => {
    const node = new NodeCryptoComputeAdapter();
    const wasm = await WasmComputeAdapter.create('server-wasm/compute.wasm', node);

    assert.equal(wasm.name, 'wasm');

    const payloads = [
      Buffer.alloc(0),
      Buffer.from('hello world'),
      Buffer.from('{"event":"order.paid","amount":4900,"nested":{"ok":true}}'),
    ];
    for (const payload of payloads) {
      assert.deepEqual(wasm.sha256(payload), node.sha256(payload));
      const key = Buffer.from('test-secret-key');
      const macWasm = wasm.hmacSha256(key, payload);
      const macNode = node.hmacSha256(key, payload);
      assert.deepEqual(macWasm, macNode);
      assert.equal(wasm.verifyHmacSha256(key, payload, macNode), true);
      assert.equal(wasm.verifyHmacSha256(key, payload, Buffer.alloc(32, 0xff)), false);
      assert.equal(wasm.constantTimeEqual(macWasm, macNode), true);
      assert.equal(wasm.constantTimeEqual(macWasm, Buffer.alloc(32, 0x00)), false);
    }

    assert.equal(wasm.validateJsonPayload(Buffer.from('{"ok":true}')).valid, true);
    assert.equal(wasm.validateJsonPayload(Buffer.from('{"broken":')).valid, false);
    assert.equal(wasm.validateJsonPayload(Buffer.from('{"a":1}'), 4).valid, false);

    assert.equal(wasm.addScaled(2, 3, 10), node.addScaled(2, 3, 10));
    assert.equal(wasm.fibonacci(10), node.fibonacci(10));
    assert.equal(wasm.fibonacci(10), 55);

    const rule = {
      op: 'and',
      operands: [
        { op: 'eq', field: 'type', value: 'order.paid' },
        { op: 'gte', field: 'payload.amount', value: 100 },
        { op: 'regex', field: 'type', value: '^order\\.[a-z]+$' },
      ],
    };
    const ctx = { type: 'order.paid', payload: { amount: 4900 } };
    assert.equal(wasm.evaluateRule(rule, ctx), node.evaluateRule(rule, ctx));
    assert.equal(wasm.evaluateRule(rule, ctx), true);

    const txRule = {
      op: 'pipeline',
      steps: [
        { op: 'omit', fields: ['secret'] },
        { op: 'rename', mapping: { id: 'orderId' } },
        { op: 'set', values: { processed: true } },
      ],
    };
    const txInput = { id: 101, secret: 'hide-me', amount: 4900 };
    assert.deepEqual(wasm.transformPayload(txRule, txInput), node.transformPayload(txRule, txInput));

    const evaluator = new RuleEvaluator(wasm);
    assert.equal(evaluator.evaluate(rule, ctx), true);
    assert.deepEqual(evaluator.applyTransform(txRule, txInput), {
      orderId: 101,
      amount: 4900,
      processed: true,
    });
  });

  it('falls back cleanly to node-crypto when wasm path is missing', async () => {
    const adapter = await createComputeAdapter('server-wasm/does-not-exist.wasm');
    assert.equal(adapter.name, 'node-crypto');
  });

  it('falls back cleanly to node-crypto when WASM_COMPUTE_SHA256 mismatches', async () => {
    const prev = process.env.WASM_COMPUTE_SHA256;
    process.env.WASM_COMPUTE_SHA256 = '0'.repeat(64);
    try {
      const adapter = await createComputeAdapter('server-wasm/compute.wasm');
      assert.equal(adapter.name, 'node-crypto');
    } finally {
      if (prev === undefined) delete process.env.WASM_COMPUTE_SHA256;
      else process.env.WASM_COMPUTE_SHA256 = prev;
    }
  });
});
