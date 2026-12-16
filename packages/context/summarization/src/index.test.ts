import { describe, expect, it } from 'vitest';
import {
  SummarizationError,
  createExtractiveSummarizer,
  createSummarizationEngine,
} from './index';

const text =
  'First sentence is important. Second sentence adds detail. Third sentence is also helpful. Fourth sentence ends the passage.';

describe('createExtractiveSummarizer', () => {
  it('returns the original text when it fits within maxLength', async () => {
    const summarizer = createExtractiveSummarizer();
    const result = await summarizer.summarize('Short text.', {
      maxLength: 100,
    });
    expect(result).toEqual({
      summary: 'Short text.',
      tokenReduction: 0,
      keyPointsPreserved: true,
    });
  });

  it('extracts leading sentences within the configured length', async () => {
    const summarizer = createExtractiveSummarizer();
    const result = await summarizer.summarize(text, { maxLength: 60 });
    expect(result.summary).toContain('First sentence is important.');
    expect(result.summary.length).toBeLessThanOrEqual(60);
    expect(result.tokenReduction).toBeGreaterThan(0);
    expect(result.keyPointsPreserved).toBe(true);
  });

  it('preserves the final sentence when key point preservation is enabled', async () => {
    const summarizer = createExtractiveSummarizer();
    const result = await summarizer.summarize(text, {
      maxLength: 110,
      preserveKeyPoints: true,
    });
    expect(result.summary).toContain('Fourth sentence ends the passage.');
  });

  it('streams summary sentences', async () => {
    const summarizer = createExtractiveSummarizer();
    const chunks = [];
    for await (const chunk of summarizer.summarizeStream(text, {
      maxLength: 70,
      preserveKeyPoints: false,
    })) {
      chunks.push(chunk);
    }
    expect(chunks[0]).toBe('First sentence is important.');
    expect(chunks.length).toBeGreaterThanOrEqual(1);
  });

  it('validates input and config', async () => {
    const summarizer = createExtractiveSummarizer();
    await expect(
      summarizer.summarize(text, { maxLength: 0 }),
    ).rejects.toBeInstanceOf(SummarizationError);
    await expect(
      summarizer.summarize(1 as unknown as string),
    ).rejects.toBeInstanceOf(SummarizationError);
  });
});

describe('createSummarizationEngine', () => {
  it('uses registered and custom summarizers', async () => {
    const engine = createSummarizationEngine();
    expect(engine.listSummarizers()).toEqual(['extractive']);
    expect(engine.getSummarizer('extractive')).toBeDefined();
    const result = await engine.summarize(text, { maxLength: 50 });
    expect(result.summary.length).toBeLessThanOrEqual(50);

    engine.registerSummarizer('reverse', {
      summarize: async value => ({
        summary: value.split('').reverse().join(''),
        tokenReduction: 0,
        keyPointsPreserved: false,
      }),
      async *summarizeStream(value) {
        yield value;
      },
    });
    expect(engine.listSummarizers()).toEqual(['extractive', 'reverse']);
    expect(() =>
      engine.registerSummarizer('reverse', createExtractiveSummarizer()),
    ).toThrow(/already registered/);
    expect(() =>
      engine.registerSummarizer('', createExtractiveSummarizer()),
    ).toThrow(SummarizationError);
  });

  it('fails when the configured default summarizer is missing', async () => {
    const engine = createSummarizationEngine({ defaultSummarizer: 'missing' });
    await expect(engine.summarize('text')).rejects.toThrow(/not registered/);
    expect(() => engine.summarizeStream('text')).not.toThrow();
    await expect(async () => {
      for await (const _chunk of engine.summarizeStream('text')) {
        // no-op
      }
    }).rejects.toThrow(/not registered/);
  });
});
