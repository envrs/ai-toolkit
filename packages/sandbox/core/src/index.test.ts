import { describe, expect, it, vi } from 'vitest';
import {
  SandboxError,
  createSandboxManager,
  type SandboxBackend,
  type SandboxConfig,
} from './index';

const config: SandboxConfig = {
  resourceLimits: { memoryMB: 128, cpuSeconds: 5, maxProcesses: 4 },
  isolation: 'container',
};

describe('createSandboxManager', () => {
  it('assigns unique ids and stores sandboxes', () => {
    const manager = createSandboxManager();
    const first = manager.createSandbox(config);
    const second = manager.createSandbox(config);

    expect(first.id).toBe('sbx_1');
    expect(second.id).toBe('sbx_2');
    expect(manager.getSandbox('sbx_1')).toBe(first);
    expect(manager.listSandboxes()).toEqual([first, second]);
    expect(manager.removeSandbox('sbx_1')).toBe(true);
    expect(manager.removeSandbox('sbx_1')).toBe(false);
  });

  it('fails closed when no backend is configured', async () => {
    const manager = createSandboxManager();
    const sandbox = manager.createSandbox(config);
    const result = await sandbox.execute('console.log(1)');

    expect(result.success).toBe(false);
    expect(result.output).toBe('');
    expect(result.error?.message).toMatch(/No sandbox backend/);
  });

  it('runs code through the configured backend with limits', async () => {
    const run = vi.fn<SandboxBackend['run']>(async ({ code }) => ({
      success: true,
      output: `ran: ${code}`,
    }));
    const manager = createSandboxManager({ backend: { run } });
    const sandbox = manager.createSandbox(config);

    const result = await sandbox.execute('1 + 1');
    expect(result).toMatchObject({ success: true, output: 'ran: 1 + 1' });
    expect(run).toHaveBeenCalledWith({
      sandboxId: 'sbx_1',
      code: '1 + 1',
      config,
    });
  });

  it('reports backend throws and failures as failed results', async () => {
    const throwing = createSandboxManager({
      backend: {
        run: async () => {
          throw new Error('runtime crashed');
        },
      },
    });
    const failed = await throwing.createSandbox(config).execute('x');
    expect(failed.success).toBe(false);
    expect(failed.error?.message).toBe('runtime crashed');

    const denying = createSandboxManager({
      backend: {
        run: async () => ({
          success: false,
          output: '',
          error: new SandboxError('policy blocked'),
        }),
      },
    });
    const denied = await denying.createSandbox(config).execute('x');
    expect(denied.success).toBe(false);
    expect(denied.error?.message).toBe('policy blocked');
  });

  it('refuses execution after termination', async () => {
    const manager = createSandboxManager({
      backend: { run: async () => ({ success: true, output: 'ok' }) },
    });
    const sandbox = manager.createSandbox(config);
    await sandbox.terminate();

    const result = await sandbox.execute('x');
    expect(result.success).toBe(false);
    expect(result.error?.message).toMatch(/terminated/);
  });

  it('validates resource limits, isolation, and ids', () => {
    const manager = createSandboxManager();
    expect(() =>
      manager.createSandbox({
        ...config,
        resourceLimits: { ...config.resourceLimits, memoryMB: 0 },
      }),
    ).toThrow(SandboxError);
    expect(() =>
      manager.createSandbox({
        ...config,
        resourceLimits: { ...config.resourceLimits, cpuSeconds: -1 },
      }),
    ).toThrow(SandboxError);
    expect(() =>
      manager.createSandbox({
        ...config,
        resourceLimits: { ...config.resourceLimits, maxProcesses: 1.5 },
      }),
    ).toThrow(SandboxError);
    expect(() =>
      manager.createSandbox({ ...config, isolation: 'invalid' as never }),
    ).toThrow(SandboxError);

    const tiny = createSandboxManager({ generateId: () => 'fixed' });
    tiny.createSandbox(config);
    expect(() => tiny.createSandbox(config)).toThrow(/already exists/);
  });
});
