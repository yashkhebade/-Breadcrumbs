# Breadcrumbs

Breadcrumbs is a structured, append-only task ledger for AI agents. It solves a specific problem: agents re-derive context from scratch every session, and agent-to-agent handoffs lose state because they're passed as lossy prose summaries instead of structured data. Breadcrumbs replaces that with one canonical artifact — a "trail" of "breadcrumbs" that both the current agent and the next one read and write to directly.
