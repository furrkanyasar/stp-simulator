import { describe, it, expect } from 'vitest';
import {
  calculateSTPConvergence,
  compareBridgeId,
  formatBridgeId,
  parseMacToBigInt,
} from '../src/core/stpEngine';
import { PRESET_TOPOLOGIES } from '../src/core/presets';
import { SwitchNode, Port, LinkConnection, DEFAULT_STP_TIMERS } from '../src/core/types';

function makeSwitch(overrides: Partial<SwitchNode> & { id: string; name: string; mac: string }): SwitchNode {
  return {
    priority: 32768,
    vlan: 1,
    x: 0,
    y: 0,
    isRoot: false,
    rootPathCost: Infinity,
    rootPortId: null,
    designatedRootId: null,
    ...overrides,
  };
}

function makePort(overrides: Partial<Port> & { id: string; name: string; switchId: string; portNumber: number }): Port {
  return {
    priority: 128,
    role: 'DISABLED',
    state: 'DISABLED',
    connectedLinkId: null,
    ...overrides,
  };
}

describe('STP Engine — IEEE 802.1D / 802.1w / 802.1s Protocol Compliance', () => {
  it('compares MAC addresses numerically (48-bit BigInt) instead of localeCompare', () => {
    expect(parseMacToBigInt('00-11-22-00-00-FF')).toBeGreaterThan(parseMacToBigInt('00:11:22:00:00:01'));
    expect(compareBridgeId(32768, '00-11-22-00-00-FF', 32768, '00:11:22:00:00:01', 0, 0)).toBeGreaterThan(0);
    expect(compareBridgeId(32768, '00:11:22:00:00:0A', 32768, '00:11:22:00:00:09', 0, 0)).toBeGreaterThan(0);
  });

  it('masks Bridge Priority and System ID Extension without bit overflow', () => {
    expect(formatBridgeId(4096, '00:AA:BB:00:00:01', 0)).toBe('4096.00:aa:bb:00:00:01');
    expect(formatBridgeId(4096, '00:AA:BB:00:00:01', 1)).toBe('4097.00:aa:bb:00:00:01');
    // Priority overflow into sysIdExt is prevented by bit masking
    expect(compareBridgeId(0, '00:00:00:00:00:01', 4096, '00:00:00:00:00:01', 4095, 0)).toBeLessThan(0);
  });

  it('elects independent Root Bridges per island in split networks without blackhole', () => {
    const triangle = PRESET_TOPOLOGIES.find((p) => p.id === 'triangle')!;
    const switches = new Map(triangle.switches.map((s) => [s.id, { ...s }]));
    const ports = new Map(triangle.ports.map((p) => [p.id, { ...p }]));
    // Cut links to SW-1 -> creates two islands: {SW-1} and {SW-2, SW-3}
    const links = new Map(
      triangle.links.map((l) => [
        l.id,
        { ...l, status: l.id === 'link-2-3' ? ('UP' as const) : ('DOWN' as const) },
      ])
    );

    const res = calculateSTPConvergence(switches, ports, links, '802.1w', 'long', DEFAULT_STP_TIMERS, '12:00:00');
    expect(res.rootSwitchIds).toContain('sw-1');
    expect(res.rootSwitchIds).toContain('sw-2');
    expect(res.switches.get('sw-1')?.isRoot).toBe(true);
    expect(res.switches.get('sw-2')?.isRoot).toBe(true);
    expect(res.switches.get('sw-3')?.isRoot).toBe(false);
    expect(res.switches.get('sw-3')?.rootPathCost).toBe(200000);
    // Link 2-3 must be fully FORWARDING (DP <-> RP), NOT blocked as false loop
    expect(res.ports.get('sw2-p2')?.role).toBe('DESIGNATED');
    expect(res.ports.get('sw2-p2')?.state).toBe('FORWARDING');
    expect(res.ports.get('sw3-p2')?.role).toBe('ROOT');
    expect(res.ports.get('sw3-p2')?.state).toBe('FORWARDING');
    // BPDU on link-2-3 must advertise SW-2 as Root (not disconnected SW-1)
    const bpdu23 = res.bpduFrames.get('link-2-3');
    expect(bpdu23?.rootBridgeId).toContain('00:11:22:00:00:02');
    expect(bpdu23?.messageAge).toBe(0);
  });

  it('blocks Root Bridge self-loop port as BACKUP / DISCARDING instead of creating an L2 loop', () => {
    const sw1 = makeSwitch({ id: 'sw-1', name: 'SW-1', priority: 4096, mac: '00:11:22:00:00:01' });
    const p1 = makePort({ id: 'p1', name: 'Gi0/1', switchId: 'sw-1', portNumber: 1, connectedLinkId: 'self-loop' });
    const p2 = makePort({ id: 'p2', name: 'Gi0/2', switchId: 'sw-1', portNumber: 2, connectedLinkId: 'self-loop' });
    const link: LinkConnection = {
      id: 'self-loop',
      switchAId: 'sw-1',
      portAId: 'p1',
      switchBId: 'sw-1',
      portBId: 'p2',
      speed: '1G',
      cost: 20000,
      status: 'UP',
    };

    const res = calculateSTPConvergence(
      new Map([[sw1.id, sw1]]),
      new Map([
        [p1.id, p1],
        [p2.id, p2],
      ]),
      new Map([[link.id, link]]),
      '802.1w',
      'long',
      DEFAULT_STP_TIMERS,
      '12:00:00'
    );

    expect(res.ports.get('p1')?.role).toBe('DESIGNATED');
    expect(res.ports.get('p1')?.state).toBe('FORWARDING');
    expect(res.ports.get('p2')?.role).toBe('BACKUP');
    expect(res.ports.get('p2')?.state).toBe('DISCARDING');
  });

  it('applies IEEE 802.1D 5th tie-breaker (Lowest Receiver Port ID) and supports Port.customCost', () => {
    const sw1 = makeSwitch({ id: 'sw-1', name: 'SW-1', priority: 4096, mac: '00:11:22:00:00:01' });
    const sw2 = makeSwitch({ id: 'sw-2', name: 'SW-2', priority: 32768, mac: '00:11:22:00:00:02' });
    const p1a = makePort({ id: 'p1a', name: 'Gi0/1', switchId: 'sw-1', portNumber: 1, connectedLinkId: 'l1' });
    const p1b = makePort({ id: 'p1b', name: 'Gi0/2', switchId: 'sw-1', portNumber: 2, connectedLinkId: 'l2' });
    const p2a = makePort({ id: 'p2a', name: 'Gi0/1', switchId: 'sw-2', portNumber: 1, connectedLinkId: 'l1', customCost: 500 });
    const p2b = makePort({ id: 'p2b', name: 'Gi0/2', switchId: 'sw-2', portNumber: 2, connectedLinkId: 'l2', customCost: 100 });

    const l1: LinkConnection = { id: 'l1', switchAId: 'sw-1', portAId: 'p1a', switchBId: 'sw-2', portBId: 'p2a', speed: '1G', cost: 20000, status: 'UP' };
    const l2: LinkConnection = { id: 'l2', switchAId: 'sw-1', portAId: 'p1b', switchBId: 'sw-2', portBId: 'p2b', speed: '1G', cost: 20000, status: 'UP' };

    const res = calculateSTPConvergence(
      new Map([[sw1.id, sw1], [sw2.id, sw2]]),
      new Map([[p1a.id, p1a], [p1b.id, p1b], [p2a.id, p2a], [p2b.id, p2b]]),
      new Map([[l1.id, l1], [l2.id, l2]]),
      '802.1w',
      'long',
      DEFAULT_STP_TIMERS,
      '12:00:00'
    );

    // Port p2b has lower Port.customCost (100 < 500) so it wins ROOT
    expect(res.ports.get('p2b')?.role).toBe('ROOT');
    expect(res.ports.get('p2a')?.role).toBe('ALTERNATE');
    expect(res.switches.get('sw-2')?.rootPathCost).toBe(100);
  });

  it('tracks hop-based Message Age and enforces Max Age expiration without fixed 50-hop cutoff', () => {
    const switches = new Map<string, SwitchNode>();
    const ports = new Map<string, Port>();
    const links = new Map<string, LinkConnection>();

    // 10-switch linear chain with Max Age = 6 -> hops 0..5 reachable, hops 6..9 aged out
    for (let i = 0; i < 10; i += 1) {
      const id = `sw-${i}`;
      switches.set(
        id,
        makeSwitch({
          id,
          name: `SW-${i}`,
          priority: i === 0 ? 4096 : 32768,
          mac: `00:11:22:00:00:${(i + 1).toString(16).padStart(2, '0')}`,
        })
      );
    }

    for (let i = 0; i < 9; i += 1) {
      const lId = `l-${i}`;
      const pA = makePort({ id: `p-${i}-out`, name: 'Gi0/2', switchId: `sw-${i}`, portNumber: 2, connectedLinkId: lId });
      const pB = makePort({ id: `p-${i + 1}-in`, name: 'Gi0/1', switchId: `sw-${i + 1}`, portNumber: 1, connectedLinkId: lId });
      ports.set(pA.id, pA);
      ports.set(pB.id, pB);
      links.set(lId, {
        id: lId,
        switchAId: `sw-${i}`,
        portAId: pA.id,
        switchBId: `sw-${i + 1}`,
        portBId: pB.id,
        speed: '1G',
        cost: 4,
        status: 'UP',
      });
    }

    const res = calculateSTPConvergence(
      switches,
      ports,
      links,
      '802.1D',
      'short',
      { maxAge: 6, helloTime: 2, forwardDelay: 4 },
      '12:00:00'
    );

    expect(res.switches.get('sw-0')?.messageAge).toBe(0);
    expect(res.switches.get('sw-5')?.messageAge).toBe(5);
    expect(res.switches.get('sw-5')?.rootPathCost).toBe(20);
    expect(res.switches.get('sw-6')?.rootPathCost).toBe(Infinity);
    expect(res.bpduFrames.get('l-4')?.messageAge).toBe(4);
    expect(res.logs.some((l) => l.category === 'BPDU')).toBe(true);
  });

  it('uses System ID Extension 0 in 802.1s CIST/MST0 and produces deterministic logs', () => {
    const p2p = PRESET_TOPOLOGIES.find((p) => p.id === 'p2p-2')!;
    const s = new Map(p2p.switches.map((x) => [x.id, { ...x }]));
    const p = new Map(p2p.ports.map((x) => [x.id, { ...x }]));
    const l = new Map(p2p.links.map((x) => [x.id, { ...x }]));

    const r1 = calculateSTPConvergence(s, p, l, '802.1s', 'long', DEFAULT_STP_TIMERS, '12:00:00');
    const r2 = calculateSTPConvergence(s, p, l, '802.1s', 'long', DEFAULT_STP_TIMERS, '12:00:00');

    expect(r1.bpduFrames.get('p2p-link')?.rootBridgeId).toBe('4096.00:11:22:00:00:01');
    expect(r1.logs.map((x) => x.id)).toEqual(r2.logs.map((x) => x.id));
  });
});
