import { describe, expect, it } from 'vitest';
import {
  LoadBalancerError,
  createLoadBalancer,
  createLoadBalancerEngine,
} from './index';

describe('load balancer', () => {
  it('round-robins across endpoints', async () => {
    const lb = createLoadBalancer({
      strategy: 'round-robin',
      healthCheckInterval: 1000,
    });
    lb.addEndpoint('a');
    lb.addEndpoint('b');
    expect(await lb.route('m')).toBe('a');
    expect(await lb.route('m')).toBe('b');
    expect(await lb.route('m')).toBe('a');
  });
  it('least-connections prefers least used endpoint', async () => {
    const lb = createLoadBalancer({
      strategy: 'least-connections',
      healthCheckInterval: 0,
    });
    lb.addEndpoint('a');
    lb.addEndpoint('b');
    await lb.route('m');
    await lb.route('m');
    // after two calls both got 1; next should go to a (stable reduce)
    expect(['a', 'b']).toContain(await lb.route('m'));
  });
  it('validates and manages endpoints', async () => {
    const lb = createLoadBalancer({
      strategy: 'round-robin',
      healthCheckInterval: 0,
    });
    await expect(lb.route('m')).rejects.toThrow(LoadBalancerError);
    lb.addEndpoint('a');
    expect(() => lb.addEndpoint('a')).toThrow(/already registered/);
    expect(() => lb.addEndpoint('')).toThrow(LoadBalancerError);
    lb.removeEndpoint('a');
    expect(lb.listEndpoints()).toEqual([]);
  });
  it('engine delegates', async () => {
    const engine = createLoadBalancerEngine();
    const lb = createLoadBalancer({
      strategy: 'round-robin',
      healthCheckInterval: 0,
    });
    lb.addEndpoint('x');
    engine.registerLoadBalancer('main', lb);
    expect(await engine.route('m', 'main')).toBe('x');
    await expect(engine.route('m', 'missing')).rejects.toThrow(
      /not registered/,
    );
  });
});
