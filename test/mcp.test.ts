import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { execSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

describe('MCP Server Integration', () => {
  let tmpDir: string;
  let cliPath: string;
  let client: Client;
  let transport: StdioClientTransport;

  beforeAll(async () => {
    // Build the project first
    execSync('npm run build', { cwd: path.resolve(__dirname, '..') });
    
    cliPath = path.resolve(__dirname, '../dist/cli/index.js');
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'breadcrumbs-mcp-test-'));

    client = new Client(
      {
        name: 'test-client',
        version: '1.0.0',
      },
      {
        capabilities: {},
      }
    );

    transport = new StdioClientTransport({
      command: 'node',
      args: [cliPath, 'mcp'],
    });

    await client.connect(transport);
  });

  afterAll(async () => {
    if (transport) {
      await transport.close();
    }
    if (fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('should list tools', async () => {
    const response = await client.listTools();
    const toolNames = response.tools.map(t => t.name);
    expect(toolNames).toContain('breadcrumbs_init');
    expect(toolNames).toContain('breadcrumbs_drop');
    expect(toolNames).toContain('breadcrumbs_status');
    expect(toolNames).toContain('breadcrumbs_resolve');
    expect(toolNames).toContain('breadcrumbs_handoff');
  });

  it('should run init, drop, status, resolve, handoff successfully via MCP', async () => {
    // 1. init
    const initRes = await client.callTool({
      name: 'breadcrumbs_init',
      arguments: {
        objective: 'Test MCP Server',
        project_root: tmpDir,
      }
    });
    expect(initRes.isError).toBeFalsy();
    expect((initRes.content[0] as { text: string }).text).toContain('Initialized empty trail');
    expect(fs.existsSync(path.join(tmpDir, '.breadcrumbs', 'trail.json'))).toBe(true);

    // 2. drop
    const dropRes = await client.callTool({
      name: 'breadcrumbs_drop',
      arguments: {
        type: 'fact',
        content: 'MCP is working',
        project_root: tmpDir,
      }
    });
    expect(dropRes.isError).toBeFalsy();
    const dropText = (dropRes.content[0] as { text: string }).text;
    expect(dropText).toContain('Dropped breadcrumb [');
    
    // Extract ID
    const match = dropText.match(/Dropped breadcrumb \[([a-zA-Z0-9_-]+)\]/);
    expect(match).toBeTruthy();
    const id = match![1];

    // 3. status
    const statusRes = await client.callTool({
      name: 'breadcrumbs_status',
      arguments: {
        project_root: tmpDir,
      }
    });
    expect(statusRes.isError).toBeFalsy();
    const statusText = (statusRes.content[0] as { text: string }).text;
    expect(statusText).toContain('Test MCP Server');
    expect(statusText).toContain('MCP is working');

    // 4. resolve
    const resolveRes = await client.callTool({
      name: 'breadcrumbs_resolve',
      arguments: {
        id,
        status: 'resolved',
        project_root: tmpDir,
      }
    });
    expect(resolveRes.isError).toBeFalsy();
    expect((resolveRes.content[0] as { text: string }).text).toContain(`Updated breadcrumb [${id}] to resolved`);

    // 5. handoff
    const handoffRes = await client.callTool({
      name: 'breadcrumbs_handoff',
      arguments: {
        project_root: tmpDir,
      }
    });
    expect(handoffRes.isError).toBeFalsy();
    const handoffText = (handoffRes.content[0] as { text: string }).text;
    // Once resolved, it should not be in the handoff view (which only shows active)
    expect(handoffText).not.toContain('MCP is working');
  });
});
