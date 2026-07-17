import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'node:fs';
import * as path from 'node:path';


import { findBreadcrumbsDir, loadTrail, saveTrail } from '../store/index.js';
import { createTrail, addBreadcrumb, updateBreadcrumbStatus } from '../engine/mutations.js';
import { buildHandoff } from '../engine/render.js';
import { breadcrumbTypeSchema, breadcrumbStatusSchema } from '../schema/trail.js';

export async function runMcpServer() {
  const server = new Server(
    {
      name: 'breadcrumbs',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  const getDir = (projectRoot: string) => {
    const dir = findBreadcrumbsDir(projectRoot);
    if (!dir) {
      throw new Error(`No .breadcrumbs/ directory found at or above ${projectRoot}. Run 'breadcrumbs init' first.`);
    }
    return dir;
  };

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'breadcrumbs_init',
          description: 'Initialize a new .breadcrumbs trail in a project. Call this to start tracking tasks and context for a project.',
          inputSchema: {
            type: 'object',
            properties: {
              objective: { type: 'string', description: 'The objective of the trail' },
              project_root: { type: 'string', description: 'Absolute path to the project root directory' }
            },
            required: ['objective', 'project_root']
          }
        },
        {
          name: 'breadcrumbs_drop',
          description: 'Add a new breadcrumb. Call this whenever you verify a fact, make an assumption, hit a dead end, or make a decision worth remembering.',
          inputSchema: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: breadcrumbTypeSchema.options },
              content: { type: 'string', description: 'The text content of the breadcrumb' },
              confidence: { type: 'number', description: 'Confidence from 0.0-1.0 (required for assumptions)' },
              source: { type: 'string', description: 'Source of the information' },
              refs: { type: 'array', items: { type: 'string' }, description: 'Related file paths, URLs, or other breadcrumb IDs' },
              created_by: { type: 'string', description: 'Identity of the agent or user creating this breadcrumb' },
              project_root: { type: 'string', description: 'Absolute path to the project root directory' }
            },
            required: ['type', 'content', 'project_root']
          }
        },
        {
          name: 'breadcrumbs_status',
          description: 'Get the current active breadcrumbs for the project. Call this at the start of a session.',
          inputSchema: {
            type: 'object',
            properties: {
              project_root: { type: 'string', description: 'Absolute path to the project root directory' }
            },
            required: ['project_root']
          }
        },
        {
          name: 'breadcrumbs_resolve',
          description: 'Update the status of a breadcrumb to resolved, falsified, or superseded.',
          inputSchema: {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'The ID of the breadcrumb' },
              status: { type: 'string', enum: breadcrumbStatusSchema.options },
              project_root: { type: 'string', description: 'Absolute path to the project root directory' }
            },
            required: ['id', 'status', 'project_root']
          }
        },
        {
          name: 'breadcrumbs_handoff',
          description: 'Get a handoff-formatted view of active breadcrumbs. Call this before ending a session or making context-heavy changes.',
          inputSchema: {
            type: 'object',
            properties: {
              project_root: { type: 'string', description: 'Absolute path to the project root directory' }
            },
            required: ['project_root']
          }
        },
        {
          name: 'breadcrumbs_check',
          description: 'Analyze the trail for contradictions, anomalies, or missing evidence using AI.',
          inputSchema: {
            type: 'object',
            properties: {
              project_root: { type: 'string', description: 'Absolute path to the project root directory' }
            },
            required: ['project_root']
          }
        }
      ]
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
      if (request.params.name === 'breadcrumbs_init') {
        const { objective, project_root } = request.params.arguments as Record<string, unknown>;
        if (typeof objective !== 'string' || typeof project_root !== 'string') throw new Error('Invalid arguments');
        if (!path.isAbsolute(project_root)) throw new Error('project_root must be an absolute path');
        
        const bcDir = path.join(project_root, '.breadcrumbs');
        if (fs.existsSync(bcDir)) {
          throw new Error('.breadcrumbs/ already exists in this directory');
        }
        
        fs.mkdirSync(bcDir, { recursive: true });
        const newTrail = createTrail(objective);
        saveTrail(bcDir, newTrail);
        
        return {
          content: [{ type: 'text', text: `Initialized empty trail in ${bcDir}` }]
        };
      }

      if (request.params.name === 'breadcrumbs_drop') {
        const args = request.params.arguments as Record<string, unknown>;
        const projectRoot = args.project_root as string;
        if (!path.isAbsolute(projectRoot)) throw new Error('project_root must be an absolute path');
        
        const dir = getDir(projectRoot);
        const parsedType = breadcrumbTypeSchema.parse(args.type);
        
        let trail = loadTrail(dir);
        trail = addBreadcrumb(trail, {
          type: parsedType,
          content: args.content as string,
          confidence: args.confidence as number | undefined,
          source: args.source as string | undefined,
          refs: args.refs as string[] | undefined,
          created_by: args.created_by as string | undefined,
        });
        saveTrail(dir, trail);
        
        const newBc = trail.breadcrumbs[trail.breadcrumbs.length - 1];
        return {
          content: [{ type: 'text', text: `Dropped breadcrumb [${newBc.id}]` }]
        };
      }

      if (request.params.name === 'breadcrumbs_status') {
        const projectRoot = (request.params.arguments as Record<string, unknown>).project_root as string;
        if (!path.isAbsolute(projectRoot)) throw new Error('project_root must be an absolute path');
        
        const dir = getDir(projectRoot);
        const trail = loadTrail(dir);
        return {
          content: [{ type: 'text', text: buildHandoff(trail) }]
        };
      }

      if (request.params.name === 'breadcrumbs_resolve') {
        const { id, status, project_root } = request.params.arguments as Record<string, unknown>;
        if (typeof id !== 'string' || typeof status !== 'string' || typeof project_root !== 'string') throw new Error('Invalid arguments');
        if (!path.isAbsolute(project_root)) throw new Error('project_root must be an absolute path');
        
        const dir = getDir(project_root);
        const parsedStatus = breadcrumbStatusSchema.parse(status);
        
        let trail = loadTrail(dir);
        trail = updateBreadcrumbStatus(trail, id, parsedStatus);
        saveTrail(dir, trail);
        
        return {
          content: [{ type: 'text', text: `Updated breadcrumb [${id}] to ${parsedStatus}` }]
        };
      }

      if (request.params.name === 'breadcrumbs_handoff') {
        const projectRoot = (request.params.arguments as Record<string, unknown>).project_root as string;
        if (!path.isAbsolute(projectRoot)) throw new Error('project_root must be an absolute path');
        
        const dir = getDir(projectRoot);
        const trail = loadTrail(dir);
        return {
          content: [{ type: 'text', text: buildHandoff(trail) }]
        };
      }

      if (request.params.name === 'breadcrumbs_check') {
        const projectRoot = (request.params.arguments as Record<string, unknown>).project_root as string;
        if (!path.isAbsolute(projectRoot)) throw new Error('project_root must be an absolute path');
        
        const dir = getDir(projectRoot);
        const trail = loadTrail(dir);
        const { checkTrail } = await import('../engine/intelligence.js');
        const anomalies = await checkTrail(trail);
        
        let out = '';
        if (anomalies.length === 0) out = "No anomalies found.";
        else {
          for (const a of anomalies) {
            out += `[${a.severity.toUpperCase()}] ${a.message}\n`;
            if (a.related_ids?.length) {
              out += `  Related IDs: ${a.related_ids.join(', ')}\n`;
            }
          }
        }
        
        return {
          content: [{ type: 'text', text: out }]
        };
      }

      throw new Error(`Unknown tool: ${request.params.name}`);
    } catch (err: unknown) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Error: ${(err as Error).message}` }]
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
