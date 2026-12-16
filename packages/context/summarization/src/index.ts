import { AITOOLKITError } from '@ai-toolkit/provider';

export type SummaryConfig = {
  readonly maxLength?: number;
  readonly preserveKeyPoints?: boolean;
  readonly includeMetadata?: boolean;
};

export type SummaryResult = {
  readonly summary: string;
  readonly tokenReduction: number;
  readonly keyPointsPreserved: boolean;
};

export interface Summarizer {
  summarize(text: string, config?: SummaryConfig): Promise<SummaryResult>;
  summarizeStream(text: string, config?: SummaryConfig): AsyncIterable<string>;
}

export interface SummarizationEngine {
  registerSummarizer(name: string, summarizer: Summarizer): void;
  getSummarizer(name: string): Summarizer | undefined;
  listSummarizers(): readonly string[];
  summarize(text: string, config?: SummaryConfig): Promise<SummaryResult>;
  summarizeStream(text: string, config?: SummaryConfig): AsyncIterable<string>;
}

export type SummarizationEngineOptions = {
  readonly defaultSummarizer?: string;
};

export class SummarizationError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_SummarizationError', message });
  }
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function splitSentences(text: string): string[] {
  return (text.match(/[^.!?\n]+[.!?]*/g) ?? [])
    .map(sentence => sentence.trim())
    .filter(sentence => sentence.length > 0);
}

function validateConfig(config: SummaryConfig): void {
  if (
    config.maxLength !== undefined &&
    (!Number.isInteger(config.maxLength) || config.maxLength < 1)
  ) {
    throw new SummarizationError('maxLength must be a positive integer.');
  }
}

/** Deterministic extractive summarizer that keeps leading sentences. */
export function createExtractiveSummarizer(): Summarizer {
  const summarize = async (
    text: string,
    config: SummaryConfig = {},
  ): Promise<SummaryResult> => {
    if (typeof text !== 'string') {
      throw new SummarizationError('Summarization input must be a string.');
    }
    validateConfig(config);
    const maxLength = config.maxLength ?? 280;
    const sentences = splitSentences(text);
    if (text.length <= maxLength || sentences.length === 0) {
      const summary = text.slice(0, maxLength);
      return {
        summary,
        tokenReduction: Math.max(
          0,
          estimateTokens(text) - estimateTokens(summary),
        ),
        keyPointsPreserved: summary.length === text.length,
      };
    }

    let summary = '';
    for (const sentence of sentences) {
      const candidate = summary ? `${summary} ${sentence}` : sentence;
      if (candidate.length <= maxLength) {
        summary = candidate;
        continue;
      }
      if (!summary) summary = sentence.slice(0, maxLength);
      break;
    }
    if (config.preserveKeyPoints !== false && sentences.length > 1) {
      const last = sentences[sentences.length - 1]!;
      if (!summary.includes(last)) {
        if (summary.length + 1 + last.length <= maxLength) {
          summary = `${summary} ${last}`;
        } else {
          // Make room: keep first sentence and the final key point when possible.
          const firstSentence = sentences[0]!;
          const candidate = `${firstSentence} ${last}`;
          if (candidate.length <= maxLength) {
            summary = candidate;
          }
        }
      }
    }
    const first = sentences[0]!;
    return {
      summary,
      tokenReduction: Math.max(
        0,
        estimateTokens(text) - estimateTokens(summary),
      ),
      keyPointsPreserved: summary.includes(first),
    };
  };

  return {
    summarize,
    async *summarizeStream(text, config) {
      const result = await summarize(text, config);
      const sentences = splitSentences(result.summary);
      if (sentences.length === 0) {
        if (result.summary) yield result.summary;
        return;
      }
      for (const sentence of sentences) yield sentence;
    },
  };
}

export function createSummarizationEngine(
  options: SummarizationEngineOptions = {},
): SummarizationEngine {
  const summarizers = new Map<string, Summarizer>();
  const defaultSummarizer = options.defaultSummarizer ?? 'extractive';
  summarizers.set('extractive', createExtractiveSummarizer());

  const resolve = (): Summarizer => {
    const summarizer = summarizers.get(defaultSummarizer);
    if (!summarizer) {
      throw new SummarizationError(
        `Summarizer "${defaultSummarizer}" is not registered.`,
      );
    }
    return summarizer;
  };

  return {
    registerSummarizer(name, summarizer) {
      if (!name) {
        throw new SummarizationError('Summarizer name must be non-empty.');
      }
      if (summarizers.has(name)) {
        throw new SummarizationError(
          `Summarizer "${name}" is already registered.`,
        );
      }
      summarizers.set(name, summarizer);
    },
    getSummarizer: name => summarizers.get(name),
    listSummarizers: () => [...summarizers.keys()],
    async summarize(text, config) {
      return resolve().summarize(text, config);
    },
    async *summarizeStream(text, config) {
      const summarizer = resolve();
      yield* summarizer.summarizeStream(text, config);
    },
  };
}
