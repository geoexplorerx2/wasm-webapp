import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SimulatedRegionalBillingGateway } from '../src/application/services/billing-gateway';
import { SecretCipher } from '../src/application/services/secret-cipher';
import { PLACEHOLDER_MASTER_KEY } from '../src/config';
import { isBlockedIp, resolveSafeDestinationUrl } from '../src/lib/ssrf';

describe('Security, SSRF, SecretCipher, and Billing gating', () => {
  it('blocks private, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses', () => {
    assert.equal(isBlockedIp('127.0.0.1'), true);
    assert.equal(isBlockedIp('10.0.0.5'), true);
    assert.equal(isBlockedIp('172.16.0.1'), true);
    assert.equal(isBlockedIp('192.168.1.1'), true);
    assert.equal(isBlockedIp('169.254.169.254'), true);
    assert.equal(isBlockedIp('::1'), true);
    assert.equal(isBlockedIp('::ffff:127.0.0.1'), true);
    assert.equal(isBlockedIp('::ffff:7f00:0001'), true);
    assert.equal(isBlockedIp('8.8.8.8'), false);
  });

  it('rejects unsafe destination URLs and allows dev echo sink only outside production', async () => {
    await assert.rejects(() => resolveSafeDestinationUrl('ftp://example.com/hook'));
    await assert.rejects(() => resolveSafeDestinationUrl('http://169.254.169.254/latest/meta-data'));
    await assert.rejects(() => resolveSafeDestinationUrl('http://127.0.0.1:3000/admin'));

    const prevEnv = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
      const resolved = await resolveSafeDestinationUrl('http://127.0.0.1:3000/api/dev/echo');
      assert.equal(resolved.pinnedAddress, '127.0.0.1');
      assert.equal(resolved.family, 4);

      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      await assert.rejects(() => resolveSafeDestinationUrl('http://127.0.0.1:3000/api/dev/echo'));
    } finally {
      if (prevEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
      else (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }
  });

  it('rejects placeholder/weak MASTER_KEY in production', () => {
    const prevEnv = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      assert.throws(() => new SecretCipher(PLACEHOLDER_MASTER_KEY, 'k1'));
      assert.throws(() => new SecretCipher('short', 'k1'));
      const cipher = new SecretCipher('a-strong-production-secret-key-123', 'k1');
      const ct = cipher.encrypt(Buffer.from('webhook-secret'));
      assert.deepEqual(cipher.decrypt(ct), Buffer.from('webhook-secret'));
    } finally {
      if (prevEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
      else (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }
  });

  it('gates SimulatedRegionalBillingGateway in production unless ALLOW_SIMULATED_BILLING=true', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_SIMULATED_BILLING;
    const gateway = new SimulatedRegionalBillingGateway();
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.ALLOW_SIMULATED_BILLING;
      await assert.rejects(() =>
        gateway.checkout({
          tenantId: 1,
          planCode: 'pro',
          region: 'US',
          currency: 'USD',
          amountCents: 4900,
        }),
      );

      process.env.ALLOW_SIMULATED_BILLING = 'true';
      const res = await gateway.checkout({
        tenantId: 1,
        planCode: 'pro',
        region: 'TR',
        currency: 'TRY',
        amountCents: 169000,
      });
      assert.equal(res.provider, 'iyzico-sim');
      assert.equal(res.billingStatus, 'active');
    } finally {
      if (prevEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
      else (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevAllow === undefined) delete process.env.ALLOW_SIMULATED_BILLING;
      else process.env.ALLOW_SIMULATED_BILLING = prevAllow;
    }
  });
});
