import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { execSync } from 'node:child_process';

describe('CLI Integration', () => {
  let tmpDir: string;
  let cliPath: string;

  beforeAll(() => {
    // Build the project first so we can test the dist/cli/index.js
    execSync('npm run build', { cwd: path.resolve(__dirname, '..') });
    
    cliPath = path.resolve(__dirname, '../dist/cli/index.js');
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'breadcrumbs-test-'));
  });

  afterAll(() => {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  const runCli = (args: string) => {
    return execSync(`node ${cliPath} ${args}`, { cwd: tmpDir, encoding: 'utf8' });
  };

  it('should run init, drop, status, resolve, handoff successfully', () => {
    // 1. init
    const initOut = runCli('init "Integration Test Objective"');
    expect(initOut).toContain('Initialized empty trail');
    expect(fs.existsSync(path.join(tmpDir, '.breadcrumbs', 'trail.json'))).toBe(true);

    // 2. drop
    const dropOut = runCli('drop --type fact --content "We are testing"');
    expect(dropOut).toContain('Dropped [');
    
    // Extract ID
    const match = dropOut.match(/Dropped \[([a-zA-Z0-9_-]+)\]/);
    expect(match).toBeTruthy();
    const id = match![1];

    // 3. status
    const statusOut = runCli('status');
    expect(statusOut).toContain('Integration Test Objective');
    expect(statusOut).toContain('We are testing');

    // 4. resolve
    const resolveOut = runCli(`resolve ${id} --status resolved`);
    expect(resolveOut).toContain(`Updated breadcrumb [${id}] to resolved`);

    // 5. handoff
    const handoffOut = runCli('handoff');
    // Once resolved, it should not be in the handoff view (which only shows active)
    expect(handoffOut).not.toContain('We are testing');
    
    // Check if TRAIL.md is generated
    const mdPath = path.join(tmpDir, '.breadcrumbs', 'TRAIL.md');
    expect(fs.existsSync(mdPath)).toBe(true);
    const mdContent = fs.readFileSync(mdPath, 'utf8');
    expect(mdContent).toContain('<details>');
    expect(mdContent).toContain('We are testing');
  });

  it('should find .breadcrumbs from a subdirectory', () => {
    // create a subdirectory
    const subDir = path.join(tmpDir, 'subdir');
    fs.mkdirSync(subDir);
    
    // drop a breadcrumb from subdirectory
    const dropOut = execSync(`node ${cliPath} drop --type fact --content "Subdir fact"`, { cwd: subDir, encoding: 'utf8' });
    expect(dropOut).toContain('Dropped [');
    
    // Check main TRAIL.md
    const mdPath = path.join(tmpDir, '.breadcrumbs', 'TRAIL.md');
    const mdContent = fs.readFileSync(mdPath, 'utf8');
    expect(mdContent).toContain('Subdir fact');
  });
});
