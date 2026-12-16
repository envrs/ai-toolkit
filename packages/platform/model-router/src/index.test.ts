import { describe, expect, it } from 'vitest';
import {
  createModelRouter,
  NoEligibleModelError,
  type ModelDescriptor,
} from './index';

const models: ModelDescriptor[] = [
  {
    modelRef: 'openai:gpt-4o',
    provider: 'openai',
    capabilities: {
      text: true,
      tools: true,
      vision: true,
      structuredOutput: true,
      streaming: true,
    },
    limits: { contextWindowTokens: 128000 },
    cost: { inputMicrosPerMToken: 2500, outputMicrosPerMToken: 10000 },
    qualityTier: 5,
    latencyClass: 'interactive',
    healthy: true,
  },
  {
    modelRef: 'local:qwen-coder',
    provider: 'local',
    dataResidency: ['local'],
    capabilities: {
      text: true,
      tools: true,
      vision: false,
      structuredOutput: false,
      streaming: true,
    },
    limits: { contextWindowTokens: 32000 },
    cost: { inputMicrosPerMToken: 0, outputMicrosPerMToken: 0 },
    qualityTier: 3,
    latencyClass: 'batch',
    healthy: true,
  },
  {
    modelRef: 'anthropic:claude',
    provider: 'anthropic',
    capabilities: {
      text: true,
      tools: true,
      vision: true,
      structuredOutput: true,
      streaming: true,
    },
    limits: { contextWindowTokens: 200000 },
    cost: { inputMicrosPerMToken: 3000, outputMicrosPerMToken: 15000 },
    qualityTier: 5,
    healthy: false,
  },
];

describe('model router', () => {
  it('routes to highest-quality eligible model', () => {
    const router = createModelRouter(models);
    const decision = router.route({ requiredCapabilities: ['tools', 'text'] });
    expect(decision.modelRef).toBe('openai:gpt-4o'); // claude unhealthy, local lower tier
    expect(decision.reasons.length).toBeGreaterThan(0);
  });

  it('respects provider allowlist (privacy hard constraint)', () => {
    const router = createModelRouter(models);
    const decision = router.route({ allowedProviders: ['local'] });
    expect(decision.provider).toBe('local');
  });

  it('enforces capability and context constraints', () => {
    const router = createModelRouter(models);
    expect(() =>
      router.route({
        requiredCapabilities: ['vision'],
        allowedProviders: ['local'],
      }),
    ).toThrow(NoEligibleModelError);
    expect(
      router.route({ minContextTokens: 30000, allowedProviders: ['local'] })
        .modelRef,
    ).toBe('local:qwen-coder');
    expect(() =>
      router.route({ minContextTokens: 50000, allowedProviders: ['local'] }),
    ).toThrow(NoEligibleModelError);
    expect(() => router.route({ minContextTokens: 500000 })).toThrow(
      NoEligibleModelError,
    );
  });

  it('throws when nothing is eligible', () => {
    const router = createModelRouter([]);
    expect(() => router.route({})).toThrow(NoEligibleModelError);
  });
});
