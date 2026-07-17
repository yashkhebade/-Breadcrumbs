# Breadcrumbs

Breadcrumbs is a structured, append-only task ledger for AI agents. It solves a specific problem: agents re-derive context from scratch every session, and agent-to-agent handoffs lose state because they're passed as lossy prose summaries instead of structured data. Breadcrumbs replaces that with one canonical artifact — a "trail" of "breadcrumbs" that both the current agent and the next one read and write to directly.

## Getting Started
You can use Breadcrumbs in any project without installing it globally by using `npx`:

```bash
npx breadcrumbs init "Build a new payment gateway"
npx breadcrumbs onboard
```

> **Note**: `breadcrumbs onboard` appends the Breadcrumbs protocol rules to your `AGENTS.md` or `CLAUDE.md` file to guide AI agents on how to use the ledger.

## Sync & History (Git-Native)
Breadcrumbs uses your existing Git repository for free synchronization and history! **Do not gitignore the `.breadcrumbs/` folder.**
Instead, you should commit `.breadcrumbs/trail.json` and the root-level `TRAIL.md` right alongside your code.  

Running `breadcrumbs init` automatically configures a custom Git merge driver in your local `.git/config` and `.gitattributes`. This means if two agents (or an agent and a human) work on different branches and add facts or decisions to the trail, Breadcrumbs automatically resolves conflicts by merging the JSON structure intelligently when you `git merge`, rather than throwing standard text conflict markers!

## Known Limitations
> **Concurrent Writes**: Breadcrumbs is optimized for single-writer (single agent) sessions per branch. Cross-branch merges are handled safely by the custom Git merge driver, but simultaneous writes to the exact same `trail.json` file within the same branch may result in race conditions.
