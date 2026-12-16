import type { Tool, ToolSet } from '@ai-toolkit/tools';
import { describe, expect, it, vi } from 'vitest';
import {
  createDiscoveryEngine,
  createMcpToolSource,
  type ToolSource,
} from './index';

function fakeTool(description: string): Tool {
  return {
    description,
    inputSchema: {
      [Symbol.for('vercel.ai.schema')]: true,
      _type: undefined as never,
      jsonSchema: { type: 'object', properties: {} },
      validate: (value: unknown) => ({ success: true, value }),
    } as never,
  } as Tool;
}

function source(id: string, tools: ToolSet): ToolSource {
  return { id, listTools: async () => tools };
}

describe('createDiscoveryEngine', () => {
  it('merges tools from multiple sources', async () => {
    const engine = createDiscoveryEngine([
      source('mcp-a', { search: fakeTool('Search') }),
      source('mcp-b', { fetch: fakeTool('Fetch') }),
    ]);

    const tools = await engine.discover();

    expect(tools.map(entry => [entry.name, entry.source])).toEqual([
      ['search', 'mcp-a'],
      ['fetch', 'mcp-b'],
    ]);
    expect(engine.bySource('mcp-a').map(entry => entry.name)).toEqual([
      'search',
    ]);
    expect(engine.conflicts).toEqual([]);
  });

  it('throws on duplicate tool names by default', async () => {
    const engine = createDiscoveryEngine([
      source('a', { search: fakeTool('Search A') }),
      source('b', { search: fakeTool('Search B') }),
    ]);

    await expect(engine.discover()).rejects.toThrow(
      /provided by both "a" and "b"/,
    );
  });

  it('keeps the first definition when configured', async () => {
    const first = fakeTool('Search A');
    const second = fakeTool('Search B');
    const engine = createDiscoveryEngine(
      [
        source('a', { search: first }),
        source('b', { search: second, extra: fakeTool('Extra') }),
      ],
      { onConflict: 'keep-first' },
    );

    const toolSet = await engine.discoverToolSet();
    expect(toolSet.search).toBe(first);
    expect(toolSet.extra).toBeDefined();
    expect(engine.conflicts).toEqual(['search']);
  });

  it('keeps the last definition when configured', async () => {
    const first = fakeTool('Search A');
    const second = fakeTool('Search B');
    const engine = createDiscoveryEngine(
      [source('a', { search: first }), source('b', { search: second })],
      { onConflict: 'keep-last' },
    );

    const toolSet = await engine.discoverToolSet();
    expect(toolSet.search).toBe(second);
    expect(engine.conflicts).toEqual(['search']);
  });

  it('propagates source failures instead of returning an empty list', async () => {
    const failing: ToolSource = {
      id: 'broken',
      listTools: async () => {
        throw new Error('connection refused');
      },
    };
    const engine = createDiscoveryEngine([failing]);

    await expect(engine.discover()).rejects.toThrow('connection refused');
  });
});

describe('createMcpToolSource', () => {
  it('lists tools from an MCP client', async () => {
    const tool = fakeTool('Remote search');
    const client = { tools: vi.fn(async () => ({ search: tool })) };
    const mcpSource = createMcpToolSource(client, 'mcp-1');

    await expect(mcpSource.listTools()).resolves.toEqual({ search: tool });
    expect(mcpSource.id).toBe('mcp-1');
    expect(client.tools).toHaveBeenCalledTimes(1);
  });
});
