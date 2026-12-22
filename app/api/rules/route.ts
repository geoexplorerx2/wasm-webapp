import { resolveRequestLocalization } from '../../../src/application/services/localization';
import type { RuleKind } from '../../../src/domain/entities';
import { ValidationError } from '../../../src/lib/errors';
import { authenticateRequest, handleApiError, parseJsonBody } from '../../../src/presentation/api-helpers';

const VALID_KINDS = new Set<RuleKind>(['filter', 'validation', 'transform']);

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'rules:read');
    locale = loc.locale;
    const kindParam = new URL(request.url).searchParams.get('kind');
    const kind = kindParam && VALID_KINDS.has(kindParam as RuleKind) ? (kindParam as RuleKind) : undefined;
    const items = await app.repos.rules.listByTenant(auth.tenantId, kind);
    return Response.json({ items });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function POST(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'rules:write');
    locale = loc.locale;
    const body = await parseJsonBody(request);

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const kind = typeof body.kind === 'string' ? body.kind : '';
    if (!name) throw new ValidationError('name is required');
    if (!VALID_KINDS.has(kind as RuleKind)) {
      throw new ValidationError("kind must be 'filter', 'validation', or 'transform'");
    }
    if (!body.expression || typeof body.expression !== 'object') {
      throw new ValidationError('expression must be a JSON object');
    }

    const created = await app.repos.rules.create({
      tenantId: auth.tenantId,
      name,
      kind: kind as RuleKind,
      expression: body.expression,
      schemaVersion: typeof body.schemaVersion === 'number' ? Math.trunc(body.schemaVersion) : 1,
      compiledArtifactKey: typeof body.compiledArtifactKey === 'string' ? body.compiledArtifactKey : null,
    });

    return Response.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
