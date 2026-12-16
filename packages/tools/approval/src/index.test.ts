import { describe, expect, it } from 'vitest';
import { createApprovalGate } from './index';

describe('createApprovalGate', () => {
  it('parks requests until a reviewer approves', async () => {
    const gate = createApprovalGate();

    const decisionPromise = gate.request({
      toolName: 'shell',
      args: { command: 'ls' },
    });

    expect(gate.pendingCount).toBe(1);
    const [pending] = gate.pending();
    expect(pending).toMatchObject({
      toolName: 'shell',
      args: { command: 'ls' },
      status: 'pending',
    });

    expect(gate.approve(pending!.id, 'alice')).toBe(true);
    await expect(decisionPromise).resolves.toEqual({ approved: true });
    expect(gate.pendingCount).toBe(0);
  });

  it('resolves rejections with a reason', async () => {
    const gate = createApprovalGate();
    const decisionPromise = gate.request({ toolName: 'shell', args: {} });

    const [pending] = gate.pending();
    expect(gate.reject(pending!.id, 'too risky', 'bob')).toBe(true);

    await expect(decisionPromise).resolves.toEqual({
      approved: false,
      reason: 'too risky',
    });
  });

  it('returns false when resolving an unknown or already-settled request', async () => {
    const gate = createApprovalGate();
    expect(gate.approve('apr_missing')).toBe(false);

    const decisionPromise = gate.request({ toolName: 'shell', args: {} });
    const [pending] = gate.pending();
    expect(gate.approve(pending!.id)).toBe(true);
    expect(gate.approve(pending!.id)).toBe(false);
    await decisionPromise;
  });

  it('rejects on abort signal', async () => {
    const gate = createApprovalGate();
    const controller = new AbortController();

    const decisionPromise = gate.request({
      toolName: 'shell',
      args: {},
      abortSignal: controller.signal,
    });

    expect(gate.pendingCount).toBe(1);
    controller.abort();

    await expect(decisionPromise).resolves.toEqual({
      approved: false,
      reason: 'Approval request aborted.',
    });
    expect(gate.pendingCount).toBe(0);
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const gate = createApprovalGate();
    const controller = new AbortController();
    controller.abort();

    await expect(
      gate.request({
        toolName: 'shell',
        args: {},
        abortSignal: controller.signal,
      }),
    ).resolves.toEqual({
      approved: false,
      reason: 'Approval request aborted before review.',
    });
    expect(gate.pendingCount).toBe(0);
  });
});
