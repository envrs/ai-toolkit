import { describe, expect, it } from 'vitest';
import {
  CompressionError,
  createCompressionEngine,
  createRleCompressor,
} from './index';

describe('createRleCompressor', () => {
  it('round-trips repeated and mixed text', async () => {
    const compressor = createRleCompressor();
    const text = 'aaaaaa bbb ccccccc \u0001\u0002 control markers end.';
    const result = await compressor.compress(text);
    await expect(compressor.decompress(result.compressed)).resolves.toBe(text);
    expect(result.preserved).toBe(true);
  });

  it('shrinks long runs and reports token metrics', async () => {
    const compressor = createRleCompressor();
    const result = await compressor.compress('x'.repeat(400));
    expect(result.compressed.length).toBeLessThan(40);
    expect(result.ratio).toBeLessThan(0.2);
    expect(result.originalTokens).toBe(100);
    expect(result.compressedTokens).toBeLessThan(result.originalTokens);
    await expect(compressor.decompress(result.compressed)).resolves.toBe(
      'x'.repeat(400),
    );
  });

  it('handles empty strings and malformed encoded payloads', async () => {
    const compressor = createRleCompressor();
    await expect(compressor.compress('')).resolves.toMatchObject({
      originalTokens: 0,
      preserved: true,
    });
    await expect(compressor.decompress('plain text')).rejects.toThrow(
      CompressionError,
    );
    await expect(
      compressor.decompress('\u0002RLE1\u0002\u0002x'),
    ).rejects.toThrow(CompressionError);
  });
});

describe('createCompressionEngine', () => {
  it('uses the built-in rle compressor by default', async () => {
    const engine = createCompressionEngine();
    expect(engine.listCompressors()).toEqual(['rle']);
    expect(engine.getCompressor('rle')).toBeDefined();
    const result = await engine.compress('z'.repeat(30));
    expect(result.preserved).toBe(true);
    await expect(engine.decompress(result.compressed)).resolves.toBe(
      'z'.repeat(30),
    );
  });

  it('routes to registered compressors and validates names', async () => {
    const engine = createCompressionEngine({ defaultCompressor: 'upper' });
    engine.registerCompressor('upper', {
      compress: async text => ({
        compressed: text.toUpperCase(),
        originalTokens: text.length,
        compressedTokens: text.length,
        ratio: 1,
        preserved: true,
      }),
      decompress: async compressed => compressed.toLowerCase(),
    });
    await expect(engine.compress('hello')).resolves.toMatchObject({
      compressed: 'HELLO',
    });
    expect(engine.listCompressors()).toEqual(['rle', 'upper']);
    await expect(engine.compress('hello', 'missing')).rejects.toBeInstanceOf(
      CompressionError,
    );
    expect(() => engine.registerCompressor('', createRleCompressor())).toThrow(
      CompressionError,
    );
    expect(() =>
      engine.registerCompressor('rle', createRleCompressor()),
    ).toThrow(/already registered/);
  });

  it('fails when a configured default compressor is missing', async () => {
    const engine = createCompressionEngine({ defaultCompressor: 'missing' });
    await expect(engine.compress('text')).rejects.toThrow(/not registered/);
  });
});
