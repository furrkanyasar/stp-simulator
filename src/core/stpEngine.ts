import {
  SwitchNode,
  Port,
  LinkConnection,
  STPVersion,
  CostStandard,
  ConvergenceResult,
  SyslogEntry,
  PortRole,
  PortState,
  BPDUFrame,
  STPTimers,
  DEFAULT_STP_TIMERS,
} from './types';
import { getLinkCost, sanitizeCustomCost } from './costTable';

const MAX_BRIDGE_PRIORITY = 61440;

/**
 * Normalizes a 16-bit IEEE 802.1D bridge priority to a valid 4096-step value (0–61440).
 */
export function normalizeBridgePriority(priority: number): number {
  if (!Number.isFinite(priority)) return 32768;
  const clamped = Math.max(0, Math.min(MAX_BRIDGE_PRIORITY, Math.trunc(priority)));
  return clamped & 0xf000;
}

/**
 * Computes the 16-bit IEEE 802.1t Bridge Priority + System ID Extension field
 * using bit masking so priority and extended system ID never overflow into each other.
 */
export function computeBridgePriorityField(priority: number, sysIdExt: number = 0): number {
  const priBits = normalizeBridgePriority(priority);
  const extBits = Number.isFinite(sysIdExt) ? Math.max(0, Math.min(4095, Math.trunc(sysIdExt))) & 0x0fff : 0;
  return priBits | extBits;
}

/**
 * Returns the System ID Extension applicable for the active STP standard.
 * - IEEE 802.1D-1998 and IEEE 802.1s CIST/MST0 use System ID Extension 0.
 * - IEEE 802.1w (PVST+/RSTP per-VLAN) carries the 12-bit VLAN ID.
 */
export function getSystemIdExtension(stpVersion: STPVersion, vlan: number = 1): number {
  if (stpVersion === '802.1D' || stpVersion === '802.1s') {
    return 0;
  }
  return Number.isFinite(vlan) ? Math.max(0, Math.min(4095, Math.trunc(vlan))) & 0x0fff : 1;
}

/**
 * Parses an Ethernet MAC address in standard (`:`), hyphen (`-`), or dotted (`.`) form
 * into an exact unsigned 48-bit BigInt for deterministic IEEE 802.1D numeric comparison.
 */
export function parseMacToBigInt(mac: string): bigint {
  const cleaned = mac.trim().replace(/[:\-.]/g, '');
  if (/^[0-9a-fA-F]{12}$/.test(cleaned)) {
    return BigInt(`0x${cleaned}`);
  }
  // Fallback for non-standard/unpadded colon or hyphen octets
  const parts = mac.trim().split(/[:\-.]/).filter(Boolean);
  if (parts.length === 6 && parts.every((p) => /^[0-9a-fA-F]{1,2}$/.test(p))) {
    const padded = parts.map((p) => p.padStart(2, '0')).join('');
    return BigInt(`0x${padded}`);
  }
  return 0xffffffffffffn;
}

export function normalizeMacString(mac: string): string {
  const cleaned = mac.trim().replace(/[:\-.]/g, '');
  if (/^[0-9a-fA-F]{12}$/.test(cleaned)) {
    return cleaned.toLowerCase().match(/.{2}/g)?.join(':') ?? mac.toLowerCase();
  }
  return mac.trim().toLowerCase();
}

export function compareBridgeId(
  aPri: number,
  aMac: string,
  bPri: number,
  bMac: string,
  aSysIdExt: number = 0,
  bSysIdExt: number = 0
): number {
  const aEffectivePri = computeBridgePriorityField(aPri, aSysIdExt);
  const bEffectivePri = computeBridgePriorityField(bPri, bSysIdExt);
  if (aEffectivePri !== bEffectivePri) {
    return aEffectivePri - bEffectivePri;
  }
  const aMacNum = parseMacToBigInt(aMac);
  const bMacNum = parseMacToBigInt(bMac);
  if (aMacNum < bMacNum) return -1;
  if (aMacNum > bMacNum) return 1;
  return 0;
}

export function formatBridgeId(priority: number, mac: string, sysIdExt: number = 0): string {
  return `${computeBridgePriorityField(priority, sysIdExt)}.${normalizeMacString(mac)}`;
}

/**
 * Resolves effective path cost on a receiving port:
 * Port customCost -> Link customCost -> Standard speed cost table.
 */
export function getEffectivePortCost(
  port: Port,
  link: LinkConnection,
  costStandard: CostStandard
): number {
  const portOverride = sanitizeCustomCost(port.customCost, costStandard);
  if (portOverride !== undefined) return portOverride;
  const linkOverride = sanitizeCustomCost(link.customCost, costStandard);
  if (linkOverride !== undefined) return linkOverride;
  return getLinkCost(link.speed, costStandard);
}

/**
 * Main STP convergence engine.
 * Pure & deterministic: supports multi-island (partitioned) topologies via connected
 * components, exact 48-bit MAC comparison, IEEE 802.1D 5-step tie-breaking,
 * hop-based Message Age / Max Age aging, and port/link cost overrides.
 */
export function calculateSTPConvergence(
  switchesInput: Map<string, SwitchNode>,
  portsInput: Map<string, Port>,
  linksInput: Map<string, LinkConnection>,
  stpVersion: STPVersion = '802.1w',
  costStandard: CostStandard = 'long',
  timers: STPTimers = DEFAULT_STP_TIMERS,
  timestamp?: string
): ConvergenceResult {
  const switches = new Map<string, SwitchNode>();
  const ports = new Map<string, Port>();
  const links = new Map<string, LinkConnection>();
  const bpduFrames = new Map<string, BPDUFrame>();

  switchesInput.forEach((s) =>
    switches.set(s.id, {
      ...s,
      isRoot: false,
      rootPathCost: Infinity,
      rootPortId: null,
      designatedRootId: null,
      messageAge: Infinity,
    })
  );
  portsInput.forEach((p) => ports.set(p.id, { ...p, role: 'DISABLED', state: 'DISABLED' }));
  linksInput.forEach((l) => {
    const validCustom = sanitizeCustomCost(l.customCost, costStandard);
    const cost = validCustom ?? getLinkCost(l.speed, costStandard);
    links.set(l.id, { ...l, cost, customCost: validCustom });
  });

  const logs: SyslogEntry[] = [];
  const timeStr = timestamp ?? new Date().toLocaleTimeString('tr-TR', { hour12: false });
  let stepCounter = 1;

  function addLog(
    category: SyslogEntry['category'],
    enMsg: string,
    trMsg: string,
    highlightSwitchId?: string,
    highlightLinkId?: string
  ) {
    const currentStep = stepCounter++;
    logs.push({
      id: `log-${currentStep}`,
      timestamp: timeStr,
      stepNumber: currentStep,
      category,
      messageEn: enMsg,
      messageTr: trMsg,
      highlightSwitchId,
      highlightLinkId,
    });
  }

  addLog(
    'ENGINE',
    `Initializing ${stpVersion} convergence calculation (Cost Standard: ${costStandard.toUpperCase()})...`,
    `${stpVersion} yakınsama hesaplaması başlatılıyor (Maliyet Standardı: ${costStandard.toUpperCase()})...`
  );

  if (stpVersion === '802.1D') {
    const directConv = timers.forwardDelay * 2;
    const indirectConv = timers.maxAge + timers.forwardDelay * 2;
    addLog(
      'TIMER',
      `802.1D Classic STP Timers: Max Age = ${timers.maxAge}s, Hello = ${timers.helloTime}s, Forward Delay = ${timers.forwardDelay}s (${directConv}s direct / ${indirectConv}s indirect convergence).`,
      `802.1D Klasik STP Zamanlayıcıları: Max Age = ${timers.maxAge}sn, Hello = ${timers.helloTime}sn, Forward Delay = ${timers.forwardDelay}sn (Doğrudan ${directConv}sn / Dolaylı ${indirectConv}sn Yakınsama).`
    );
  } else if (stpVersion === '802.1w') {
    addLog(
      'TIMER',
      `802.1w RSTP Rapid Convergence: Proposal/Agreement (P/A) Handshake (~2s). Hello = ${timers.helloTime}s, Max Age = ${timers.maxAge}s.`,
      `802.1w RSTP Hızlı Yakınsama: Proposal/Agreement (P/A) El Sıkışması (~2sn). Hello = ${timers.helloTime}sn, Max Age = ${timers.maxAge}sn.`
    );
  } else {
    addLog(
      'TIMER',
      `802.1s MSTP (CIST/MST0): Region 'NOC-MST-1', Rev 1. Hello = ${timers.helloTime}s, Max Age = ${timers.maxAge}s, Fwd Delay = ${timers.forwardDelay}s.`,
      `802.1s MSTP (CIST/MST0): Bölge 'NOC-MST-1', Rev 1. Hello = ${timers.helloTime}sn, Max Age = ${timers.maxAge}sn, Fwd Delay = ${timers.forwardDelay}sn.`
    );
  }

  if (switches.size === 0) {
    return { switches, ports, links, rootSwitchId: null, rootSwitchIds: [], logs, bpduFrames };
  }

  // Build single-source-of-truth UP-link adjacency from `links`
  const upLinksBySwitch = new Map<string, LinkConnection[]>();
  const validUpLinks: LinkConnection[] = [];
  switches.forEach((_sw, id) => upLinksBySwitch.set(id, []));

  links.forEach((link) => {
    if (link.status !== 'UP') return;
    const portA = ports.get(link.portAId);
    const portB = ports.get(link.portBId);
    if (!portA || !portB) return;
    const swA = switches.get(portA.switchId);
    const swB = switches.get(portB.switchId);
    if (!swA || !swB) return;

    const initialState: PortState = stpVersion === '802.1D' ? 'BLOCKING' : 'DISCARDING';
    portA.state = initialState;
    portB.state = initialState;

    validUpLinks.push(link);
    upLinksBySwitch.get(swA.id)?.push(link);
    if (swB.id !== swA.id) {
      upLinksBySwitch.get(swB.id)?.push(link);
    }
  });

  // Partition switches into connected components over UP links (supports split networks / islands)
  const visited = new Set<string>();
  const components: Array<{ switchIds: Set<string>; links: LinkConnection[]; root: SwitchNode }> = [];

  const getSysExt = (sw: SwitchNode) => getSystemIdExtension(stpVersion, sw.vlan);

  switches.forEach((_sw, startId) => {
    if (visited.has(startId)) return;
    const compSet = new Set<string>();
    const queue: string[] = [startId];
    visited.add(startId);

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      compSet.add(current);
      const incident = upLinksBySwitch.get(current) ?? [];
      for (const link of incident) {
        const pA = ports.get(link.portAId);
        const pB = ports.get(link.portBId);
        if (!pA || !pB) continue;
        const neighborId = pA.switchId === current ? pB.switchId : pA.switchId;
        if (switches.has(neighborId) && !visited.has(neighborId)) {
          visited.add(neighborId);
          queue.push(neighborId);
        }
      }
    }

    // Step 1 (per component): Elect lowest Bridge ID in this connected component
    let compRoot: SwitchNode | null = null;
    compSet.forEach((swId) => {
      const sw = switches.get(swId);
      if (!sw) return;
      if (!compRoot) {
        compRoot = sw;
      } else {
        const cmp = compareBridgeId(
          sw.priority,
          sw.mac,
          compRoot.priority,
          compRoot.mac,
          getSysExt(sw),
          getSysExt(compRoot)
        );
        if (cmp < 0 || (cmp === 0 && sw.id.localeCompare(compRoot.id) < 0)) {
          compRoot = sw;
        }
      }
    });

    if (compRoot) {
      const compLinks = validUpLinks.filter((l) => {
        const pA = ports.get(l.portAId);
        const pB = ports.get(l.portBId);
        return Boolean(pA && pB && compSet.has(pA.switchId) && compSet.has(pB.switchId));
      });
      components.push({ switchIds: compSet, links: compLinks, root: compRoot });
    }
  });

  // Sort components deterministically by their elected Root Bridge ID
  components.sort((a, b) => {
    const cmp = compareBridgeId(
      a.root.priority,
      a.root.mac,
      b.root.priority,
      b.root.mac,
      getSysExt(a.root),
      getSysExt(b.root)
    );
    return cmp !== 0 ? cmp : a.root.id.localeCompare(b.root.id);
  });

  const rootSwitchIds: string[] = [];
  const effectiveMaxAge = Math.max(1, Math.trunc(timers.maxAge));

  for (const comp of components) {
    const rootObj = comp.root;
    const rootId = rootObj.id;
    rootObj.isRoot = true;
    rootObj.rootPathCost = 0;
    rootObj.designatedRootId = rootId;
    rootObj.messageAge = 0;
    rootSwitchIds.push(rootId);

    const rootBidStr = formatBridgeId(rootObj.priority, rootObj.mac, getSysExt(rootObj));
    addLog(
      'ROOT',
      `Switch ${rootObj.name} selected as ROOT BRIDGE (Lowest Bridge ID: ${rootBidStr}).`,
      `${rootObj.name} anahtarı KÖK KÖPRÜ (Root Bridge) seçildi (En Düşük Bridge ID: ${rootBidStr}).`,
      rootId
    );

    // STEP 2: SHORTEST PATH COST + HOP-BASED MESSAGE AGE (Bellman-Ford over V-1 rounds, enforcing Message Age < Max Age)
    const distances = new Map<string, { cost: number; messageAge: number }>();
    comp.switchIds.forEach((id) => {
      distances.set(id, { cost: id === rootId ? 0 : Infinity, messageAge: id === rootId ? 0 : Infinity });
    });

    const maxRounds = Math.max(1, comp.switchIds.size - 1);
    for (let round = 0; round < maxRounds; round += 1) {
      let changed = false;

      for (const link of comp.links) {
        const pA = ports.get(link.portAId);
        const pB = ports.get(link.portBId);
        if (!pA || !pB) continue;
        if (pA.switchId === pB.switchId) continue; // Self-loops cannot improve shortest path

        const distA = distances.get(pA.switchId);
        const distB = distances.get(pB.switchId);
        if (!distA || !distB) continue;

        // Route A -> B (cost applied at receiving port pB)
        if (distA.cost !== Infinity && distA.messageAge + 1 < effectiveMaxAge) {
          const potentialCost = distA.cost + getEffectivePortCost(pB, link, costStandard);
          const nextAge = distA.messageAge + 1;
          if (potentialCost < distB.cost || (potentialCost === distB.cost && nextAge < distB.messageAge)) {
            distances.set(pB.switchId, { cost: potentialCost, messageAge: nextAge });
            changed = true;
          }
        }

        // Route B -> A (cost applied at receiving port pA)
        if (distB.cost !== Infinity && distB.messageAge + 1 < effectiveMaxAge) {
          const potentialCost = distB.cost + getEffectivePortCost(pA, link, costStandard);
          const nextAge = distB.messageAge + 1;
          if (potentialCost < distA.cost || (potentialCost === distA.cost && nextAge < distA.messageAge)) {
            distances.set(pA.switchId, { cost: potentialCost, messageAge: nextAge });
            changed = true;
          }
        }
      }

      if (!changed) break;
    }

    // Apply computed rootPathCost and messageAge per non-root switch
    comp.switchIds.forEach((swId) => {
      if (swId === rootId) return;
      const sw = switches.get(swId);
      const dist = distances.get(swId);
      if (!sw || !dist) return;
      sw.rootPathCost = dist.cost;
      sw.messageAge = dist.messageAge;
      sw.designatedRootId = dist.cost === Infinity ? null : rootId;

      if (dist.cost === Infinity) {
        addLog(
          'COST',
          `${sw.name} could not reach Root Bridge ${rootObj.name} within Max Age (${effectiveMaxAge}s).`,
          `${sw.name}, Max Age (${effectiveMaxAge}sn) sınırı içinde Kök Köprü ${rootObj.name} cihazına erişemedi.`,
          swId
        );
      } else {
        addLog(
          'COST',
          `${sw.name} calculated Root Path Cost = ${sw.rootPathCost} (Message Age: ${dist.messageAge}s)`,
          `${sw.name} Kök Yol Maliyeti (Root Path Cost) = ${sw.rootPathCost} (Mesaj Yaşı: ${dist.messageAge}sn)`,
          swId
        );
      }
    });

    // STEP 3: ROOT PORT (RP) SELECTION ON NON-ROOT SWITCHES (Full 5-step IEEE 802.1D tie-breaker)
    comp.switchIds.forEach((swId) => {
      if (swId === rootId) return;
      const sw = switches.get(swId);
      if (!sw || sw.rootPathCost === Infinity) return;

      const candidatePorts: Array<{
        port: Port;
        linkId: string;
        totalCost: number;
        senderSwitch: SwitchNode;
        senderPort: Port;
      }> = [];

      const incidentLinks = upLinksBySwitch.get(swId) ?? [];
      for (const link of incidentLinks) {
        const pA = ports.get(link.portAId);
        const pB = ports.get(link.portBId);
        if (!pA || !pB) continue;

        const isLocalA = pA.switchId === swId;
        const localPort = isLocalA ? pA : pB;
        const otherPort = isLocalA ? pB : pA;

        // Self-loops cannot be Root Ports
        if (otherPort.switchId === swId) continue;

        const senderSwitch = switches.get(otherPort.switchId);
        const senderDist = distances.get(otherPort.switchId);
        if (!senderSwitch || !senderDist || senderDist.cost === Infinity) continue;
        if (senderDist.messageAge + 1 >= effectiveMaxAge) continue;

        const totalCost = senderDist.cost + getEffectivePortCost(localPort, link, costStandard);
        candidatePorts.push({
          port: localPort,
          linkId: link.id,
          totalCost,
          senderSwitch,
          senderPort: otherPort,
        });
      }

      if (candidatePorts.length === 0) return;

      candidatePorts.sort((a, b) => {
        // 1. Lowest Root Path Cost
        if (a.totalCost !== b.totalCost) return a.totalCost - b.totalCost;
        // 2. Lowest Sender Bridge ID
        const cmpBID = compareBridgeId(
          a.senderSwitch.priority,
          a.senderSwitch.mac,
          b.senderSwitch.priority,
          b.senderSwitch.mac,
          getSysExt(a.senderSwitch),
          getSysExt(b.senderSwitch)
        );
        if (cmpBID !== 0) return cmpBID;
        // 3. Lowest Sender Port Priority & Port Number
        if (a.senderPort.priority !== b.senderPort.priority) return a.senderPort.priority - b.senderPort.priority;
        if (a.senderPort.portNumber !== b.senderPort.portNumber) return a.senderPort.portNumber - b.senderPort.portNumber;
        // 4. IEEE 802.1D 5th Tie-Breaker: Lowest Receiver Port Priority & Port Number
        if (a.port.priority !== b.port.priority) return a.port.priority - b.port.priority;
        if (a.port.portNumber !== b.port.portNumber) return a.port.portNumber - b.port.portNumber;
        // 5. Deterministic ID tie-breaker
        return a.port.id.localeCompare(b.port.id);
      });

      const winningRP = candidatePorts[0];
      winningRP.port.role = 'ROOT';
      winningRP.port.state = 'FORWARDING';
      sw.rootPortId = winningRP.port.id;

      const roleTag = stpVersion === '802.1s' ? 'ROOT PORT (CIST/MST0) [RP-M0]' : 'ROOT PORT [RP]';
      addLog(
        'ROLE',
        `${sw.name} port ${winningRP.port.name} designated as ${roleTag} (Cost: ${winningRP.totalCost} via ${winningRP.senderSwitch.name}).`,
        `${sw.name} bağlantı noktası ${winningRP.port.name} ${roleTag} olarak belirlendi (Maliyet: ${winningRP.totalCost}, ${winningRP.senderSwitch.name} üzerinden).`,
        swId,
        winningRP.linkId
      );
    });

    // STEP 4: DESIGNATED PORT (DP) & BLOCKED / ALTERNATE / BACKUP SELECTION PER LINK
    for (const link of comp.links) {
      const pA = ports.get(link.portAId);
      const pB = ports.get(link.portBId);
      if (!pA || !pB) continue;

      const swA = switches.get(pA.switchId);
      const swB = switches.get(pB.switchId);
      if (!swA || !swB) continue;

      if (pA.role === 'ROOT') {
        pB.role = 'DESIGNATED';
        pB.state = 'FORWARDING';
        addLog(
          'ROLE',
          `Link ${swA.name}:${pA.name} <-> ${swB.name}:${pB.name} -> ${swB.name}:${pB.name} selected as DESIGNATED PORT [DP].`,
          `Bağlantı ${swA.name}:${pA.name} <-> ${swB.name}:${pB.name} -> ${swB.name}:${pB.name} ATANMIŞ PORT [DP] seçildi.`,
          swB.id,
          link.id
        );
        continue;
      }

      if (pB.role === 'ROOT') {
        pA.role = 'DESIGNATED';
        pA.state = 'FORWARDING';
        addLog(
          'ROLE',
          `Link ${swA.name}:${pA.name} <-> ${swB.name}:${pB.name} -> ${swA.name}:${pA.name} selected as DESIGNATED PORT [DP].`,
          `Bağlantı ${swA.name}:${pA.name} <-> ${swB.name}:${pB.name} -> ${swA.name}:${pA.name} ATANMIŞ PORT [DP] seçildi.`,
          swA.id,
          link.id
        );
        continue;
      }

      // If both endpoints aged out past Max Age, keep both ports blocked
      if (swA.rootPathCost === Infinity && swB.rootPathCost === Infinity) {
        continue;
      }

      let winner: 'A' | 'B' = 'A';
      if (swA.rootPathCost !== swB.rootPathCost) {
        winner = swA.rootPathCost < swB.rootPathCost ? 'A' : 'B';
      } else {
        const cmpBID = compareBridgeId(
          swA.priority,
          swA.mac,
          swB.priority,
          swB.mac,
          getSysExt(swA),
          getSysExt(swB)
        );
        if (cmpBID !== 0) {
          winner = cmpBID < 0 ? 'A' : 'B';
        } else if (pA.priority !== pB.priority) {
          winner = pA.priority < pB.priority ? 'A' : 'B';
        } else if (pA.portNumber !== pB.portNumber) {
          winner = pA.portNumber < pB.portNumber ? 'A' : 'B';
        } else {
          winner = pA.id.localeCompare(pB.id) <= 0 ? 'A' : 'B';
        }
      }

      const dpPort = winner === 'A' ? pA : pB;
      const blockPort = winner === 'A' ? pB : pA;
      const dpSwitch = winner === 'A' ? swA : swB;
      const blockSwitch = winner === 'A' ? swB : swA;

      dpPort.role = 'DESIGNATED';
      dpPort.state = 'FORWARDING';

      const blockedRole: PortRole = swA.id === swB.id ? 'BACKUP' : 'ALTERNATE';
      const blockedState: PortState = stpVersion === '802.1D' ? 'BLOCKING' : 'DISCARDING';
      const displayBlockedRole = stpVersion === '802.1D' ? 'NON-DESIGNATED' : blockedRole;

      blockPort.role = blockedRole;
      blockPort.state = blockedState;

      addLog(
        'LOOP',
        `Potential loop detected on link segment ${swA.name}:${pA.name} <-> ${swB.name}:${pB.name}.`,
        `Segment üzerinde döngü riski algılandı: ${swA.name}:${pA.name} <-> ${swB.name}:${pB.name}.`,
        dpSwitch.id,
        link.id
      );

      const versionDescEn =
        stpVersion === '802.1D'
          ? `BLOCKING state (immediate loop block; recovery transition requires 2 × ${timers.forwardDelay}s Listening/Learning Forward Delay)`
          : stpVersion === '802.1w'
          ? 'DISCARDING state (loop port blocked; RSTP P/A accelerates Designated Port transition)'
          : 'DISCARDING state (CIST/MST0 Instance blocking)';

      const versionDescTr =
        stpVersion === '802.1D'
          ? `BLOCKING durumuna (anlık döngü kesimi; geri dönüş için 2 × ${timers.forwardDelay}sn Listening/Learning İletim Gecikmesi gerekir)`
          : stpVersion === '802.1w'
          ? 'DISCARDING durumuna (döngü portu engellendi; RSTP P/A, Designated Port geçişini hızlandırır)'
          : 'DISCARDING durumuna (CIST/MST0 Örneği engellemesi)';

      addLog(
        'BLOCK',
        `${dpSwitch.name}:${dpPort.name} set to DESIGNATED [DP]. ${blockSwitch.name}:${blockPort.name} placed in ${displayBlockedRole} / ${versionDescEn} to break loop.`,
        `${dpSwitch.name}:${dpPort.name} ATANMIŞ PORT [DP] yapıldı. ${blockSwitch.name}:${blockPort.name} döngüyü kırmak için ${displayBlockedRole} / ${versionDescTr} alındı.`,
        blockSwitch.id,
        link.id
      );
    }

    // Root bridge ports: all UP ports are DESIGNATED except self-loop BACKUP ports
    for (const link of comp.links) {
      const pA = ports.get(link.portAId);
      const pB = ports.get(link.portBId);
      if (pA && pA.switchId === rootId && pA.role !== 'BACKUP') {
        pA.role = 'DESIGNATED';
        pA.state = 'FORWARDING';
      }
      if (pB && pB.switchId === rootId && pB.role !== 'BACKUP') {
        pB.role = 'DESIGNATED';
        pB.state = 'FORWARDING';
      }
    }

    // STEP 5: BUILD SIMULATED BPDU FRAMES PER LINK (only from genuine DESIGNATED ports)
    let componentBpduCount = 0;
    for (const link of comp.links) {
      const pA = ports.get(link.portAId);
      const pB = ports.get(link.portBId);
      if (!pA || !pB) continue;

      let dpPort: Port | null = null;
      if (pA.role === 'DESIGNATED') {
        dpPort = pA;
      } else if (pB.role === 'DESIGNATED') {
        dpPort = pB;
      }
      if (!dpPort) continue;

      const senderSw = switches.get(dpPort.switchId);
      if (!senderSw || !Number.isFinite(senderSw.rootPathCost)) continue;

      const senderBridgeIdStr = formatBridgeId(senderSw.priority, senderSw.mac, getSysExt(senderSw));
      const senderMsgAge = Number.isFinite(senderSw.messageAge) ? (senderSw.messageAge ?? 0) : 0;

      const bpdu: BPDUFrame = {
        rootBridgeId: rootBidStr,
        rootPathCost: senderSw.rootPathCost,
        senderBridgeId: senderBridgeIdStr,
        senderPortId: `${dpPort.priority}.${dpPort.portNumber}`,
        senderPortNumber: dpPort.portNumber,
        senderPortName: dpPort.name,
        senderPortPriority: dpPort.priority,
        messageAge: senderMsgAge,
        maxAge: timers.maxAge,
        helloTime: timers.helloTime,
        forwardDelay: timers.forwardDelay,
      };
      bpduFrames.set(link.id, bpdu);
      componentBpduCount += 1;
    }

    if (componentBpduCount > 0) {
      const bpduType = stpVersion === '802.1D' ? 'Configuration BPDU (Type 0x00)' : stpVersion === '802.1w' ? 'RST BPDU (Type 0x02)' : 'MST BPDU (Type 0x02)';
      addLog(
        'BPDU',
        `Root ${rootObj.name} originated ${bpduType} across ${componentBpduCount} active segment(s) (Hello=${timers.helloTime}s, MaxAge=${timers.maxAge}s).`,
        `Kök Köprü ${rootObj.name}, ${componentBpduCount} aktif segmentte ${bpduType} çerçevesi yayınladı (Hello=${timers.helloTime}sn, MaxAge=${timers.maxAge}sn).`,
        rootId
      );
    }
  }

  const rootNames = rootSwitchIds
    .map((id) => switches.get(id)?.name ?? id)
    .join(', ');

  addLog(
    'ENGINE',
    `Convergence complete for ${stpVersion}. Active Root Bridge(s): ${rootNames}. ${bpduFrames.size} BPDU frame(s) active.`,
    `${stpVersion} yakınsaması tamamlandı. Aktif Kök Köprü(ler): ${rootNames}. ${bpduFrames.size} BPDU çerçevesi aktif.`
  );

  return {
    switches,
    ports,
    links,
    rootSwitchId: rootSwitchIds[0] ?? null,
    rootSwitchIds,
    logs,
    bpduFrames,
  };
}
