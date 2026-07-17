# Breadcrumbs Specification

## Problem Statement
Agents re-derive context from scratch every session, and agent-to-agent handoffs lose state because they're passed as lossy prose summaries instead of structured data. Breadcrumbs replaces that with one canonical artifact — a "trail" of "breadcrumbs" (verified facts, assumptions with confidence, dead ends, decisions, next actions) that both the current agent and the next one read and write to directly.

## Schema
See `src/schema/trail.ts` for the Zod definition.

### Trail
- `version`: "1.0" - Schema versioning.
- `trail_id`: string (uuid v4) - Unique identifier for the overall task trail.
- `objective`: string - The distilled goal (not the raw user prompt).
- `created_at`: string (ISO 8601) - When the trail was created.
- `updated_at`: string (ISO 8601) - When the trail was last modified.
- `status`: "active" | "blocked" | "completed" | "abandoned" - The high-level status of the objective.
- `breadcrumbs`: Breadcrumb[] - The ordered list of entries for this trail.

### Breadcrumb
- `id`: string - Short ID (e.g. nanoid).
- `type`: "fact" | "assumption" | "dead_end" | "decision" | "next_action" | "risk" | "question" - The category of this entry.
- `content`: string - The actual text of the entry.
- `confidence`: number (optional, required for assumption) - A 0.0-1.0 confidence score.
- `source`: string (optional) - Where this info came from (e.g. "verified: ran test suite").
- `status`: "active" | "falsified" | "superseded" | "resolved" - State of this entry.
- `refs`: string[] (optional) - Related file paths, URLs, or other breadcrumb ids.
- `created_by`: string (optional) - Agent or session identifier.
- `created_at`: string (ISO 8601) - Creation timestamp.
- `updated_at`: string (ISO 8601) - Last update timestamp.

## Design Decisions

1. **Local-first, file-based storage**
   `.breadcrumbs/` lives in the project directory like `.git/`. No server required to use it. This makes it usable standalone and genuinely zero-cost without complex infrastructure.

2. **One canonical JSON + one generated Markdown mirror**
   `trail.json` is the source of truth; `TRAIL.md` is auto-rendered from it on every write. An agent with *only* file-read access can still understand the trail by reading one file, allowing graceful degradation.

3. **Status over deletion**
   Nothing is ever deleted, only marked `falsified` / `superseded` / `resolved`. This enables historical context retention and contradiction detection, ensuring agents don't re-litigate a dead end.

## Non-goals for v1
- No real-time multi-writer locking.
- No semantic contradiction detection.
- No cloud sync.
