import { describe, expect, it, vi } from 'vitest';
import {
  IsolationError,
  createIsolationEngine,
  type IsolationConfig,
} from './index';

const containerConfig: IsolationConfig = {
  level: 'container',
  namespaces: true,
  cgroups: true,
};

describe('createIsolationEngine', () => {
  it('activates and releases isolators through the backend hook', async () => {
    const apply = vi.fn();
    const engine = createIsolationEngine({ apply });
    const isolator = await engine.createIsolation(containerConfig);

    expect(isolator.isActive()).toBe(false);
    expect(isolator.getStatus()).toBe('container');
    expect(isolator.getConfig()).toEqual(containerConfig);

    await isolator.isolate(containerConfig);
    expect(isolator.isActive()).toBe(true);
    expect(apply).toHaveBeenCalledWith(containerConfig, 'isolate');

    await isolator.release();
    expect(isolator.isActive()).toBe(false);
    expect(apply).toHaveBeenCalledWith(containerConfig, 'release');

    await expect(isolator.release()).rejects.toThrow(IsolationError);
    await expect(isolator.isolate(containerConfig)).rejects.toThrow(/released/);
    expect(engine.listIsolators()).toEqual([isolator]);
  });

  it('rejects double activation and backend failures', async () => {
    const engine = createIsolationEngine();
    const isolator = await engine.createIsolation(containerConfig);
    await isolator.isolate(containerConfig);
    await expect(isolator.isolate(containerConfig)).rejects.toThrow(
      /already active/,
    );

    const failing = createIsolationEngine({
      apply: async () => {
        throw new Error('cgroup unavailable');
      },
    });
    const broken = await failing.createIsolation(containerConfig);
    await expect(broken.isolate(containerConfig)).rejects.toThrow(
      'cgroup unavailable',
    );
    expect(broken.isActive()).toBe(false);
  });

  it('validates isolation configs', async () => {
    const engine = createIsolationEngine();
    await expect(engine.createIsolation({ level: 'vm' })).rejects.toThrow(
      /seccomp/,
    );
    await expect(
      engine.createIsolation({ level: 'bogus' as never }),
    ).rejects.toThrow(IsolationError);
  });

  it('validates and records resource limits', () => {
    const engine = createIsolationEngine();
    expect(engine.getResourceLimits()).toBeUndefined();
    engine.enforce({ memoryMB: 256, cpuSeconds: 10 });
    expect(engine.getResourceLimits()).toEqual({
      memoryMB: 256,
      cpuSeconds: 10,
    });
    expect(() => engine.enforce({ memoryMB: 0, cpuSeconds: 1 })).toThrow(
      IsolationError,
    );
    expect(() => engine.enforce({ memoryMB: 1, cpuSeconds: -1 })).toThrow(
      IsolationError,
    );
  });
});
