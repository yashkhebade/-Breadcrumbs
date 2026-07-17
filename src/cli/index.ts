#!/usr/bin/env node

import { Command } from 'commander';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { findBreadcrumbsDir, loadTrail, saveTrail, withLock } from '../store/index.js';
import { createTrail, addBreadcrumb, updateBreadcrumbStatus } from '../engine/mutations.js';
import { buildHandoff } from '../engine/render.js';
import { breadcrumbTypeSchema, breadcrumbStatusSchema } from '../schema/trail.js';

const program = new Command();

program
  .name('breadcrumbs')
  .description('A structured, append-only task ledger for AI agents.')
  .version('0.1.0');

function getStoreDirOrDie(): string {
  const dir = findBreadcrumbsDir();
  if (!dir) {
    console.error("Error: No .breadcrumbs/ directory found. Run 'breadcrumbs init' first.");
    process.exit(1);
  }
  return dir;
}

program
  .command('init')
  .description('Initialize a new .breadcrumbs trail')
  .argument('[objective]', 'The objective of the trail')
  .action(async (objective?: string) => {
    const cwd = process.cwd();
    const bcDir = path.join(cwd, '.breadcrumbs');
    
    if (fs.existsSync(bcDir)) {
      console.error("Error: .breadcrumbs/ already exists in this directory.");
      process.exit(1);
    }

    let finalObjective = objective;
    if (!finalObjective) {
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
      finalObjective = await new Promise<string>((resolve) => {
        rl.question("Enter trail objective: ", (answer) => {
          rl.close();
          resolve(answer.trim());
        });
      });
    }

    if (!finalObjective) {
      console.error("Error: Objective is required.");
      process.exit(1);
    }

    fs.mkdirSync(bcDir);
    const newTrail = createTrail(finalObjective);
    saveTrail(bcDir, newTrail);
    console.log(`Initialized empty trail in ${bcDir}`);

    const { setupMergeDriver } = await import('../engine/git.js');
    setupMergeDriver(bcDir);
  });

program
  .command('drop')
  .description('Add a new breadcrumb')
  .requiredOption('--type <type>', 'Breadcrumb type (fact, assumption, dead_end, decision, next_action, risk, question)')
  .requiredOption('--content <text>', 'The breadcrumb text')
  .option('--confidence <number>', 'Confidence (0.0-1.0), required for assumption')
  .option('--source <text>', 'Source of the breadcrumb')
  .option('--refs <list>', 'Comma separated list of references')
  .action(async (options) => {
    const dir = getStoreDirOrDie();
    
    const parsedType = breadcrumbTypeSchema.safeParse(options.type);
    if (!parsedType.success) {
      console.error(`Error: Invalid type. Must be one of: ${breadcrumbTypeSchema.options.join(', ')}`);
      process.exit(1);
    }

    const type = parsedType.data;
    
    let confidence: number | undefined;
    if (options.confidence !== undefined) {
      confidence = parseFloat(options.confidence);
      if (isNaN(confidence) || confidence < 0 || confidence > 1) {
        console.error("Error: --confidence must be a number between 0.0 and 1.0");
        process.exit(1);
      }
    }

    if (type === 'assumption' && confidence === undefined) {
      console.error("Error: --confidence is required when type is 'assumption'");
      process.exit(1);
    }

    let refs: string[] | undefined;
    if (options.refs) {
      refs = options.refs.split(',').map((r: string) => r.trim()).filter(Boolean);
    }

    try {
      await withLock(dir, async () => {
        let trail = loadTrail(dir);
        trail = addBreadcrumb(trail, {
          type,
          content: options.content,
          confidence,
          source: options.source,
          refs,
        });
        saveTrail(dir, trail);
        
        const newBreadcrumb = trail.breadcrumbs[trail.breadcrumbs.length - 1];
        console.log(`Dropped [${newBreadcrumb.id}]`);
      });
    } catch (err: unknown) {
      console.error(`Error dropping breadcrumb: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('status')
  .description('Print active breadcrumbs')
  .action(() => {
    const dir = getStoreDirOrDie();
    try {
      const trail = loadTrail(dir);
      // We can just use buildHandoff or similar, but the requirements said:
      // "Print active breadcrumbs grouped by type, to stdout"
      // buildHandoff does exactly this.
      console.log(buildHandoff(trail));
    } catch (err: unknown) {
      console.error(`Error reading status: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('resolve <id>')
  .description('Update a breadcrumb status')
  .requiredOption('--status <status>', 'Status (active, falsified, superseded, resolved)')
  .action(async (id, options) => {
    const dir = getStoreDirOrDie();
    const parsedStatus = breadcrumbStatusSchema.safeParse(options.status);
    if (!parsedStatus.success) {
      console.error(`Error: Invalid status. Must be one of: ${breadcrumbStatusSchema.options.join(', ')}`);
      process.exit(1);
    }

    try {
      await withLock(dir, async () => {
        let trail = loadTrail(dir);
        trail = updateBreadcrumbStatus(trail, id, parsedStatus.data);
        saveTrail(dir, trail);
        console.log(`Updated breadcrumb [${id}] to ${parsedStatus.data}`);
      });
    } catch (err: unknown) {
      console.error(`Error resolving breadcrumb: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('handoff')
  .description('Print handoff formatted view')
  .action(() => {
    const dir = getStoreDirOrDie();
    try {
      const trail = loadTrail(dir);
      console.log(buildHandoff(trail));
    } catch (err: unknown) {
      console.error(`Error building handoff: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('render')
  .description('Regenerate TRAIL.md from trail.json')
  .action(async () => {
    const dir = getStoreDirOrDie();
    try {
      await withLock(dir, async () => {
        const trail = loadTrail(dir);
        saveTrail(dir, trail); // saveTrail naturally rewrites both JSON and Markdown
        const projectRoot = path.dirname(dir);
        console.log(`Regenerated ${path.join(projectRoot, 'TRAIL.md')}`);
      });
    } catch (err: unknown) {
      console.error(`Error rendering: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('onboard')
  .description('Add breadcrumbs protocol to AGENTS.md or CLAUDE.md')
  .action(() => {
    const cwd = process.cwd();
    // Use path relative to dist/cli/index.js to find the template
    const templatePath = path.resolve(__dirname, '../../templates/AGENTS.md.template');
    let template = '';
    try {
      template = fs.readFileSync(templatePath, 'utf8');
    } catch (err: unknown) {
      console.error(`Error reading template: ${(err as Error).message}`);
      process.exit(1);
    }

    const agentsMd = path.join(cwd, 'AGENTS.md');
    const claudeMd = path.join(cwd, 'CLAUDE.md');
    let targetFile = agentsMd;

    if (fs.existsSync(claudeMd)) {
      targetFile = claudeMd;
    }

    if (fs.existsSync(targetFile)) {
      const content = fs.readFileSync(targetFile, 'utf8');
      if (content.includes('<!-- breadcrumbs-protocol-v1 -->')) {
        console.log(`Protocol already exists in ${path.basename(targetFile)}`);
        return;
      }
      fs.appendFileSync(targetFile, '\n\n' + template, 'utf8');
      console.log(`Appended protocol to ${path.basename(targetFile)}`);
    } else {
      fs.writeFileSync(targetFile, template, 'utf8');
      console.log(`Created AGENTS.md with protocol`);
    }
  });

program
  .command('log')
  .description('Show history of breadcrumbs evolution')
  .action(async () => {
    const dir = getStoreDirOrDie();
    try {
      const { getGitLog } = await import('../engine/git.js');
      console.log(getGitLog(dir));
    } catch (err: unknown) {
      console.error(`Error showing log: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('diff <ref1> <ref2>')
  .description('Show structured diff between two git refs')
  .action(async (ref1, ref2) => {
    const dir = getStoreDirOrDie();
    try {
      const { getGitDiff } = await import('../engine/git.js');
      console.log(getGitDiff(dir, ref1, ref2));
    } catch (err: unknown) {
      console.error(`Error showing diff: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('check')
  .description('Run intelligence layer over trail to find anomalies')
  .action(async () => {
    const dir = getStoreDirOrDie();
    try {
      const trail = loadTrail(dir);
      const { checkTrail } = await import('../engine/intelligence.js');
      console.log('Analyzing trail with AI...');
      const anomalies = await checkTrail(trail);
      
      if (anomalies.length === 0) {
        console.log('No anomalies found!');
        return;
      }
      
      for (const a of anomalies) {
        console.log(`[${a.severity.toUpperCase()}] ${a.message}`);
        if (a.related_ids && a.related_ids.length > 0) {
          console.log(`  Related IDs: ${a.related_ids.join(', ')}`);
        }
      }
    } catch (err: unknown) {
      console.error(`Check failed: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('compress')
  .description('Compress older or resolved breadcrumbs into summaries using AI')
  .option('--apply', 'Actually apply the compressions to the trail (Dry Run by default)')
  .action(async (options) => {
    const dir = getStoreDirOrDie();
    try {
      const trail = loadTrail(dir);
      const { compressTrail } = await import('../engine/intelligence.js');
      
      console.log('Analyzing trail for compression opportunities...');
      const ops = await compressTrail(trail);
      
      if (ops.length === 0) {
        console.log('No compression opportunities found.');
        return;
      }
      
      let removedCount = 0;
      console.log('\n--- Proposed Compressions ---\n');
      for (const op of ops) {
        console.log(`[SUMMARY] ${op.summary_breadcrumb.type}: ${op.summary_breadcrumb.content}`);
        console.log(`  Replacing IDs: ${op.target_ids.join(', ')}\n`);
        removedCount += op.target_ids.length;
      }
      
      console.log(`\nProposed to compress ${removedCount} breadcrumbs into ${ops.length} summaries (Net reduction: ${removedCount - ops.length} items).`);
      
      if (!options.apply) {
        console.log('\nThis was a DRY RUN. To apply these compressions, run with --apply');
      } else {
        const { applyCompressions } = await import('../engine/mutations.js');
        await withLock(dir, async () => {
          // Re-load trail under lock to ensure it hasn't changed
          const safeTrail = loadTrail(dir);
          const newTrail = applyCompressions(safeTrail, ops);
          saveTrail(dir, newTrail);
          console.log('\nCompressions successfully applied!');
        });
      }
    } catch (err: unknown) {
      console.error(`Compression failed: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program
  .command('mcp')
  .description('Run the MCP stdio server')
  .action(async () => {
    const { runMcpServer } = await import('../mcp/index.js');
    await runMcpServer();
  });

program.parse(process.argv);
