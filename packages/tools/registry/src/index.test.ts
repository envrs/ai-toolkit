import { safeValidateTypes, tool } from '@ai-toolkit/provider-utils';
import { describe, expect, it } from 'vitest';
import { createToolCatalog } from './index';

function makeTool(description: string) {
  return tool({
    description,
    inputSchema: {
      [Symbol.for('vercel.ai.schema')]: true,
      _type: undefined as unknown as Record<string, unknown>,
      jsonSchema: { type: 'object', properties: {} },
      validate: (value: unknown) => ({ success: true, value }),
    } as never,
    execute: async () => 'ok',
  });
}

describe('createToolCatalog', () => {
  it('registers and returns tools by name', () => {
    const catalog = createToolCatalog();
    const searchTool = makeTool('Search the web');
    catalog.add('search', searchTool, {
      category: 'web',
      tags: ['research', 'internet'],
    });

    expect(catalog.has('search')).toBe(true);
    expect(catalog.get('search')).toBe(searchTool);
    expect(catalog.toToolSet()).toEqual({ search: searchTool });
  });

  it('falls back to the tool description when meta does not override it', () => {
    const catalog = createToolCatalog();
    catalog.add('echo', makeTool('Echoes text'));

    expect(catalog.list()).toEqual([
      expect.objectContaining({
        name: 'echo',
        description: 'Echoes text',
        tags: [],
      }),
    ]);
  });

  it('searches case-insensitively across name, description, category and tags', () => {
    const catalog = createToolCatalog();
    catalog.add('search', makeTool('Search the web'), {
      category: 'web',
      tags: ['research'],
    });
    catalog.add('shell', makeTool('Run shell commands'), {
      category: 'system',
      tags: ['dangerous'],
    });

    expect(catalog.search('SEARCH').map(e => e.name)).toEqual(['search']);
    expect(catalog.search('commands').map(e => e.name)).toEqual(['shell']);
    expect(catalog.search('web').map(e => e.name)).toEqual(['search']);
    expect(catalog.search('research').map(e => e.name)).toEqual(['search']);
    expect(catalog.search('').map(e => e.name)).toEqual(['search', 'shell']);
    expect(catalog.search('nothing-matches')).toEqual([]);
  });

  it('filters by category and tag', () => {
    const catalog = createToolCatalog();
    catalog.add('search', makeTool('Search'), { category: 'web', tags: ['a'] });
    catalog.add('shell', makeTool('Shell'), {
      category: 'system',
      tags: ['a', 'b'],
    });

    expect(catalog.filterCategory('web').map(e => e.name)).toEqual(['search']);
    expect(catalog.filterTag('a').map(e => e.name)).toEqual([
      'search',
      'shell',
    ]);
    expect(catalog.filterTag('b').map(e => e.name)).toEqual(['shell']);
  });

  it('removes tools', () => {
    const catalog = createToolCatalog();
    catalog.add('echo', makeTool('Echo'));
    expect(catalog.remove('echo')).toBe(true);
    expect(catalog.remove('echo')).toBe(false);
    expect(catalog.has('echo')).toBe(false);
    expect(catalog.toToolSet()).toEqual({});
  });

  it('produces a tool set that passes schema validation through provider-utils', async () => {
    const catalog = createToolCatalog();
    catalog.add('echo', makeTool('Echo'));
    const toolSet = catalog.toToolSet();

    expect(Object.keys(toolSet)).toEqual(['echo']);
    // sanity check the tool is a canonical tool consumable by the SDK
    expect(typeof toolSet.echo!.inputSchema).toBe('object');
    const validated = await safeValidateTypes({
      value: {},
      schema: toolSet.echo!.inputSchema,
    });
    expect(validated.success).toBe(true);
  });
});
