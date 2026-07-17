# Breadcrumbs

Breadcrumbs is a structured, append-only task ledger for AI agents. It solves a specific problem: agents re-derive context from scratch every session, and agent-to-agent handoffs lose state because they're passed as lossy prose summaries instead of structured data. Breadcrumbs replaces that with one canonical artifact — a "trail" of "breadcrumbs" that both the current agent and the next one read and write to directly.

## Getting Started
You can use Breadcrumbs in any project without installing it globally by using `npx`:

```bash
npx breadcrumbs init "Build a new payment gateway"
npx breadcrumbs onboard
```

## Sync & History (Git-Native)
Breadcrumbs uses your existing Git repository for free synchronization and history! **Do not gitignore the `.breadcrumbs/` folder.**
Instead, you should commit `.breadcrumbs/trail.json` and `.breadcrumbs/TRAIL.md` right alongside your code. 

When you merge branches, Breadcrumbs automatically resolves conflicts using a custom merge driver that unions your breadcrumbs and keeps the latest updates.
