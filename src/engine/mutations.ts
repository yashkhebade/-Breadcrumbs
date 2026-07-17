import { Trail, trailSchema, Breadcrumb, breadcrumbSchema } from '../schema/trail.js';
import { generateTrailId, generateBreadcrumbId } from '../utils/id.js';
import { nowIso } from '../utils/time.js';

export function createTrail(objective: string): Trail {
  const now = nowIso();
  const trail: Trail = {
    version: "1.0",
    trail_id: generateTrailId(),
    objective,
    created_at: now,
    updated_at: now,
    status: "active",
    breadcrumbs: [],
  };

  return trailSchema.parse(trail);
}

export type NewBreadcrumbInput = Pick<Breadcrumb, "type" | "content" | "confidence" | "source" | "refs" | "created_by">;

export function addBreadcrumb(trail: Trail, input: NewBreadcrumbInput): Trail {
  const now = nowIso();
  
  const newBreadcrumb: Breadcrumb = {
    id: generateBreadcrumbId(),
    type: input.type,
    content: input.content,
    confidence: input.confidence,
    source: input.source,
    refs: input.refs,
    created_by: input.created_by,
    status: "active",
    created_at: now,
    updated_at: now,
  };

  const validatedBreadcrumb = breadcrumbSchema.parse(newBreadcrumb);

  const updatedTrail: Trail = {
    ...trail,
    breadcrumbs: [...trail.breadcrumbs, validatedBreadcrumb],
    updated_at: now,
  };

  return trailSchema.parse(updatedTrail);
}

export function updateBreadcrumbStatus(trail: Trail, id: string, status: Breadcrumb["status"]): Trail {
  const now = nowIso();
  
  let found = false;
  const updatedBreadcrumbs = trail.breadcrumbs.map((b) => {
    if (b.id === id) {
      found = true;
      return { ...b, status, updated_at: now };
    }
    return b;
  });

  if (!found) {
    throw new Error(`Breadcrumb with id '${id}' not found in trail.`);
  }

  const updatedTrail: Trail = {
    ...trail,
    breadcrumbs: updatedBreadcrumbs,
    updated_at: now,
  };

  return trailSchema.parse(updatedTrail);
}
