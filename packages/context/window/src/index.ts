import { AITOOLKITError } from '@ai-toolkit/provider';

export type WindowConfig = {
  readonly maxTokens: number;
  readonly strategy: 'sliding' | 'expanding' | 'summarize';
  readonly compressionThreshold?: number;
};

export type WindowState = {
  readonly totalTokens: number;
  readonly usedTokens: number;
  readonly availableTokens: number;
  readonly overflow: boolean;
};

export interface WindowManager {
  configure(config: WindowConfig): void;
  getState(): WindowState;
  trim(tokensToRemove: number): void;
  checkOverflow(): boolean;
  consume(tokens: number): boolean;
  reset(): void;
}

export class WindowError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_WindowError', message });
  }
}

function validateConfig(config: WindowConfig): void {
  if (!Number.isFinite(config.maxTokens) || config.maxTokens <= 0) {
    throw new WindowError('maxTokens must be a positive number.');
  }
  if (!['sliding', 'expanding', 'summarize'].includes(config.strategy)) {
    throw new WindowError(`Invalid window strategy "${config.strategy}".`);
  }
  if (
    config.compressionThreshold !== undefined &&
    (!Number.isFinite(config.compressionThreshold) ||
      config.compressionThreshold <= 0 ||
      config.compressionThreshold > 1)
  ) {
    throw new WindowError('compressionThreshold must be between 0 and 1.');
  }
}

function validateTokenCount(tokens: number, label: string): void {
  if (!Number.isFinite(tokens) || tokens < 0) {
    throw new WindowError(`${label} must be a non-negative number.`);
  }
}

export function createWindowManager(config: WindowConfig): WindowManager {
  validateConfig(config);
  let current: WindowConfig = { ...config };
  let usedTokens = 0;

  const getState = (): WindowState => ({
    totalTokens: current.maxTokens,
    usedTokens,
    availableTokens: Math.max(0, current.maxTokens - usedTokens),
    overflow: usedTokens > current.maxTokens,
  });

  return {
    configure(newConfig) {
      validateConfig(newConfig);
      current = { ...newConfig };
    },
    getState,
    trim(tokensToRemove) {
      validateTokenCount(tokensToRemove, 'tokensToRemove');
      usedTokens = Math.max(0, usedTokens - tokensToRemove);
    },
    checkOverflow: () => usedTokens > current.maxTokens,
    consume(tokens) {
      validateTokenCount(tokens, 'tokens');
      if (usedTokens + tokens > current.maxTokens) {
        return false;
      }
      usedTokens += tokens;
      return true;
    },
    reset() {
      usedTokens = 0;
    },
  };
}
