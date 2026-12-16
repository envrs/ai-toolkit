import { AITOOLKITError } from '@ai-toolkit/provider';

export type ConversationTurn = {
  readonly role: 'user' | 'assistant' | 'system';
  readonly content: string;
  readonly timestamp: number;
};

export type ShortTermMemoryConfig = {
  readonly maxTurns?: number;
  readonly maxTokens?: number;
  readonly ttl?: number;
};

export interface ShortTermStore {
  addTurn(turn: ConversationTurn): void;
  getTurns(): readonly ConversationTurn[];
  clear(): void;
}

export interface ShortTermMemory {
  remember(turn: ConversationTurn): void;
  recall(window?: number): readonly ConversationTurn[];
  forget(maxAge?: number): void;
}

export class ShortTermMemoryError extends AITOOLKITError {
  constructor(message: string) {
    super({ name: 'AI_ShortTermMemoryError', message });
  }
}

/** Cheap deterministic token estimate (~4 characters per token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function validateConfig(config: ShortTermMemoryConfig): void {
  if (
    config.maxTurns !== undefined &&
    (!Number.isInteger(config.maxTurns) || config.maxTurns < 0)
  ) {
    throw new ShortTermMemoryError('maxTurns must be a non-negative integer.');
  }
  if (
    config.maxTokens !== undefined &&
    (!Number.isFinite(config.maxTokens) || config.maxTokens <= 0)
  ) {
    throw new ShortTermMemoryError('maxTokens must be a positive number.');
  }
  if (
    config.ttl !== undefined &&
    (!Number.isFinite(config.ttl) || config.ttl <= 0)
  ) {
    throw new ShortTermMemoryError('ttl must be a positive number.');
  }
}

function validateTurn(turn: ConversationTurn): void {
  if (!['user', 'assistant', 'system'].includes(turn.role)) {
    throw new ShortTermMemoryError(`Invalid conversation role "${turn.role}".`);
  }
  if (typeof turn.content !== 'string') {
    throw new ShortTermMemoryError(
      'Conversation turn content must be a string.',
    );
  }
  if (!Number.isFinite(turn.timestamp)) {
    throw new ShortTermMemoryError(
      'Conversation turn timestamp must be finite.',
    );
  }
}

export function createShortTermStore(
  config: ShortTermMemoryConfig = {},
): ShortTermStore {
  validateConfig(config);
  const maxTurns = config.maxTurns ?? 100;
  const maxTokens = config.maxTokens;
  const ttl = config.ttl;
  const turns: ConversationTurn[] = [];

  const prune = (now = Date.now()): void => {
    if (ttl !== undefined) {
      const cutoff = now - ttl;
      while (turns.length > 0 && turns[0]!.timestamp < cutoff) turns.shift();
    }
    if (maxTokens !== undefined) {
      let total = turns.reduce(
        (sum, turn) => sum + estimateTokens(turn.content),
        0,
      );
      while (turns.length > 0 && total > maxTokens) {
        total -= estimateTokens(turns.shift()!.content);
      }
    }
    if (turns.length > maxTurns) {
      turns.splice(0, turns.length - maxTurns);
    }
  };

  return {
    addTurn(turn) {
      validateTurn(turn);
      if (maxTokens !== undefined && estimateTokens(turn.content) > maxTokens) {
        throw new ShortTermMemoryError(
          `Conversation turn exceeds maxTokens (${maxTokens}).`,
        );
      }
      turns.push({ ...turn });
      prune(turn.timestamp);
    },
    getTurns() {
      prune();
      return turns.map(turn => ({ ...turn }));
    },
    clear() {
      turns.length = 0;
    },
  };
}

export function createShortTermMemory(
  config: ShortTermMemoryConfig = {},
): ShortTermMemory {
  const store = createShortTermStore(config);
  const ttl = config.ttl;

  const pruneExpired = (maxAge?: number): void => {
    const age = maxAge ?? ttl;
    if (age === undefined) return;
    if (!Number.isFinite(age) || age < 0) {
      throw new ShortTermMemoryError('maxAge must be a non-negative number.');
    }
    const cutoff = Date.now() - age;
    const kept = store.getTurns().filter(turn => turn.timestamp >= cutoff);
    if (kept.length === store.getTurns().length) return;
    store.clear();
    for (const turn of kept) store.addTurn(turn);
  };

  return {
    remember(turn) {
      validateTurn(turn);
      pruneExpired(ttl);
      store.addTurn(turn);
    },
    recall(window) {
      pruneExpired(ttl);
      if (window !== undefined && (!Number.isInteger(window) || window < 0)) {
        throw new ShortTermMemoryError(
          'window must be a non-negative integer.',
        );
      }
      const turns = store.getTurns();
      return window === 0 ? [] : turns.slice(-(window ?? turns.length));
    },
    forget(maxAge) {
      if (maxAge !== undefined && (!Number.isFinite(maxAge) || maxAge < 0)) {
        throw new ShortTermMemoryError('maxAge must be a non-negative number.');
      }
      const age = maxAge ?? 3600000;
      const cutoff = Date.now() - age;
      const kept = store.getTurns().filter(turn => turn.timestamp >= cutoff);
      store.clear();
      for (const turn of kept) store.addTurn(turn);
    },
  };
}
