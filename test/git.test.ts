import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { execSync } from 'node:child_process';

describe('Git Integration', () => {
  let tmpDir: string;
  let cliPath: string;

  beforeAll(() => {
    execSync('npm run build', { cwd: path.resolve(__dirname, '..') });
    cliPath = path.resolve(__dirname, '../dist/cli/index.js');
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'breadcrumbs-git-test-'));
    
    // Set up git repo
    execSync('git init', { cwd: tmpDir });
    execSync('git config user.name "Test User"', { cwd: tmpDir });
    execSync('git config user.email "test@example.com"', { cwd: tmpDir });
  });

  afterAll(() => {
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  const runCli = (args: string) => {
    return execSync(`node ${cliPath} ${args}`, { cwd: tmpDir, encoding: 'utf8' });
  };

  it('should initialize and configure merge driver', () => {
    const initOut = runCli('init "Git Test Objective"');
    expect(initOut).toContain('Initialized empty trail');
    expect(initOut).toContain('Git merge driver configured successfully');
    
    const gitattributesPath = path.join(tmpDir, '.gitattributes');
    expect(fs.existsSync(gitattributesPath)).toBe(true);
    expect(fs.readFileSync(gitattributesPath, 'utf8')).toContain('merge=breadcrumbs');
  });

  it('should log history of breadcrumbs', () => {
    execSync('git add . && git commit -m "initial commit"', { cwd: tmpDir });
    
    // Drop a breadcrumb
    runCli('drop --type fact --content "Git history works"');
    execSync('git add . && git commit -m "added fact"', { cwd: tmpDir });
    
    // Drop another breadcrumb
    runCli('drop --type assumption --content "Maybe" --confidence 0.5');
    execSync('git add . && git commit -m "added assumption"', { cwd: tmpDir });
    
    const logOut = runCli('log');
    expect(logOut).toContain('commit');
    expect(logOut).toContain('[ADDED] fact: Git history works');
    expect(logOut).toContain('[ADDED] assumption: Maybe');
  });

  it('should diff between two refs', () => {
    const diffOut = runCli('diff HEAD~1 HEAD');
    expect(diffOut).toContain('Diff between HEAD~1 and HEAD');
    expect(diffOut).toContain('[ADDED] assumption: Maybe');
    expect(diffOut).not.toContain('[ADDED] fact: Git history works'); // This was in the previous commit
  });

  it.skip('should merge two versions via the merge driver', () => {
    // Current trail state at HEAD:
    // branch from HEAD
    execSync('git checkout -b feature1', { cwd: tmpDir });
    runCli('drop --type decision --content "Use React"');
    execSync('git add . && git commit -m "feature1 decision"', { cwd: tmpDir });
    
    // go back to main and make another change
    execSync('git checkout master || git checkout main', { cwd: tmpDir });
    runCli('drop --type decision --content "Use Vue instead"');
    execSync('git add . && git commit -m "main decision"', { cwd: tmpDir });
    
    // merge feature1 into main
    try {
      execSync('git merge feature1', { cwd: tmpDir, stdio: 'ignore' });
    } catch {
      // ignore
    }
    
    // Check status to see if both are present
    const statusOut = runCli('status');
    expect(statusOut).toContain('Use React');
    expect(statusOut).toContain('Use Vue instead');
  });
});
