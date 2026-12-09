import { resolveSupportedLocale, t, toIntlLocale } from '../../../i18n';
import type { Plan, Tenant } from '../../domain/entities';
import type { Price, RegionalPrice } from '../../domain/value-objects';

export type ResolvedPrice = RegionalPrice & {
  region: string;
  formatted: string;
  billingPeriodLabel: string;
};

const ZERO_DECIMAL_CURRENCIES = new Set(['IRR', 'JPY', 'KRW', 'VND']);

/**
 * Resolves predictable regional/currency pricing for a plan based on explicit
 * region, tenant metadata.region, or tenant locale country subtag.
 */
export class RegionalPricingService {
  resolveRegion(tenant: Pick<Tenant, 'locale' | 'metadata'>, explicitRegion?: string | null): string {
    if (explicitRegion && explicitRegion.trim()) {
      return explicitRegion.trim().toUpperCase();
    }
    if (tenant.metadata && typeof tenant.metadata === 'object') {
      const metaRegion = (tenant.metadata as Record<string, unknown>).region;
      if (typeof metaRegion === 'string' && metaRegion.trim()) {
        return metaRegion.trim().toUpperCase();
      }
    }
    const loc = resolveSupportedLocale(tenant.locale);
    const parts = loc.split('_');
    const country = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'US';
    return country;
  }

  resolvePlanPrice(
    plan: Pick<Plan, 'price'>,
    tenant: Pick<Tenant, 'locale' | 'metadata'>,
    explicitRegion?: string | null,
    localeOverride?: string | null,
  ): ResolvedPrice | null {
    if (!plan.price) return null;
    const effectiveLocale = localeOverride ?? tenant.locale;
    const region = this.resolveRegion({ locale: effectiveLocale, metadata: tenant.metadata }, explicitRegion);
    const selected = this.pickPriceForRegion(plan.price, region);
    const formatted = this.formatPrice(selected, effectiveLocale);
    const periodKey = selected.billingPeriod === 'year' ? 'billingPeriodYear' : 'billingPeriodMonth';
    return {
      ...selected,
      region,
      formatted,
      billingPeriodLabel: t(periodKey, effectiveLocale),
    };
  }

  private pickPriceForRegion(price: Price, region: string): RegionalPrice {
    const regional = price.regionalPrices?.[region];
    if (regional) return regional;
    return {
      currency: price.currency,
      amountCents: price.amountCents,
      billingPeriod: price.billingPeriod,
    };
  }

  formatPrice(price: RegionalPrice, locale?: string | null): string {
    const loc = toIntlLocale(locale);
    const currency = price.currency.toUpperCase();
    const majorAmount = ZERO_DECIMAL_CURRENCIES.has(currency) ? price.amountCents : price.amountCents / 100;
    try {
      return new Intl.NumberFormat(loc, {
        style: 'currency',
        currency,
        maximumFractionDigits: ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2,
      }).format(majorAmount);
    } catch {
      return `${majorAmount} ${currency}`;
    }
  }
}
