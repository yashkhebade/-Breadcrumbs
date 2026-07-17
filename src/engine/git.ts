import { execSync, execFileSync } from 'node:child_process';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Trail } from '../schema/trail.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function setupMergeDriver(bcDir: string) {
  const projectRoot = path.dirname(bcDir);
  try {
    execSync('git rev-parse --is-inside-work-tree', { cwd: projectRoot, stdio: 'ignore' });
    const driverScript = path.resolve(__dirname, '../../bin/merge-driver.js');
    execSync(`git config merge.breadcrumbs.driver "node ${driverScript.replace(/\\/g, '/')} %A %O %B"`, { cwd: projectRoot });
    execSync(`git config merge.breadcrumbs.name "Breadcrumbs custom merge driver"`, { cwd: projectRoot });
    
    const gitattributesPath = path.join(projectRoot, '.gitattributes');
    const attrLine = '.breadcrumbs/trail.json merge=breadcrumbs\n';
    
    if (fs.existsSync(gitattributesPath)) {
      const content = fs.readFileSync(gitattributesPath, 'utf8');
      if (!content.includes('merge=breadcrumbs')) {
        fs.appendFileSync(gitattributesPath, '\n' + attrLine);
      }
    } else {
      fs.writeFileSync(gitattributesPath, attrLine);
    }

    console.log("Git merge driver configured successfully.");
    console.log("REMINDER: Do not gitignore .breadcrumbs/ — it should be committed!");
  } catch {
    // Ignore
  }
}

function getTrailAtRef(projectRoot: string, ref: string): Trail | null {
  try {
    const raw = execFileSync('git', ['show', `${ref}:.breadcrumbs/trail.json`], { cwd: projectRoot, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    return JSON.parse(raw) as Trail;
  } catch {
    return null;
  }
}

export function compareTrails(oldTrail: Trail | null, newTrail: Trail | null): string {
  if (!oldTrail && !newTrail) return "No trail found.";
  if (!oldTrail && newTrail) return `Trail initialized with objective: ${newTrail.objective}\n`;
  if (oldTrail && !newTrail) return "Trail deleted.\n";

  let out = '';
  
  const oldBc = new Map(oldTrail!.breadcrumbs.map(b => [b.id, b]));
  const newBc = new Map(newTrail!.breadcrumbs.map(b => [b.id, b]));

  for (const [id, b] of newBc.entries()) {
    if (!oldBc.has(id)) {
      out += `+ [ADDED] ${b.type}: ${b.content}\n`;
    } else {
      const ob = oldBc.get(id)!;
      if (ob.status !== b.status) {
        out += `~ [STATUS] ${b.type}: ${b.content} (${ob.status} -> ${b.status})\n`;
      }
      if (ob.content !== b.content) {
        out += `~ [EDITED] ${b.type}: ${ob.content} -> ${b.content}\n`;
      }
    }
  }

  for (const id of oldBc.keys()) {
    if (!newBc.has(id)) {
      out += `- [DELETED] (Unexpected, breadcrumbs should not be deleted) ID: ${id}\n`;
    }
  }

  return out || "No breadcrumbs changed.\n";
}

export function getGitLog(bcDir: string) {
  const projectRoot = path.dirname(bcDir);
  try {
    const logRaw = execFileSync('git', ['log', '--pretty=format:%H%x1f%s%x1f%an%x1f%ad', '--', '.breadcrumbs/trail.json'], { cwd: projectRoot, encoding: 'utf8' });
    const lines = logRaw.split('\n').filter(Boolean);
    
    let out = '';
    for (let i = 0; i < lines.length; i++) {
      const currentLine = lines[i];
      const nextLine = lines[i + 1];
      
      const [hash, msg, author, date] = currentLine.split('\x1f');
      out += `\ncommit ${hash}\nAuthor: ${author}\nDate: ${date}\n\n    ${msg}\n\n`;
      
      const newTrail = getTrailAtRef(projectRoot, hash);
      let oldTrail = null;
      if (nextLine) {
        const nextHash = nextLine.split('\x1f')[0];
        oldTrail = getTrailAtRef(projectRoot, nextHash);
      }
      
      out += compareTrails(oldTrail, newTrail);
    }
    return out;
  } catch (err) {
    throw new Error("Failed to get git log. " + (err as Error).message);
  }
}

export function getGitDiff(bcDir: string, ref1: string, ref2: string) {
  const projectRoot = path.dirname(bcDir);
  const oldTrail = getTrailAtRef(projectRoot, ref1);
  const newTrail = getTrailAtRef(projectRoot, ref2);
  
  let out = `Diff between ${ref1} and ${ref2}:\n\n`;
  out += compareTrails(oldTrail, newTrail);
  return out;
}
