#!/usr/bin/env node
/* global process, console */

import * as fs from 'node:fs';

/**
 * Breadcrumbs Git Merge Driver
 * Usage: node merge-driver.js <current> <base> <other>
 */

const currentPath = process.argv[2];
// const basePath = process.argv[3];
const otherPath = process.argv[4];

if (!currentPath || !otherPath) {
  console.error("Usage: node merge-driver.js <current> <base> <other>");
  process.exit(1);
}

try {
  const currentRaw = fs.readFileSync(currentPath, 'utf8');
  const otherRaw = fs.readFileSync(otherPath, 'utf8');

  const currentTrail = JSON.parse(currentRaw);
  const otherTrail = JSON.parse(otherRaw);

  const mergedBreadcrumbs = new Map();

  // Add all from current
  for (const b of currentTrail.breadcrumbs) {
    mergedBreadcrumbs.set(b.id, b);
  }

  // Merge from other
  for (const b of otherTrail.breadcrumbs) {
    const existing = mergedBreadcrumbs.get(b.id);
    if (!existing) {
      mergedBreadcrumbs.set(b.id, b);
    } else {
      const existingDate = new Date(existing.updated_at).getTime();
      const newDate = new Date(b.updated_at).getTime();
      if (newDate > existingDate) {
        console.error(`Warning: Conflict on breadcrumb ${b.id}. Keeping newer version from other branch.`);
        mergedBreadcrumbs.set(b.id, b);
      } else if (newDate < existingDate) {
        console.error(`Warning: Conflict on breadcrumb ${b.id}. Keeping newer version from current branch.`);
      } else {
        console.warn(`[Breadcrumbs Merge] Timestamp collision for breadcrumb "${b.id}". Defaulting to current branch (OURS).`);
      }
    }
  }

  // Determine latest trail updated_at and status
  const currentUpdated = new Date(currentTrail.updated_at).getTime();
  const otherUpdated = new Date(otherTrail.updated_at).getTime();
  
  const mergedTrail = {
    ...currentTrail,
    status: currentUpdated >= otherUpdated ? currentTrail.status : otherTrail.status,
    updated_at: currentUpdated >= otherUpdated ? currentTrail.updated_at : otherTrail.updated_at,
    breadcrumbs: Array.from(mergedBreadcrumbs.values())
  };

  fs.writeFileSync(currentPath, JSON.stringify(mergedTrail, null, 2), 'utf8');
  process.exit(0);
} catch (err) {
  console.error("Breadcrumbs JSON Merge failed:", err.message);
  console.error("Falling back to standard Git conflict markers...");
  
  try {
    const currentRaw = fs.readFileSync(currentPath, 'utf8');
    const otherRaw = fs.readFileSync(otherPath, 'utf8');
    
    // Inject standard git conflict markers so the user/GUI can resolve it manually
    const conflictText = `<<<<<<< HEAD\n${currentRaw}\n=======\n${otherRaw}\n>>>>>>> OTHER\n`;
    fs.writeFileSync(currentPath, conflictText, 'utf8');
    
    // Exit code 1 ensures Git knows there is an unresolved conflict
    process.exit(1);
  } catch (fallbackErr) {
    console.error("Fallback also failed:", fallbackErr.message);
    process.exit(1);
  }
}
