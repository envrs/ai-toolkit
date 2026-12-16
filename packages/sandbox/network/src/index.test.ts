import { describe, expect, it } from 'vitest';
import {
  NetworkPolicyError,
  createNetworkManager,
  createSandboxNetwork,
} from './index';

describe('createNetworkManager', () => {
  it('denies all traffic by default', () => {
    const network = createNetworkManager();
    expect(network.isAllowed('https://example.com')).toBe(false);
    expect(network.getPolicy()).toEqual({
      allowList: [],
      denyList: [],
      allowPorts: [],
    });
  });

  it('allows only listed hosts and ports, with denyList winning', () => {
    const network = createNetworkManager();
    network.restrict({
      allowList: ['example.com', '*.trusted.org'],
      denyList: ['admin.trusted.org'],
      allowPorts: [443],
    });

    expect(network.isAllowed('https://example.com/path')).toBe(true);
    expect(network.isAllowed('https://api.trusted.org')).toBe(true);
    expect(network.isAllowed('https://admin.trusted.org')).toBe(false);
    expect(network.isAllowed('http://example.com')).toBe(false);
    expect(network.isAllowed('https://evil.com')).toBe(false);
    expect(network.isAllowed('ftp://example.com')).toBe(false);
    expect(network.isAllowed('not a url')).toBe(false);
  });

  it('validates policies and traffic counters', () => {
    const network = createNetworkManager();
    expect(() =>
      network.restrict({
        allowList: [],
        denyList: [],
        allowPorts: [70000],
      }),
    ).toThrow(NetworkPolicyError);
    expect(() => network.recordTraffic(-1, 0)).toThrow(NetworkPolicyError);

    expect(network.getStats()).toEqual({ bytesIn: 0, bytesOut: 0 });
    network.recordTraffic(10, 20);
    network.recordTraffic(5, 5);
    expect(network.getStats()).toEqual({ bytesIn: 15, bytesOut: 25 });
  });
});

describe('createSandboxNetwork', () => {
  it('creates and restricts per-sandbox networks', () => {
    const networks = createSandboxNetwork();
    const network = networks.createNetwork('sbx_1');
    expect(networks.getNetwork('sbx_1')).toBe(network);
    expect(() => networks.createNetwork('sbx_1')).toThrow(NetworkPolicyError);
    expect(() => networks.createNetwork('')).toThrow(NetworkPolicyError);

    networks.restrict('sbx_1', {
      allowList: ['example.com'],
      denyList: [],
      allowPorts: [443],
    });
    expect(network.isAllowed('https://example.com')).toBe(true);
    expect(() =>
      networks.restrict('missing', {
        allowList: [],
        denyList: [],
        allowPorts: [],
      }),
    ).toThrow(/not found/);
  });
});
