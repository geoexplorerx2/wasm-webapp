import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import type { Subscription } from '../../../../src/domain/entities';
import { mapRateLimit, mapRetryPolicy } from '../../../../src/infrastructure/db/json-mappers';
import { NotFoundError, ValidationError } from '../../../../src/lib/errors';
import {
  authenticateRequest,
  handleApiError,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../src/presentation/api-helpers';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'subscriptions:read');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'subscription id');
    const item = await app.repos.subscriptions.findById(id);
    if (!item || item.tenantId !== auth.tenantId) {
      throw new NotFoundError('Subscription not found');
    }
    return Response.json(item);
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'subscriptions:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'subscription id');
    const body = await parseJsonBody(request);

    const patch: Partial<
      Omit<Subscription, 'id' | 'tenantId' | 'endpointId' | 'destinationId' | 'createdAt' | 'updatedAt'>
    > = {};

    if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
    if (body.filterRuleId !== undefined) {
      if (body.filterRuleId === null) {
        patch.filterRuleId = null;
      } else if (typeof body.filterRuleId === 'number') {
        const rule = await app.repos.rules.findById(body.filterRuleId);
        if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid filterRuleId');
        patch.filterRuleId = body.filterRuleId;
      }
    }
    if (body.validationRuleId !== undefined) {
      if (body.validationRuleId === null) {
        patch.validationRuleId = null;
      } else if (typeof body.validationRuleId === 'number') {
        const rule = await app.repos.rules.findById(body.validationRuleId);
        if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid validationRuleId');
        patch.validationRuleId = body.validationRuleId;
      }
    }
    if (body.transformRuleId !== undefined) {
      if (body.transformRuleId === null) {
        patch.transformRuleId = null;
      } else if (typeof body.transformRuleId === 'number') {
        const rule = await app.repos.rules.findById(body.transformRuleId);
        if (!rule || rule.tenantId !== auth.tenantId || rule.kind !== 'transform') {
          throw new ValidationError('Invalid transformRuleId');
        }
        patch.transformRuleId = body.transformRuleId;
      }
    }
    if (body.retryPolicy !== undefined) {
      patch.retryPolicy = body.retryPolicy === null ? null : mapRetryPolicy(body.retryPolicy);
    }
    if (body.rateLimit !== undefined) {
      patch.rateLimit = mapRateLimit(body.rateLimit);
    }

    const updated = await app.repos.subscriptions.update(id, auth.tenantId, patch);
    if (!updated) throw new NotFoundError('Subscription not found');
    return Response.json(updated);
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'subscriptions:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'subscription id');
    const deleted = await app.repos.subscriptions.delete(id, auth.tenantId);
    if (!deleted) throw new NotFoundError('Subscription not found');
    return Response.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
