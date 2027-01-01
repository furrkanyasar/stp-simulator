import React, { useState, useMemo, useEffect, useRef, useCallback, useReducer } from 'react';
import {
  STPVersion,
  CostStandard,
  Language,
  SwitchNode,
  Port,
  LinkConnection,
  SyslogEntry,
  STPTimers,
  DEFAULT_STP_TIMERS,
} from './core/types';
import { PRESET_TOPOLOGIES, TopologyPreset } from './core/presets';
import { calculateSTPConvergence } from './core/stpEngine';
import { getLinkCost } from './core/costTable';
import { Header } from './components/Header';
import { TopologyCanvas } from './components/TopologyCanvas';
import { SyslogPanel } from './components/SyslogPanel';
import { SwitchInspectorModal } from './components/SwitchInspectorModal';
import { LinkInspectorModal } from './components/LinkInspectorModal';
import { GuidedTourModal } from './components/GuidedTourModal';
import { BPDUViewerModal } from './components/BPDUViewerModal';
import { STPTimersModal } from './components/STPTimersModal';

interface TopologyState {
  switches: Map<string, SwitchNode>;
  ports: Map<string, Port>;
  links: Map<string, LinkConnection>;
}

interface OrderedSyslogEntry extends SyslogEntry {
  order: number;
}

type TopologyAction =
  | { type: 'LOAD_PRESET'; preset: TopologyPreset }
  | { type: 'ADD_SWITCH'; sw: SwitchNode; ports: Port[] }
  | { type: 'DELETE_SWITCH'; switchId: string }
  | { type: 'UPDATE_SWITCH'; sw: SwitchNode }
  | { type: 'UPDATE_LINK'; link: LinkConnection }
  | { type: 'DELETE_LINK'; linkId: string }
  | { type: 'ADD_PORT'; port: Port }
  | {
      type: 'CONNECT_PORTS';
      portAId: string;
      portBId: string;
      newLinkId: string;
      allocPortId: (switchId: string, portNum: number) => string;
      costStandard: CostStandard;
    }
  | {
      type: 'ADD_PORT_AND_CONNECT';
      sourcePortId: string;
      targetSwitchId: string;
      newPortId: string;
      newLinkId: string;
      allocPortId: (switchId: string, portNum: number) => string;
      costStandard: CostStandard;
    }
  | { type: 'CLEAR_CANVAS' };

function getNextPortNumber(ports: Map<string, Port>, switchId: string): number {
  let maxNum = 0;
  ports.forEach((p) => {
    if (p.switchId === switchId && p.portNumber > maxNum) {
      maxNum = p.portNumber;
    }
  });
  return maxNum + 1;
}

function topologyReducer(state: TopologyState, action: TopologyAction): TopologyState {
  switch (action.type) {
    case 'LOAD_PRESET': {
      return {
        switches: new Map(action.preset.switches.map((s) => [s.id, { ...s }])),
        ports: new Map(action.preset.ports.map((p) => [p.id, { ...p }])),
        links: new Map(action.preset.links.map((l) => [l.id, { ...l }])),
      };
    }
    case 'ADD_SWITCH': {
      const switches = new Map(state.switches);
      switches.set(action.sw.id, action.sw);
      const ports = new Map(state.ports);
      action.ports.forEach((p) => ports.set(p.id, p));
      return { ...state, switches, ports };
    }
    case 'DELETE_SWITCH': {
      if (!state.switches.has(action.switchId)) return state;

      const removedPortIds = new Set<string>();
      state.ports.forEach((p) => {
        if (p.switchId === action.switchId) removedPortIds.add(p.id);
      });

      const removedLinkIds = new Set<string>();
      const links = new Map(state.links);
      links.forEach((l, id) => {
        if (
          l.switchAId === action.switchId ||
          l.switchBId === action.switchId ||
          removedPortIds.has(l.portAId) ||
          removedPortIds.has(l.portBId)
        ) {
          removedLinkIds.add(id);
          links.delete(id);
        }
      });

      // Clear dangling connectedLinkId on ALL surviving neighbor ports
      const ports = new Map<string, Port>();
      state.ports.forEach((p, id) => {
        if (removedPortIds.has(id)) return;
        if (p.connectedLinkId && removedLinkIds.has(p.connectedLinkId)) {
          ports.set(id, { ...p, connectedLinkId: null });
        } else {
          ports.set(id, p);
        }
      });

      const switches = new Map(state.switches);
      switches.delete(action.switchId);

      return { switches, ports, links };
    }
    case 'UPDATE_SWITCH': {
      if (!state.switches.has(action.sw.id)) return state;
      const switches = new Map(state.switches);
      switches.set(action.sw.id, { ...action.sw });
      return { ...state, switches };
    }
    case 'UPDATE_LINK': {
      if (!state.links.has(action.link.id)) return state;
      const links = new Map(state.links);
      links.set(action.link.id, { ...action.link });
      return { ...state, links };
    }
    case 'DELETE_LINK': {
      if (!state.links.has(action.linkId)) return state;
      const links = new Map(state.links);
      links.delete(action.linkId);

      const ports = new Map(state.ports);
      ports.forEach((p, id) => {
        if (p.connectedLinkId === action.linkId) {
          ports.set(id, { ...p, connectedLinkId: null });
        }
      });

      return { ...state, ports, links };
    }
    case 'ADD_PORT': {
      if (!state.switches.has(action.port.switchId)) return state;
      const ports = new Map(state.ports);
      ports.set(action.port.id, action.port);
      return { ...state, ports };
    }
    case 'CONNECT_PORTS': {
      const portA = state.ports.get(action.portAId);
      const portB = state.ports.get(action.portBId);
      if (!portA || !portB || portA.switchId === portB.switchId) return state;

      const ports = new Map(state.ports);
      let targetAId = portA.id;
      let targetBId = portB.id;

      if (portA.connectedLinkId) {
        const freeA = Array.from(ports.values()).find(
          (p) => p.switchId === portA.switchId && !p.connectedLinkId && p.id !== portA.id
        );
        if (freeA) {
          targetAId = freeA.id;
        } else {
          const nextNum = getNextPortNumber(ports, portA.switchId);
          targetAId = action.allocPortId(portA.switchId, nextNum);
          ports.set(targetAId, {
            id: targetAId,
            name: `Gi0/${nextNum}`,
            switchId: portA.switchId,
            priority: 128,
            portNumber: nextNum,
            role: 'DISABLED',
            state: 'DISABLED',
            connectedLinkId: null,
          });
        }
      }

      if (portB.connectedLinkId) {
        const freeB = Array.from(ports.values()).find(
          (p) => p.switchId === portB.switchId && !p.connectedLinkId && p.id !== portB.id
        );
        if (freeB) {
          targetBId = freeB.id;
        } else {
          const nextNum = getNextPortNumber(ports, portB.switchId);
          targetBId = action.allocPortId(portB.switchId, nextNum);
          ports.set(targetBId, {
            id: targetBId,
            name: `Gi0/${nextNum}`,
            switchId: portB.switchId,
            priority: 128,
            portNumber: nextNum,
            role: 'DISABLED',
            state: 'DISABLED',
            connectedLinkId: null,
          });
        }
      }

      const finalPortA = ports.get(targetAId);
      const finalPortB = ports.get(targetBId);
      if (!finalPortA || !finalPortB) return state;

      const newLink: LinkConnection = {
        id: action.newLinkId,
        switchAId: finalPortA.switchId,
        portAId: targetAId,
        switchBId: finalPortB.switchId,
        portBId: targetBId,
        speed: '100M',
        cost: getLinkCost('100M', action.costStandard),
        status: 'UP',
      };

      ports.set(targetAId, { ...finalPortA, connectedLinkId: action.newLinkId });
      ports.set(targetBId, { ...finalPortB, connectedLinkId: action.newLinkId });

      const links = new Map(state.links);
      links.set(action.newLinkId, newLink);

      return { ...state, ports, links };
    }
    case 'ADD_PORT_AND_CONNECT': {
      const sourcePort = state.ports.get(action.sourcePortId);
      if (!sourcePort || !state.switches.has(action.targetSwitchId)) return state;
      if (sourcePort.switchId === action.targetSwitchId) return state;

      const ports = new Map(state.ports);
      const nextTargetNum = getNextPortNumber(ports, action.targetSwitchId);
      const newTargetPort: Port = {
        id: action.newPortId,
        name: `Gi0/${nextTargetNum}`,
        switchId: action.targetSwitchId,
        priority: 128,
        portNumber: nextTargetNum,
        role: 'DISABLED',
        state: 'DISABLED',
        connectedLinkId: null,
      };
      ports.set(newTargetPort.id, newTargetPort);

      let targetAId = sourcePort.id;
      if (sourcePort.connectedLinkId) {
        const freeA = Array.from(ports.values()).find(
          (p) => p.switchId === sourcePort.switchId && !p.connectedLinkId && p.id !== sourcePort.id
        );
        if (freeA) {
          targetAId = freeA.id;
        } else {
          const nextNum = getNextPortNumber(ports, sourcePort.switchId);
          targetAId = action.allocPortId(sourcePort.switchId, nextNum);
          ports.set(targetAId, {
            id: targetAId,
            name: `Gi0/${nextNum}`,
            switchId: sourcePort.switchId,
            priority: 128,
            portNumber: nextNum,
            role: 'DISABLED',
            state: 'DISABLED',
            connectedLinkId: null,
          });
        }
      }

      const finalPortA = ports.get(targetAId);
      if (!finalPortA) return state;

      const newLink: LinkConnection = {
        id: action.newLinkId,
        switchAId: finalPortA.switchId,
        portAId: targetAId,
        switchBId: newTargetPort.switchId,
        portBId: newTargetPort.id,
        speed: '100M',
        cost: getLinkCost('100M', action.costStandard),
        status: 'UP',
      };

      ports.set(targetAId, { ...finalPortA, connectedLinkId: action.newLinkId });
      ports.set(newTargetPort.id, { ...newTargetPort, connectedLinkId: action.newLinkId });

      const links = new Map(state.links);
      links.set(action.newLinkId, newLink);

      return { ...state, ports, links };
    }
    case 'CLEAR_CANVAS': {
      return {
        switches: new Map(),
        ports: new Map(),
        links: new Map(),
      };
    }
    default:
      return state;
  }
}

function buildInitialPreset(): TopologyPreset {
  return PRESET_TOPOLOGIES.find((p) => p.id === 'triangle') || PRESET_TOPOLOGIES[0];
}

function buildPositionsFromPreset(preset: TopologyPreset): Map<string, { x: number; y: number }> {
  return new Map(preset.switches.map((s) => [s.id, { x: s.x, y: s.y }]));
}

export const App: React.FC = () => {
  const defaultPreset = useMemo(() => buildInitialPreset(), []);

  // IEEE 802.1w defaults to IEEE 802.1t Long (32-bit) path cost standard
  const [stpVersion, setStpVersion] = useState<STPVersion>('802.1w');
  const [costStandard, setCostStandard] = useState<CostStandard>('long');
  const [lang, setLang] = useState<Language>('tr');
  const [wiringMode, setWiringMode] = useState<boolean>(false);
  const [recalcNonce, setRecalcNonce] = useState<number>(0);
  const [stpTimers, setStpTimers] = useState<STPTimers>({ ...DEFAULT_STP_TIMERS });

  // Modal & Selection State (ID-based so open modals never hold stale object snapshots)
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const [isTimersOpen, setIsTimersOpen] = useState<boolean>(false);
  const [bpduViewerLinkId, setBpduViewerLinkId] = useState<string | null>(null);
  const [selectedSwitchId, setSelectedSwitchId] = useState<string | null>(null);
  const [editingSwitchId, setEditingSwitchId] = useState<string | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);

  // Monotonic counters prevent ID, name, and MAC collisions across add/delete cycles
  const idSeqRef = useRef<number>(100);
  const switchSeqRef = useRef<number>(defaultPreset.switches.length + 1);
  const logOrderRef = useRef<number>(1);
  const [convergenceOrder, setConvergenceOrder] = useState<number>(1);

  const allocId = useCallback((prefix: string) => {
    idSeqRef.current += 1;
    return `${prefix}-${idSeqRef.current}`;
  }, []);

  // Atomic topology state (separated from visual positionsMap so dragging never re-runs STP!)
  const [topology, dispatch] = useReducer(topologyReducer, defaultPreset, (preset) => ({
    switches: new Map(preset.switches.map((s) => [s.id, { ...s }])),
    ports: new Map(preset.ports.map((p) => [p.id, { ...p }])),
    links: new Map(preset.links.map((l) => [l.id, { ...l }])),
  }));

  const [positionsMap, setPositionsMap] = useState<Map<string, { x: number; y: number }>>(() =>
    buildPositionsFromPreset(defaultPreset)
  );

  const [operatorLogs, setOperatorLogs] = useState<OrderedSyslogEntry[]>([]);

  // Synchronize document language attribute for WCAG 3.1.1
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const addOperatorLog = useCallback(
    (category: SyslogEntry['category'], messageEn: string, messageTr: string) => {
      const timeStr = new Date().toLocaleTimeString(lang === 'tr' ? 'tr-TR' : 'en-US', { hour12: false });
      const nextOrder = (logOrderRef.current += 1);
      const entry: OrderedSyslogEntry = {
        id: `op-log-${nextOrder}`,
        timestamp: timeStr,
        category,
        messageEn,
        messageTr,
        order: nextOrder,
      };
      setOperatorLogs((prev) => [...prev, entry].slice(-500));
    },
    [lang]
  );

  const bumpConvergenceOrder = useCallback(() => {
    setConvergenceOrder((logOrderRef.current += 1));
  }, []);

  // Pure STP convergence — completely decoupled from switch (x, y) drag updates
  const baseConvergence = useMemo(() => {
    const timeStr = new Date().toLocaleTimeString('tr-TR', { hour12: false });
    return calculateSTPConvergence(
      topology.switches,
      topology.ports,
      topology.links,
      stpVersion,
      costStandard,
      stpTimers,
      timeStr
    );
    // recalcNonce intentionally triggers manual recalculation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topology.switches, topology.ports, topology.links, stpVersion, costStandard, stpTimers, recalcNonce]);

  // Overlay live switch positions without re-triggering STP engine
  const positionedSwitches = useMemo(() => {
    const merged = new Map<string, SwitchNode>();
    baseConvergence.switches.forEach((sw, id) => {
      const pos = positionsMap.get(id);
      merged.set(id, pos ? { ...sw, x: pos.x, y: pos.y } : sw);
    });
    return merged;
  }, [baseConvergence.switches, positionsMap]);

  // Chronological Syslog merge: operator logs before convergence stay above, after stay below
  const mergedLogs = useMemo(() => {
    const before: SyslogEntry[] = [];
    const after: SyslogEntry[] = [];
    for (const entry of operatorLogs) {
      if (entry.order < convergenceOrder) {
        before.push(entry);
      } else {
        after.push(entry);
      }
    }
    return [...before, ...baseConvergence.logs, ...after];
  }, [operatorLogs, baseConvergence.logs, convergenceOrder]);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = PRESET_TOPOLOGIES.find((p) => p.id === presetId);
      if (!preset) return;

      dispatch({ type: 'LOAD_PRESET', preset });
      setPositionsMap(buildPositionsFromPreset(preset));
      setSelectedSwitchId(null);
      setEditingSwitchId(null);
      setEditingLinkId(null);
      setBpduViewerLinkId(null);
      setWiringMode(false);
      switchSeqRef.current = Math.max(switchSeqRef.current, preset.switches.length + 1);

      addOperatorLog(
        'ACTION',
        `Loaded preset topology: ${preset.nameEn}`,
        `Hazır topoloji yüklendi: ${preset.nameTr}`
      );
      bumpConvergenceOrder();
    },
    [addOperatorLog, bumpConvergenceOrder]
  );

  const handleRecalculate = useCallback(() => {
    addOperatorLog(
      'ENGINE',
      'Manual convergence recalculation triggered by NOC operator.',
      'NOC operatörü tarafından manuel yakınsama tetiklendi.'
    );
    bumpConvergenceOrder();
    setRecalcNonce((prev) => prev + 1);
  }, [addOperatorLog, bumpConvergenceOrder]);

  const handleAddSwitch = useCallback(() => {
    const existingNames = new Set<string>();
    const existingMacs = new Set<string>();
    topology.switches.forEach((s) => {
      existingNames.add(s.name.toUpperCase());
      existingMacs.add(s.mac.toUpperCase());
    });

    let seq = switchSeqRef.current;
    let swName = `SW-${seq}`;
    let newMac = '';

    for (let attempt = 0; attempt < 65536; attempt += 1) {
      swName = `SW-${seq}`;
      const hi = ((seq >> 8) & 0xff).toString(16).padStart(2, '0').toUpperCase();
      const lo = (seq & 0xff).toString(16).padStart(2, '0').toUpperCase();
      newMac = `00:50:56:A1:${hi}:${lo}`;
      if (!existingNames.has(swName.toUpperCase()) && !existingMacs.has(newMac)) {
        break;
      }
      seq += 1;
    }
    switchSeqRef.current = seq + 1;

    const newSwId = allocId('sw');
    const x = 220 + (seq % 4) * 75;
    const y = 160 + (seq % 3) * 75;

    const newSw: SwitchNode = {
      id: newSwId,
      name: swName,
      priority: 32768,
      mac: newMac,
      vlan: 1,
      x,
      y,
      isRoot: false,
      rootPathCost: Infinity,
      rootPortId: null,
      designatedRootId: null,
    };

    const p1: Port = {
      id: allocId(`${newSwId}-p1`),
      name: 'Gi0/1',
      switchId: newSwId,
      priority: 128,
      portNumber: 1,
      role: 'DISABLED',
      state: 'DISABLED',
      connectedLinkId: null,
    };
    const p2: Port = {
      id: allocId(`${newSwId}-p2`),
      name: 'Gi0/2',
      switchId: newSwId,
      priority: 128,
      portNumber: 2,
      role: 'DISABLED',
      state: 'DISABLED',
      connectedLinkId: null,
    };

    dispatch({ type: 'ADD_SWITCH', sw: newSw, ports: [p1, p2] });
    setPositionsMap((prev) => new Map(prev).set(newSwId, { x, y }));

    addOperatorLog(
      'ACTION',
      `Added new switch ${swName} (Priority: 32768, MAC: ${newMac}).`,
      `Yeni anahtar eklendi: ${swName} (Öncelik: 32768, MAC: ${newMac}).`
    );
    bumpConvergenceOrder();
  }, [topology.switches, allocId, addOperatorLog, bumpConvergenceOrder]);

  const handleDeleteSwitch = useCallback(
    (switchId: string) => {
      const sw = topology.switches.get(switchId);
      const removedLinkIds = new Set<string>();
      topology.links.forEach((l, id) => {
        if (l.switchAId === switchId || l.switchBId === switchId) {
          removedLinkIds.add(id);
        }
      });

      dispatch({ type: 'DELETE_SWITCH', switchId });
      setPositionsMap((prev) => {
        if (!prev.has(switchId)) return prev;
        const next = new Map(prev);
        next.delete(switchId);
        return next;
      });

      setSelectedSwitchId((prev) => (prev === switchId ? null : prev));
      setEditingSwitchId((prev) => (prev === switchId ? null : prev));
      setEditingLinkId((prev) => (prev && removedLinkIds.has(prev) ? null : prev));
      setBpduViewerLinkId((prev) => (prev && removedLinkIds.has(prev) ? null : prev));

      addOperatorLog(
        'ACTION',
        `Deleted switch ${sw?.name || switchId}.`,
        `${sw?.name || switchId} anahtarı silindi.`
      );
      bumpConvergenceOrder();
    },
    [topology.switches, topology.links, addOperatorLog, bumpConvergenceOrder]
  );

  const handleUpdateSwitchPosition = useCallback((id: string, x: number, y: number) => {
    setPositionsMap((prev) => {
      const cur = prev.get(id);
      if (cur && cur.x === x && cur.y === y) return prev;
      return new Map(prev).set(id, { x, y });
    });
  }, []);

  const handleSaveSwitch = useCallback(
    (updatedSw: SwitchNode) => {
      dispatch({ type: 'UPDATE_SWITCH', sw: updatedSw });
      addOperatorLog(
        'ACTION',
        `Updated switch ${updatedSw.name} (Priority: ${updatedSw.priority}, MAC: ${updatedSw.mac}).`,
        `${updatedSw.name} anahtarı güncellendi (Öncelik: ${updatedSw.priority}, MAC: ${updatedSw.mac}).`
      );
      bumpConvergenceOrder();
    },
    [addOperatorLog, bumpConvergenceOrder]
  );

  const handleSaveLink = useCallback(
    (updatedLink: LinkConnection) => {
      const prevLink = topology.links.get(updatedLink.id);
      dispatch({ type: 'UPDATE_LINK', link: updatedLink });

      if (updatedLink.status === 'DOWN') {
        if (bpduViewerLinkId === updatedLink.id) setBpduViewerLinkId(null);
        addOperatorLog(
          'FAILOVER',
          `Link ${updatedLink.id} set to LINK DOWN (Shutdown). Failover convergence triggered!`,
          `Hat ${updatedLink.id} KESİLDİ (LINK DOWN / Shutdown). Yedekleme (Failover) yakınsaması tetiklendi!`
        );
      } else if (prevLink?.status === 'DOWN') {
        addOperatorLog(
          'FAILOVER',
          `Link ${updatedLink.id} restored to LINK UP (Operational). Speed: ${updatedLink.speed}.`,
          `Hat ${updatedLink.id} tekrar AKTİF YAPILDI (LINK UP). Hız: ${updatedLink.speed}.`
        );
      } else {
        addOperatorLog(
          'ACTION',
          `Link ${updatedLink.id} updated (Speed: ${updatedLink.speed}${updatedLink.customCost ? `, Custom Cost: ${updatedLink.customCost}` : ''}).`,
          `Hat ${updatedLink.id} güncellendi (Hız: ${updatedLink.speed}${updatedLink.customCost ? `, Özel Maliyet: ${updatedLink.customCost}` : ''}).`
        );
      }
      bumpConvergenceOrder();
    },
    [topology.links, bpduViewerLinkId, addOperatorLog, bumpConvergenceOrder]
  );

  const handleDeleteLink = useCallback(
    (linkId: string, silent = false) => {
      dispatch({ type: 'DELETE_LINK', linkId });
      setEditingLinkId((prev) => (prev === linkId ? null : prev));
      setBpduViewerLinkId((prev) => (prev === linkId ? null : prev));
      if (!silent) {
        addOperatorLog('ACTION', `Deleted cable link ${linkId}.`, `${linkId} kablo bağlantısı silindi.`);
      }
      bumpConvergenceOrder();
    },
    [addOperatorLog, bumpConvergenceOrder]
  );

  const handleConnectPorts = useCallback(
    (portAId: string, portBId: string) => {
      const portA = topology.ports.get(portAId);
      const portB = topology.ports.get(portBId);
      if (!portA || !portB || portA.switchId === portB.switchId) return;

      const swA = topology.switches.get(portA.switchId);
      const swB = topology.switches.get(portB.switchId);
      const newLinkId = allocId('link');

      dispatch({
        type: 'CONNECT_PORTS',
        portAId,
        portBId,
        newLinkId,
        allocPortId: (swId, num) => allocId(`${swId}-p${num}`),
        costStandard,
      });

      addOperatorLog(
        'ACTION',
        `Connected cable between ${swA?.name ?? portA.switchId} and ${swB?.name ?? portB.switchId}.`,
        `${swA?.name ?? portA.switchId} ile ${swB?.name ?? portB.switchId} arasına kablo bağlandı.`
      );
      bumpConvergenceOrder();
    },
    [topology.ports, topology.switches, allocId, costStandard, addOperatorLog, bumpConvergenceOrder]
  );

  const handleAddPortAndConnect = useCallback(
    (sourcePortId: string, targetSwitchId: string) => {
      const sourcePort = topology.ports.get(sourcePortId);
      if (!sourcePort || sourcePort.switchId === targetSwitchId) return;
      if (!topology.switches.has(targetSwitchId)) return;

      const swA = topology.switches.get(sourcePort.switchId);
      const swB = topology.switches.get(targetSwitchId);
      const nextNum = getNextPortNumber(topology.ports, targetSwitchId);
      const newPortId = allocId(`${targetSwitchId}-p${nextNum}`);
      const newLinkId = allocId('link');

      dispatch({
        type: 'ADD_PORT_AND_CONNECT',
        sourcePortId,
        targetSwitchId,
        newPortId,
        newLinkId,
        allocPortId: (swId, num) => allocId(`${swId}-p${num}`),
        costStandard,
      });

      addOperatorLog(
        'ACTION',
        `Added port Gi0/${nextNum} on ${swB?.name ?? targetSwitchId} and connected cable from ${swA?.name ?? sourcePort.switchId}.`,
        `${swB?.name ?? targetSwitchId} üzerinde Gi0/${nextNum} portu eklendi ve ${swA?.name ?? sourcePort.switchId} ile kablo bağlandı.`
      );
      bumpConvergenceOrder();
    },
    [topology.ports, topology.switches, allocId, costStandard, addOperatorLog, bumpConvergenceOrder]
  );

  const handleDisconnectPort = useCallback(
    (portId: string) => {
      const port = topology.ports.get(portId);
      if (!port || !port.connectedLinkId) return;
      const sw = topology.switches.get(port.switchId);
      handleDeleteLink(port.connectedLinkId, true);
      addOperatorLog(
        'ACTION',
        `Disconnected cable from ${sw?.name ?? port.switchId}:${port.name}.`,
        `${sw?.name ?? port.switchId}:${port.name} portundaki kablo söküldü.`
      );
    },
    [topology.ports, topology.switches, handleDeleteLink, addOperatorLog]
  );

  const handleAddPortToSwitch = useCallback(
    (switchId: string): string => {
      const nextNum = getNextPortNumber(topology.ports, switchId);
      const newPortId = allocId(`${switchId}-p${nextNum}`);
      const newPort: Port = {
        id: newPortId,
        name: `Gi0/${nextNum}`,
        switchId,
        priority: 128,
        portNumber: nextNum,
        role: 'DISABLED',
        state: 'DISABLED',
        connectedLinkId: null,
      };
      dispatch({ type: 'ADD_PORT', port: newPort });
      return newPortId;
    },
    [topology.ports, allocId]
  );

  const handleClearCanvas = useCallback(() => {
    dispatch({ type: 'CLEAR_CANVAS' });
    setPositionsMap(new Map());
    setSelectedSwitchId(null);
    setEditingSwitchId(null);
    setEditingLinkId(null);
    setBpduViewerLinkId(null);
    setWiringMode(false);
    addOperatorLog('ACTION', 'Cleared canvas.', 'Tuval üzerindeki tüm cihazlar ve kablolar temizlendi.');
    bumpConvergenceOrder();
  }, [addOperatorLog, bumpConvergenceOrder]);

  const handleSetStpVersion = useCallback(
    (v: STPVersion) => {
      if (v === stpVersion) return;
      setStpVersion(v);
      if (v === '802.1D') {
        setCostStandard('short');
        addOperatorLog(
          'COST',
          '802.1D Classic STP selected: Auto-switched Path Cost standard to IEEE Short 16-bit (1G = 4, 100M = 19).',
          '802.1D Klasik STP seçildi: Yol Maliyeti standardı otomatik olarak IEEE Kısa 16-bit yapıldı (1G = 4, 100M = 19).'
        );
      } else {
        setCostStandard('long');
        addOperatorLog(
          'COST',
          `${v} selected: Auto-switched Path Cost standard to IEEE 802.1t Long 32-bit (1G = 20000, 100M = 200000).`,
          `${v} seçildi: Yol Maliyeti standardı otomatik olarak IEEE 802.1t Uzun 32-bit yapıldı (1G = 20000, 100M = 200000).`
        );
      }
      bumpConvergenceOrder();
    },
    [stpVersion, addOperatorLog, bumpConvergenceOrder]
  );

  const handleSetCostStandard = useCallback(
    (c: CostStandard) => {
      if (c === costStandard) return;
      setCostStandard(c);
      addOperatorLog(
        'COST',
        `Path Cost standard switched to ${c === 'short' ? 'IEEE Short 16-bit' : 'IEEE 802.1t Long 32-bit'}.`,
        `Yol Maliyeti standardı ${c === 'short' ? 'IEEE Kısa 16-bit' : 'IEEE 802.1t Uzun 32-bit'} olarak değiştirildi.`
      );
      bumpConvergenceOrder();
    },
    [costStandard, addOperatorLog, bumpConvergenceOrder]
  );

  const handleEditSwitch = useCallback((sw: SwitchNode) => setEditingSwitchId(sw.id), []);
  const handleEditLink = useCallback((link: LinkConnection) => setEditingLinkId(link.id), []);
  const handleCloseSwitchModal = useCallback(() => setEditingSwitchId(null), []);
  const handleCloseLinkModal = useCallback(() => setEditingLinkId(null), []);
  const handleCloseBpduModal = useCallback(() => setBpduViewerLinkId(null), []);
  const handleOpenTimers = useCallback(() => setIsTimersOpen(true), []);
  const handleCloseTimers = useCallback(() => setIsTimersOpen(false), []);
  const handleOpenHelp = useCallback(() => setIsTourOpen(true), []);
  const handleCloseHelp = useCallback(() => setIsTourOpen(false), []);

  const handleViewBPDU = useCallback(
    (linkId: string) => {
      setEditingLinkId(null);
      setBpduViewerLinkId(linkId);
      const bpdu = baseConvergence.bpduFrames.get(linkId);
      if (bpdu) {
        addOperatorLog(
          'BPDU',
          `Inspected BPDU on ${linkId} (Root: ${bpdu.rootBridgeId}, Cost: ${bpdu.rootPathCost}, MsgAge: ${bpdu.messageAge}s).`,
          `${linkId} üzerindeki BPDU incelendi (Kök: ${bpdu.rootBridgeId}, Maliyet: ${bpdu.rootPathCost}, Mesaj Yaşı: ${bpdu.messageAge}sn).`
        );
      }
    },
    [baseConvergence.bpduFrames, addOperatorLog]
  );

  const handleSaveTimers = useCallback(
    (nextTimers: STPTimers) => {
      setStpTimers(nextTimers);
      addOperatorLog(
        'TIMER',
        `STP Timers updated: Max Age=${nextTimers.maxAge}s, Hello=${nextTimers.helloTime}s, Fwd Delay=${nextTimers.forwardDelay}s.`,
        `STP Zamanlayıcıları güncellendi: Max Age=${nextTimers.maxAge}sn, Hello=${nextTimers.helloTime}sn, Fwd Delay=${nextTimers.forwardDelay}sn.`
      );
      bumpConvergenceOrder();
    },
    [addOperatorLog, bumpConvergenceOrder]
  );

  const editingSwitch = editingSwitchId ? (positionedSwitches.get(editingSwitchId) ?? null) : null;
  const editingLink = editingLinkId ? (baseConvergence.links.get(editingLinkId) ?? null) : null;
  const existingMacs = useMemo(
    () => Array.from(topology.switches.values()).map((s) => s.mac),
    [topology.switches]
  );

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0b0f19] text-slate-100 overflow-hidden font-sans">
      <Header
        stpVersion={stpVersion}
        setStpVersion={handleSetStpVersion}
        costStandard={costStandard}
        setCostStandard={handleSetCostStandard}
        lang={lang}
        setLang={setLang}
        onSelectPreset={handleSelectPreset}
        onRecalculate={handleRecalculate}
        onAddSwitch={handleAddSwitch}
        onClearCanvas={handleClearCanvas}
        onOpenHelp={handleOpenHelp}
        onOpenTimers={handleOpenTimers}
      />

      <div className="flex-1 flex overflow-hidden">
        {/* Left Topology Canvas (65% Width) */}
        <div className="w-[65%] h-full relative border-r border-[#1f293d]">
          <TopologyCanvas
            switches={positionedSwitches}
            ports={baseConvergence.ports}
            links={baseConvergence.links}
            lang={lang}
            stpVersion={stpVersion}
            costStandard={costStandard}
            selectedSwitchId={selectedSwitchId}
            onSelectSwitch={setSelectedSwitchId}
            onUpdateSwitchPosition={handleUpdateSwitchPosition}
            onEditSwitch={handleEditSwitch}
            onDeleteSwitch={handleDeleteSwitch}
            onEditLink={handleEditLink}
            onConnectPorts={handleConnectPorts}
            onAddPortAndConnect={handleAddPortAndConnect}
            onDisconnectPort={handleDisconnectPort}
            onAddPortToSwitch={handleAddPortToSwitch}
            wiringMode={wiringMode}
            setWiringMode={setWiringMode}
          />
        </div>

        {/* Right Syslog Panel (35% Width) */}
        <div className="w-[35%] h-full">
          <SyslogPanel logs={mergedLogs} lang={lang} />
        </div>
      </div>

      {/* Switch Inspector Modal */}
      <SwitchInspectorModal
        sw={editingSwitch}
        existingMacs={existingMacs}
        onClose={handleCloseSwitchModal}
        onSave={handleSaveSwitch}
        onDeleteSwitch={handleDeleteSwitch}
        lang={lang}
      />

      {/* Link Inspector Modal */}
      <LinkInspectorModal
        link={editingLink}
        onClose={handleCloseLinkModal}
        onSave={handleSaveLink}
        onDeleteLink={handleDeleteLink}
        lang={lang}
        stpVersion={stpVersion}
        costStandard={costStandard}
        onViewBPDU={handleViewBPDU}
      />

      {/* BPDU Frame Viewer Modal */}
      <BPDUViewerModal
        isOpen={Boolean(bpduViewerLinkId)}
        onClose={handleCloseBpduModal}
        link={bpduViewerLinkId ? (baseConvergence.links.get(bpduViewerLinkId) ?? null) : null}
        bpdu={bpduViewerLinkId ? (baseConvergence.bpduFrames.get(bpduViewerLinkId) ?? null) : null}
        switches={positionedSwitches}
        ports={baseConvergence.ports}
        stpVersion={stpVersion}
        lang={lang}
      />

      {/* STP Timers Modal */}
      <STPTimersModal
        isOpen={isTimersOpen}
        onClose={handleCloseTimers}
        timers={stpTimers}
        onSave={handleSaveTimers}
        lang={lang}
      />

      {/* Guided Tour Modal */}
      <GuidedTourModal isOpen={isTourOpen} onClose={handleCloseHelp} lang={lang} />
    </div>
  );
};
