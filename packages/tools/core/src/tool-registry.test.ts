import { AITOOLKITError } from '@ai-toolkit/provider';
import { jsonSchema, tool, type Tool } from '@ai-toolkit/provider-utils';
import { describe, expect, it } from 'vitest';
import { DuplicateToolError, ToolNotFoundError } from './errors';
import { createToolRegistry } from './tool-registry';

function makeTool(description: string): Tool {
  return tool({
    description,
    inputSchema: jsonSchema({ type: 'object', properties: {} }),
    execute: async () => description,
  });
}

describe('createToolRegistry', () => {
  it('registers, looks up, and lists tools in insertion order', () => {
    const registry = createToolRegistry();
    const search = makeTool('Search the web');
    const fetch = makeTool('Fetch a URL');

    registry.register('search', search);
    registry.register('fetch', fetch);

    expect(registry.size).toBe(2);
    expect(registry.has('search')).toBe(true);
    expect(registry.get('search')).toBe(search);
    expect(registry.get('missing')).toBeUndefined();
    expect(registry.listNames()).toEqual(['search', 'fetch']);
    expect(registry.list()).toEqual([
      { name: 'search', tool: search },
      { name: 'fetch', tool: fetch },
    ]);
  });

  it('throws DuplicateToolError when registering an existing name', () => {
    const registry = createToolRegistry();
    registry.register('search', makeTool('v1'));

    expect(() => registry.register('search', makeTool('v2'))).toThrow(
      DuplicateToolError,
    );
    try {
      registry.register('search', makeTool('v2'));
    } catch (error) {
      expect(DuplicateToolError.isInstance(error)).toBe(true);
      expect(error).toBeInstanceOf(AITOOLKITError);
      expect(DuplicateToolError.isInstance(new Error('other'))).toBe(false);
    }
  });

  it('replaces an existing tool when overwrite is enabled', () => {
    const registry = createToolRegistry();
    const v1 = makeTool('v1');
    const v2 = makeTool('v2');
    registry.register('search', v1);
    registry.register('search', v2, { overwrite: true });

    expect(registry.get('search')).toBe(v2);
    expect(registry.size).toBe(1);
  });

  it('throws ToolNotFoundError from getOrThrow', () => {
    const registry = createToolRegistry();
    expect(() => registry.getOrThrow('missing')).toThrow(ToolNotFoundError);
    try {
      registry.getOrThrow('missing');
    } catch (error) {
      expect(ToolNotFoundError.isInstance(error)).toBe(true);
      expect((error as ToolNotFoundError).toolName).toBe('missing');
    }
  });

  it('bootstraps from an initial tool set', () => {
    const search = makeTool('Search');
    const fetch = makeTool('Fetch');
    const registry = createToolRegistry({ search, fetch });

    expect(registry.listNames()).toEqual(['search', 'fetch']);
    expect(
      registry.registerToolSet({ extra: makeTool('Extra') }),
    ).toBeUndefined();
    expect(registry.listNames()).toEqual(['search', 'fetch', 'extra']);
  });

  it('removes tools', () => {
    const registry = createToolRegistry({ search: makeTool('Search') });
    expect(registry.remove('search')).toBe(true);
    expect(registry.remove('search')).toBe(false);
    expect(registry.size).toBe(0);
  });

  it('returns a snapshot tool set for ai-toolkit core', () => {
    const search = makeTool('Search');
    const registry = createToolRegistry({ search });
    const toolSet = registry.toToolSet();

    expect(toolSet).toEqual({ search });
    // snapshot: later registrations do not mutate an exported tool set
    registry.register('fetch', makeTool('Fetch'));
    expect(Object.keys(toolSet)).toEqual(['search']);
  });
});
