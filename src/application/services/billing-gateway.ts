import type { BillingStatus } from '../../domain/entities';
import { ForbiddenError } from '../../lib/errors';
import { ulid } from '../../lib/uuid';

export type CheckoutRequest = {
  tenantId: number;
  planCode: string;
  region: string;
  currency: string;
  amountCents: number;
  paymentMethod?: string;
};

export type CheckoutResult = {
  provider: string;
  providerRef: string;
  billingStatus: BillingStatus;
  region: string;
  currency: string;
  amountCents: number;
};

export interface BillingGateway {
  checkout(req: CheckoutRequest): Promise<CheckoutResult>;
}

const REGION_GATEWAY: Record<string, string> = {
  IR: 'zarinpal-sim',
  TR: 'iyzico-sim',
  EU: 'stripe-eu-sim',
  US: 'stripe-us-sim',
  GB: 'stripe-uk-sim',
};

/**
 * Pluggable simulated regional billing gateway. Immediately activates free
 * tiers or simulated card/gateway checkouts, returning a traceable provider ref.
 */
export class SimulatedRegionalBillingGateway implements BillingGateway {
  async checkout(req: CheckoutRequest): Promise<CheckoutResult> {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ALLOW_SIMULATED_BILLING !== 'true'
    ) {
      throw new ForbiddenError(
        'Simulated billing gateway is disabled in production; configure a real provider',
      );
    }

    const provider = REGION_GATEWAY[req.region.toUpperCase()] ?? 'stripe-global-sim';
    const providerRef = `${provider}_${ulid()}`;
    const billingStatus: BillingStatus =
      req.paymentMethod === 'pending_invoice' && req.amountCents > 0 ? 'pending_payment' : 'active';

    return {
      provider,
      providerRef,
      billingStatus,
      region: req.region.toUpperCase(),
      currency: req.currency.toUpperCase(),
      amountCents: req.amountCents,
    };
  }
}
