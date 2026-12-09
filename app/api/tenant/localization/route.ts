import {
  formatTimestamp,
  isValidTimezone,
  resolveSupportedLocale,
  SUPPORTED_LOCALES,
} from '../../../../i18n';
import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import { NotFoundError, ValidationError } from '../../../../src/lib/errors';
import { authenticateRequest, handleApiError, parseJsonBody } from '../../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'tenant:read');
    locale = loc.locale;

    const tenant = await app.repos.tenants.findById(auth.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');

    return Response.json({
      tenantId: tenant.id,
      locale: tenant.locale,
      timezone: tenant.timezone,
      effectiveLocale: loc.locale,
      effectiveTimezone: loc.timezone,
      supportedLocales: SUPPORTED_LOCALES,
      currentTimeLocal: formatTimestamp(new Date().toISOString(), loc.locale, loc.timezone),
    });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'tenant:write');
    locale = loc.locale;

    const body = await parseJsonBody(request);
    const patch: { locale?: string; timezone?: string } = {};

    if (body.locale !== undefined) {
      if (typeof body.locale !== 'string' || !body.locale.trim()) {
        throw new ValidationError('locale must be a non-empty string');
      }
      const normalized = body.locale.trim().replace(/-/g, '_');
      const resolved = resolveSupportedLocale(normalized);
      if (!SUPPORTED_LOCALES.includes(resolved) || normalized.toLowerCase().slice(0, 2) !== resolved.slice(0, 2)) {
        throw new ValidationError(`Unsupported locale; supported: ${SUPPORTED_LOCALES.join(', ')}`);
      }
      patch.locale = resolved;
    }

    if (body.timezone !== undefined) {
      if (typeof body.timezone !== 'string' || !isValidTimezone(body.timezone)) {
        throw new ValidationError('Invalid IANA timezone');
      }
      patch.timezone = body.timezone.trim();
    }

    if (patch.locale === undefined && patch.timezone === undefined) {
      throw new ValidationError('At least one of locale or timezone is required');
    }

    const updated = await app.repos.tenants.updateLocalization(auth.tenantId, patch);
    if (!updated) throw new NotFoundError('Tenant not found');

    return Response.json({
      tenantId: updated.id,
      locale: updated.locale,
      timezone: updated.timezone,
      currentTimeLocal: formatTimestamp(new Date().toISOString(), updated.locale, updated.timezone),
    });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
