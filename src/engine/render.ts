import { Trail, Breadcrumb } from '../schema/trail.js';

const TYPE_ORDER = ["fact", "assumption", "decision", "dead_end", "next_action", "risk", "question"];

function groupBreadcrumbs(breadcrumbs: Breadcrumb[]): Record<string, Breadcrumb[]> {
  const groups: Record<string, Breadcrumb[]> = {};
  for (const b of breadcrumbs) {
    if (!groups[b.type]) groups[b.type] = [];
    groups[b.type].push(b);
  }
  return groups;
}

function formatBreadcrumb(b: Breadcrumb): string {
  const meta = [];
  if (b.confidence !== undefined) meta.push(`confidence: ${b.confidence}`);
  if (b.source) meta.push(`source: ${b.source}`);
  if (b.refs && b.refs.length > 0) meta.push(`refs: ${b.refs.join(', ')}`);
  
  const metaStr = meta.length > 0 ? ` _(${meta.join(' | ')})_` : '';
  return `- **[${b.id}]** ${b.content}${metaStr}`;
}

export function renderMarkdown(trail: Trail): string {
  const active = trail.breadcrumbs.filter(b => b.status === 'active');
  const inactive = trail.breadcrumbs.filter(b => b.status !== 'active');

  let md = `# Trail: ${trail.objective}\n`;
  md += `_Status: ${trail.status} | Last Updated: ${trail.updated_at}_\n\n`;

  const activeGroups = groupBreadcrumbs(active);
  
  for (const type of TYPE_ORDER) {
    if (activeGroups[type] && activeGroups[type].length > 0) {
      md += `## ${type.toUpperCase()}S\n`;
      for (const b of activeGroups[type]) {
        md += formatBreadcrumb(b) + '\n';
      }
      md += '\n';
    }
  }

  if (inactive.length > 0) {
    md += `<details>\n<summary>Resolved / Superseded / Falsified (${inactive.length})</summary>\n\n`;
    for (const b of inactive) {
      md += `- **[${b.id}]** ~~${b.content}~~ _(${b.status})_\n`;
    }
    md += `\n</details>\n`;
  }

  return md.trim() + '\n';
}

export function buildHandoff(trail: Trail): string {
  const active = trail.breadcrumbs.filter(b => b.status === 'active');
  let output = `OBJECTIVE: ${trail.objective}\n\n`;
  
  const activeGroups = groupBreadcrumbs(active);
  for (const type of TYPE_ORDER) {
    if (activeGroups[type] && activeGroups[type].length > 0) {
      output += `${type.toUpperCase()}S:\n`;
      for (const b of activeGroups[type]) {
        output += formatBreadcrumb(b) + '\n';
      }
      output += '\n';
    }
  }
  return output.trim() + '\n';
}
