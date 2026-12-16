import { describe, expect, it } from 'vitest';
import { HarnessError, createHarness, createHarnessEngine } from './index';

describe('harness', () => {
  it('executes a registered provider', async () => {
    const harness = createHarness();
    harness.registerProvider({
      id: 'echo',
      name: 'Echo',
      capabilities: ['text'],
      run: async input => `echo:${input}`,
    });
    expect(await harness.execute('hi', 'echo')).toBe('echo:hi');
    expect(await harness.execute('hi')).toBe('echo:hi');
    expect(harness.listProviders()).toHaveLength(1);
  });
  it('validates missing providers and handlers', async () => {
    const harness = createHarness();
    await expect(harness.execute('x')).rejects.toBeInstanceOf(HarnessError);
    harness.registerProvider({ id: 'x', name: 'X', capabilities: [] });
    await expect(harness.execute('x', 'x')).rejects.toThrow(/no run handler/);
    expect(() =>
      harness.registerProvider({ id: '', name: 'x', capabilities: [] }),
    ).toThrow(HarnessError);
  });
  it('engine delegates', async () => {
    const engine = createHarnessEngine();
    const harness = createHarness();
    harness.registerProvider({
      id: 'p',
      name: 'P',
      capabilities: [],
      run: async () => 'ok',
    });
    engine.registerHarness('h', harness);
    expect(await engine.execute('x', 'h')).toBe('ok');
    await expect(createHarnessEngine().execute('x')).rejects.toThrow(
      /No harness/,
    );
  });
});
