import { AITOOLKITError } from '@ai-toolkit/provider';

export type CompressionResult = {
  readonly compressed: string;
  readonly originalTokens: number;
  readonly compressedTokens: number;
  readonly ratio: number;
  readonly preserved: boolean;
};

export interface Compressor {
  compress(text: string): Promise<CompressionResult>;
  decompress(compressed: string): Promise<string>;
}

export interface CompressionEngine {
  registerCompressor(name: string, compressor: Compressor): void;
  getCompressor(name: string): Compressor | undefined;
  listCompressors(): readonly string[];
  compress(text: string, compressorName?: string): Promise<CompressionResult>;
  decompress(compressed: string, compressorName?: string): Promise<string>;
}

export type CompressionEngineOptions = {
  readonly defaultCompressor?: string;
};

export class CompressionError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_CompressionError', message });
  }
}

const ESCAPE = '\u0001';
const RUN = '\u0002';
const RLE_HEADER = `${RUN}RLE1${RUN}`;

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Reversible run-length compressor. Runs of three or more identical printable
 * characters are encoded as a count plus the character; control markers are
 * escaped so arbitrary text round-trips exactly.
 */
export function createRleCompressor(): Compressor {
  return {
    async compress(text) {
      if (typeof text !== 'string') {
        throw new CompressionError('Compression input must be a string.');
      }
      if (text.length === 0) {
        return {
          compressed: RLE_HEADER,
          originalTokens: 0,
          compressedTokens: 1,
          ratio: 1,
          preserved: true,
        };
      }
      let encoded = '';
      let index = 0;
      while (index < text.length) {
        const char = text[index]!;
        let end = index + 1;
        while (end < text.length && text[end] === char) end += 1;
        const count = end - index;
        if (count >= 3 && char !== ESCAPE && char !== RUN) {
          encoded += `${RUN}${count}:${char}`;
        } else {
          for (let i = 0; i < count; i++) {
            encoded +=
              char === ESCAPE || char === RUN ? `${ESCAPE}${char}` : char;
          }
        }
        index = end;
      }
      const compressed = `${RLE_HEADER}${encoded}`;
      const originalTokens = estimateTokens(text);
      const compressedTokens = estimateTokens(compressed);
      return {
        compressed,
        originalTokens,
        compressedTokens,
        ratio: compressed.length / text.length,
        preserved: true,
      };
    },

    async decompress(compressed) {
      if (typeof compressed !== 'string') {
        throw new CompressionError('Decompression input must be a string.');
      }
      if (!compressed.startsWith(RLE_HEADER)) {
        throw new CompressionError('Invalid compressed payload.');
      }
      let decoded = '';
      let index = RLE_HEADER.length;
      while (index < compressed.length) {
        const char = compressed[index]!;
        if (char === ESCAPE) {
          if (index + 1 >= compressed.length) {
            throw new CompressionError('Truncated escape sequence.');
          }
          decoded += compressed[index + 1];
          index += 2;
          continue;
        }
        if (char === RUN) {
          let cursor = index + 1;
          let digits = '';
          while (cursor < compressed.length && /\d/.test(compressed[cursor]!)) {
            digits += compressed[cursor];
            cursor += 1;
          }
          if (
            digits.length === 0 ||
            compressed[cursor] !== ':' ||
            cursor + 1 >= compressed.length
          ) {
            throw new CompressionError('Malformed run-length sequence.');
          }
          const count = Number.parseInt(digits, 10);
          const repeated = compressed[cursor + 1]!;
          if (!Number.isInteger(count) || count < 3) {
            throw new CompressionError('Invalid run length.');
          }
          if (repeated === ESCAPE || repeated === RUN) {
            throw new CompressionError('Invalid run character.');
          }
          decoded += repeated.repeat(count);
          index = cursor + 2;
          continue;
        }
        decoded += char;
        index += 1;
      }
      return decoded;
    },
  };
}

export function createCompressionEngine(
  options: CompressionEngineOptions = {},
): CompressionEngine {
  const compressors = new Map<string, Compressor>();
  const defaultCompressor = options.defaultCompressor ?? 'rle';
  compressors.set('rle', createRleCompressor());

  const resolve = (name?: string): Compressor => {
    const selected = name ?? defaultCompressor;
    const compressor = compressors.get(selected);
    if (!compressor) {
      throw new CompressionError(`Compressor "${selected}" is not registered.`);
    }
    return compressor;
  };

  return {
    registerCompressor(name, compressor) {
      if (!name)
        throw new CompressionError('Compressor name must be non-empty.');
      if (compressors.has(name)) {
        throw new CompressionError(
          `Compressor "${name}" is already registered.`,
        );
      }
      compressors.set(name, compressor);
    },
    getCompressor: name => compressors.get(name),
    listCompressors: () => [...compressors.keys()],
    async compress(text, name) {
      return resolve(name).compress(text);
    },
    async decompress(compressed, name) {
      return resolve(name).decompress(compressed);
    },
  };
}
