import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import * as lockfile from 'proper-lockfile';
import { Trail, trailSchema } from '../schema/trail.js';
import { renderMarkdown } from '../engine/render.js';

export function findBreadcrumbsDir(startDir: string = process.cwd()): string | null {
  let currentDir = startDir;
  
  while (true) {
    const candidate = path.join(currentDir, '.breadcrumbs');
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
    
    const parent = path.dirname(currentDir);
    if (parent === currentDir || currentDir === os.homedir()) {
      break; // Reached filesystem root or home dir
    }
    currentDir = parent;
  }
  
  return null;
}

export function loadTrail(dir?: string): Trail {
  const bcDir = dir ?? findBreadcrumbsDir();
  if (!bcDir) {
    throw new Error("No .breadcrumbs/ directory found in the current or parent directories. Run 'breadcrumbs init' first.");
  }
  
  const trailPath = path.join(bcDir, 'trail.json');
  if (!fs.existsSync(trailPath)) {
    throw new Error(`Trail file not found at ${trailPath}`);
  }
  
  const rawData = fs.readFileSync(trailPath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(rawData);
  } catch (err) {
    throw new Error(`Failed to parse trail.json: ${err}`);
  }
  
  return trailSchema.parse(parsed);
}

export async function withLock<T>(bcDir: string, fn: () => Promise<T>): Promise<T> {
  const trailPath = path.join(bcDir, 'trail.json');
  // If file doesn't exist yet, we can't lock it with proper-lockfile natively without creating it or locking the dir.
  // We'll lock the directory instead for broader safety.
  const release = await lockfile.lock(bcDir, { retries: { retries: 5, minTimeout: 100 } });
  try {
    return await fn();
  } finally {
    await release();
  }
}

export function saveTrail(bcDir: string, trail: Trail): void {
  // Validate before writing to avoid persisting malformed state
  const validatedTrail = trailSchema.parse(trail);
  
  const trailPath = path.join(bcDir, 'trail.json');
  const projectRoot = path.dirname(bcDir);
  const mdPath = path.join(projectRoot, 'TRAIL.md');
  
  // Write atomically to temp file first
  const tmpTrailPath = trailPath + '.tmp';
  const tmpMdPath = mdPath + '.tmp';

  fs.writeFileSync(tmpTrailPath, JSON.stringify(validatedTrail, null, 2), 'utf8');
  fs.renameSync(tmpTrailPath, trailPath);
  
  const mdContent = renderMarkdown(validatedTrail);
  fs.writeFileSync(tmpMdPath, mdContent, 'utf8');
  fs.renameSync(tmpMdPath, mdPath);
}
