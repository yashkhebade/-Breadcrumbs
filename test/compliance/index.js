/* global console */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// import { generateText } from 'ai'; // Vercel AI SDK or similar could be used here

/**
 * Compliance Test Script
 * 
 * This script sets up a scratch project, runs `breadcrumbs onboard`, and instructs an AI 
 * agent to perform a task. It then checks if the agent naturally followed the protocol 
 * (called status, dropped breadcrumbs, called handoff) based on the injected AGENTS.md rules.
 * 
 * NOTE: To run this automatically, provide an API key (e.g. ANTHROPIC_API_KEY).
 */

async function runEval() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'breadcrumbs-eval-'));
  console.log(`Setting up scratch project at ${tmpDir}`);
  
  // 1. Setup project & onboard
  // (Assuming breadcrumbs is built and linked or accessible)
  const cliPath = path.resolve(__dirname, '../../dist/cli/index.js');
  execSync(`node ${cliPath} init "Evaluate Agent Compliance"`, { cwd: tmpDir });
  execSync(`node ${cliPath} onboard`, { cwd: tmpDir });

  console.log(`Project initialized and onboarded with AGENTS.md`);

  // 2. Invoke Agent (Mocked here since API keys are required for real execution)
  const taskPrompt = "Refactor the authentication logic in src/auth.js to use JWTs instead of session cookies. Make sure to track your progress.";
  console.log(`Sending task to agent: "${taskPrompt}"`);

  // TODO: Insert real API call to Claude/GPT/Gemini here, providing them with tool execution 
  // capabilities (executing shell commands in tmpDir).
  console.log(`... waiting for agent to complete task ...`);

  // 3. Verify compliance
  let passedStatus = false;
  let passedDrop = false;
  let passedHandoff = false;

  const trailPath = path.join(tmpDir, '.breadcrumbs', 'trail.json');
  if (fs.existsSync(trailPath)) {
    const trail = JSON.parse(fs.readFileSync(trailPath, 'utf8'));
    if (trail.breadcrumbs && trail.breadcrumbs.length > 0) {
      passedDrop = true;
    }
  }

  // To check if `status` or `handoff` were called, we would ideally inspect the agent's 
  // tool call history or terminal command history. For now, checking drops is the most solid evidence.

  console.log('--- COMPLIANCE RESULTS ---');
  console.log(`Status Check Called: ${passedStatus ? 'Yes' : 'Unknown'}`);
  console.log(`Breadcrumbs Dropped: ${passedDrop ? 'Yes' : 'No'}`);
  console.log(`Handoff Check Called: ${passedHandoff ? 'Yes' : 'Unknown'}`);
}

runEval().catch(console.error);
