import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import type { Rule, RuleKind } from '../../../../src/domain/entities';
import { NotFoundError, ValidationError } from '../../../../src/lib/errors';
import {
  authenticateRequest,
  handleApiError,
  parseJsonBody,
  parsePositiveIntId,
} from '../../../../src/presentation/api-helpers';

const VALID_KINDS = new Set<RuleKind>(['filter', 'validation', 'transform']);

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'rules:read');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'rule id');
    const item = await app.repos.rules.findById(id);
    if (!item || item.tenantId !== auth.tenantId) {
      throw new NotFoundError('Rule not found');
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
    const { app, auth, loc } = await authenticateRequest(request, 'rules:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'rule id');
    const body = await parseJsonBody(request);

    const patch: Partial<Omit<Rule, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>> = {};
    if (typeof body.name === 'string') {
      const name = body.name.trim();
      if (!name) throw new ValidationError('name cannot be empty');
      patch.name = name;
    }
    if (body.kind !== undefined) {
      if (typeof body.kind !== 'string' || !VALID_KINDS.has(body.kind as RuleKind)) {
        throw new ValidationError("kind must be 'filter', 'validation', or 'transform'");
      }
      patch.kind = body.kind as RuleKind;
    }
    if (body.expression !== undefined) {
      if (!body.expression || typeof body.expression !== 'object') {
        throw new ValidationError('expression must be a JSON object');
      }
      patch.expression = body.expression;
    }
    if (typeof body.schemaVersion === 'number') patch.schemaVersion = Math.trunc(body.schemaVersion);
    if (body.compiledArtifactKey !== undefined) {
      patch.compiledArtifactKey = typeof body.compiledArtifactKey === 'string' ? body.compiledArtifactKey : null;
    }

    const updated = await app.repos.rules.update(id, auth.tenantId, patch);
    if (!updated) throw new NotFoundError('Rule not found');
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
    const { app, auth, loc } = await authenticateRequest(request, 'rules:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'rule id');
    const deleted = await app.repos.rules.delete(id, auth.tenantId);
    if (!deleted) throw new NotFoundError('Rule not found');
    return Response.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
