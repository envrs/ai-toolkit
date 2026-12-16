import { describe, expect, it, vi } from 'vitest';
import { CodeExecutionError, createExecutionEngine } from './index';

describe('createExecutionEngine', () => {
  it('fails closed without a runner instead of returning fake success', async () => {
    const engine = createExecutionEngine();
    const result = await engine.execute('print(1)', 'python');

    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toMatch(/No code execution backend/);
    expect(result.executionId).toBe('exec_1');
  });

  it('runs code with configured limits and measures duration', async () => {
    const run = vi.fn(async () => ({
      stdout: 'hello\nworld',
      stderr: '',
      exitCode: 0,
    }));
    const engine = createExecutionEngine({ run, memoryMB: 64, cpuSeconds: 2 });
    const result = await engine.execute('console.log("hello")', 'javascript');

    expect(result).toMatchObject({
      executionId: 'exec_1',
      stdout: 'hello\nworld',
      stderr: '',
      exitCode: 0,
      success: true,
    });
    expect(result.duration).toBeGreaterThanOrEqual(0);
    expect(run).toHaveBeenCalledWith({
      code: 'console.log("hello")',
      language: 'javascript',
      limits: { memoryMB: 64, cpuSeconds: 2 },
      timeoutMs: 2000,
    });
  });

  it('reports non-zero exits as failures', async () => {
    const engine = createExecutionEngine({
      run: async () => ({ stdout: '', stderr: 'syntax error', exitCode: 2 }),
    });
    const result = await engine.execute('bad', 'javascript');
    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toBe('syntax error');
  });

  it('captures runner throws and timeouts', async () => {
    const throwing = createExecutionEngine({
      run: async () => {
        throw new Error('runner crashed');
      },
    });
    expect((await throwing.execute('x', 'js')).stderr).toBe('runner crashed');

    const slow = createExecutionEngine({
      timeoutMs: 20,
      run: async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
        return { stdout: 'late', stderr: '', exitCode: 0 };
      },
    });
    const timedOut = await slow.execute('x', 'js');
    expect(timedOut.success).toBe(false);
    expect(timedOut.stderr).toMatch(/timed out/);
  });

  it('streams stdout and stderr lines', async () => {
    const engine = createExecutionEngine({
      run: async () => ({ stdout: 'a\nb', stderr: 'oops', exitCode: 0 }),
    });
    const chunks = [];
    for await (const chunk of engine.executeStream('x', 'js'))
      chunks.push(chunk);
    expect(chunks).toEqual(['a', 'b', 'stderr: oops']);
  });

  it('validates and updates resource limits', () => {
    const engine = createExecutionEngine({ memoryMB: 32, cpuSeconds: 1 });
    expect(engine.getResourceLimits()).toEqual({ memoryMB: 32, cpuSeconds: 1 });
    engine.setResourceLimits({ memoryMB: 128, cpuSeconds: 3 });
    expect(engine.getResourceLimits()).toEqual({
      memoryMB: 128,
      cpuSeconds: 3,
    });
    expect(() =>
      engine.setResourceLimits({ memoryMB: 0, cpuSeconds: 1 }),
    ).toThrow(CodeExecutionError);
    expect(() =>
      createExecutionEngine({ memoryMB: -1, cpuSeconds: 1 }),
    ).toThrow(CodeExecutionError);
  });
});
