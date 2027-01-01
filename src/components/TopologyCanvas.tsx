import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Network, Plug, Play, Pause, Sliders, ZoomIn, ZoomOut, RotateCcw, Scissors, Trash2, Cpu } from 'lucide-react';
import { SwitchNode, Port, LinkConnection, Language, LinkSpeed, STPVersion, CostStandard } from '../core/types';
import { getTranslation } from '../core/i18n';
import { getLinkCost, formatCost, sanitizeCustomCost } from '../core/costTable';
import { useModalA11y } from '../hooks/useModalA11y';

const TRAFFIC_PULSE_DURATION: Record<LinkSpeed, string> = {
  '100G': '0.45s',
  '40G': '0.6s',
  '10G': '0.8s',
  '1G': '1.2s',
  '100M': '1.8s',
  '10M': '2.5s',
};

const SWITCH_CARD_WIDTH = 195;
const SWITCH_CARD_HEIGHT = 175;
const MIN_X = -400;
const MAX_X = 2400;
const MIN_Y = -300;
const MAX_Y = 1600;

interface TopologyCanvasProps {
  switches: Map<string, SwitchNode>;
  ports: Map<string, Port>;
  links: Map<string, LinkConnection>;
  lang: Language;
  stpVersion?: STPVersion;
  costStandard?: CostStandard;
  selectedSwitchId: string | null;
  onSelectSwitch: (id: string | null) => void;
  onUpdateSwitchPosition: (id: string, x: number, y: number) => void;
  onEditSwitch: (sw: SwitchNode) => void;
  onDeleteSwitch: (switchId: string) => void;
  onEditLink: (link: LinkConnection) => void;
  onConnectPorts: (portAId: string, portBId: string) => void;
  onAddPortAndConnect: (sourcePortId: string, targetSwitchId: string) => void;
  onDisconnectPort: (portId: string) => void;
  onAddPortToSwitch: (switchId: string) => string;
  wiringMode: boolean;
  setWiringMode: (val: boolean) => void;
  highlightLinkId?: string;
  highlightSwitchId?: string;
}

interface LinkGeometry {
  pathD: string;
  midX: number;
  midY: number;
  portPosA: { x: number; y: number };
  portPosB: { x: number; y: number };
}

function evalQuadBezier(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

export const TopologyCanvas: React.FC<TopologyCanvasProps> = ({
  switches,
  ports,
  links,
  lang,
  stpVersion = '802.1w',
  costStandard = 'long',
  selectedSwitchId,
  onSelectSwitch,
  onUpdateSwitchPosition,
  onEditSwitch,
  onDeleteSwitch,
  onEditLink,
  onConnectPorts,
  onAddPortAndConnect,
  onDisconnectPort,
  onAddPortToSwitch,
  wiringMode,
  setWiringMode,
  highlightLinkId,
  highlightSwitchId,
}) => {
  const t = getTranslation(lang);
  const canvasRef = useRef<HTMLDivElement>(null);
  const portModalDialogRef = useRef<HTMLDivElement>(null);

  // Zoom & Pan State
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [draggingSwitchId, setDraggingSwitchId] = useState<string | null>(null);

  // Wiring Wizard State
  const [wiringSourcePortId, setWiringSourcePortId] = useState<string | null>(null);
  const [portModalSwitchId, setPortModalSwitchId] = useState<string | null>(null);
  const [wiringSameSwitchNotice, setWiringSameSwitchNotice] = useState<boolean>(false);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [animateTraffic, setAnimateTraffic] = useState<boolean>(true);

  // Refs for single-listener rAF-throttled drag/pan without re-binding window listeners per pixel
  const zoomRef = useRef<number>(zoomLevel);
  const panRef = useRef<{ x: number; y: number }>(panOffset);
  const dragStateRef = useRef<{ switchId: string; offsetX: number; offsetY: number } | null>(null);
  const panStateRef = useRef<{ startX: number; startY: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const updatePosRef = useRef(onUpdateSwitchPosition);

  zoomRef.current = zoomLevel;
  panRef.current = panOffset;
  updatePosRef.current = onUpdateSwitchPosition;

  const screenToCanvas = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const left = rect?.left ?? 0;
    const top = rect?.top ?? 0;
    return {
      x: (clientX - left - panRef.current.x) / zoomRef.current,
      y: (clientY - top - panRef.current.y) / zoomRef.current,
    };
  }, []);

  // Pre-index ports per switch and port coordinates in O(S + P)
  const { portsBySwitch, portCoordsMap } = useMemo(() => {
    const grouped = new Map<string, Port[]>();
    ports.forEach((p) => {
      const list = grouped.get(p.switchId);
      if (list) list.push(p);
      else grouped.set(p.switchId, [p]);
    });

    const coords = new Map<string, { x: number; y: number }>();
    grouped.forEach((swPorts, swId) => {
      const sw = switches.get(swId);
      if (!sw) return;
      swPorts.forEach((p, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        // Align cable anchor cleanly with actual 2-column port grid inside switch card
        coords.set(p.id, {
          x: sw.x + (col === 0 ? 50 : 145),
          y: sw.y + 124 + row * 28,
        });
      });
    });

    return { portsBySwitch: grouped, portCoordsMap: coords };
  }, [switches, ports]);

  // Pre-compute link paths (with Quadratic Bezier curve separation for parallel links & self-loops)
  const linkGeometries = useMemo(() => {
    const pairGroups = new Map<string, LinkConnection[]>();
    links.forEach((link) => {
      const pA = ports.get(link.portAId);
      const pB = ports.get(link.portBId);
      if (!pA || !pB) return;
      const key = [pA.switchId, pB.switchId].sort().join('::');
      const group = pairGroups.get(key);
      if (group) group.push(link);
      else pairGroups.set(key, [link]);
    });

    const geometries = new Map<string, LinkGeometry>();
    pairGroups.forEach((group) => {
      const count = group.length;
      group.forEach((link, idx) => {
        const coordA = portCoordsMap.get(link.portAId) ?? { x: 0, y: 0 };
        const coordB = portCoordsMap.get(link.portBId) ?? { x: 0, y: 0 };
        const pA = ports.get(link.portAId);
        const pB = ports.get(link.portBId);

        if (pA && pB && pA.switchId === pB.switchId) {
          // Self-loop arc below switch card so both ports and badge remain clickable
          const loopSpan = 75 + idx * 32;
          const midBaseX = (coordA.x + coordB.x) / 2;
          const ctrlX = midBaseX;
          const ctrlY = Math.max(coordA.y, coordB.y) + loopSpan;
          const ctrl = { x: ctrlX, y: ctrlY };
          const mid = evalQuadBezier(coordA, ctrl, coordB, 0.5);
          geometries.set(link.id, {
            pathD: `M ${coordA.x} ${coordA.y} Q ${ctrlX} ${ctrlY} ${coordB.x} ${coordB.y}`,
            midX: mid.x,
            midY: mid.y,
            portPosA: evalQuadBezier(coordA, ctrl, coordB, 0.25),
            portPosB: evalQuadBezier(coordA, ctrl, coordB, 0.75),
          });
          return;
        }

        const dx = coordB.x - coordA.x;
        const dy = coordB.y - coordA.y;
        const len = Math.hypot(dx, dy);

        if (count === 1) {
          const midX = (coordA.x + coordB.x) / 2;
          const midY = (coordA.y + coordB.y) / 2;
          const safeLen = len || 1;
          const ux = dx / safeLen;
          const uy = dy / safeLen;
          // Clamp offsetDist so port badges never cross midpoint or invert on short links
          const offsetDist = Math.min(52, len * 0.3);
          geometries.set(link.id, {
            pathD: `M ${coordA.x} ${coordA.y} L ${coordB.x} ${coordB.y}`,
            midX,
            midY,
            portPosA: { x: coordA.x + ux * offsetDist, y: coordA.y + uy * offsetDist },
            portPosB: { x: coordB.x - ux * offsetDist, y: coordB.y - uy * offsetDist },
          });
          return;
        }

        // Parallel links between the same switch pair: spread with perpendicular quadratic Bezier curves
        const safeLen = len || 1;
        const nx = -dy / safeLen;
        const ny = dx / safeLen;
        const curveOffset = (idx - (count - 1) / 2) * 56;
        const ctrl = {
          x: (coordA.x + coordB.x) / 2 + nx * curveOffset,
          y: (coordA.y + coordB.y) / 2 + ny * curveOffset,
        };
        const mid = evalQuadBezier(coordA, ctrl, coordB, 0.5);
        const tPort = len > 0 ? Math.min(0.28, 52 / len) : 0.25;
        geometries.set(link.id, {
          pathD: `M ${coordA.x} ${coordA.y} Q ${ctrl.x} ${ctrl.y} ${coordB.x} ${coordB.y}`,
          midX: mid.x,
          midY: mid.y,
          portPosA: evalQuadBezier(coordA, ctrl, coordB, tPort),
          portPosB: evalQuadBezier(coordA, ctrl, coordB, 1 - tPort),
        });
      });
    });

    return geometries;
  }, [links, ports, portCoordsMap]);

  // Clear stale wiring / modal references when wiringMode turns off or referenced switch/port disappears
  useEffect(() => {
    if (!wiringMode) {
      setWiringSourcePortId(null);
      setPortModalSwitchId(null);
      setWiringSameSwitchNotice(false);
    }
  }, [wiringMode]);

  useEffect(() => {
    if (portModalSwitchId && !switches.has(portModalSwitchId)) {
      setPortModalSwitchId(null);
    }
    if (wiringSourcePortId && !ports.has(wiringSourcePortId)) {
      setWiringSourcePortId(null);
    }
  }, [switches, ports, portModalSwitchId, wiringSourcePortId]);

  // Native non-passive wheel listener with cursor-centered zoom math (avoids passive preventDefault errors)
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const oldZoom = zoomRef.current;
      const zoomDelta = e.deltaY < 0 ? 0.1 : -0.1;
      const nextZoom = Math.max(0.4, Math.min(2.2, Number((oldZoom + zoomDelta).toFixed(2))));
      if (nextZoom === oldZoom) return;

      const canvasX = (cursorX - panRef.current.x) / oldZoom;
      const canvasY = (cursorY - panRef.current.y) / oldZoom;

      setZoomLevel(nextZoom);
      setPanOffset({
        x: Math.round(cursorX - canvasX * nextZoom),
        y: Math.round(cursorY - canvasY * nextZoom),
      });
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, []);

  // Single global pointer/blur listener active ONLY during drag or pan (rAF-throttled)
  useEffect(() => {
    if (!isPanning && !draggingSwitchId) return;

    const flushPointerFrame = () => {
      rafIdRef.current = null;
      const pt = pendingPointerRef.current;
      if (!pt) return;
      pendingPointerRef.current = null;

      if (panStateRef.current) {
        setPanOffset({
          x: Math.round(pt.clientX - panStateRef.current.startX),
          y: Math.round(pt.clientY - panStateRef.current.startY),
        });
      } else if (dragStateRef.current) {
        const canvasPt = screenToCanvas(pt.clientX, pt.clientY);
        const clampedX = Math.max(MIN_X, Math.min(MAX_X, Math.round(canvasPt.x - dragStateRef.current.offsetX)));
        const clampedY = Math.max(MIN_Y, Math.min(MAX_Y, Math.round(canvasPt.y - dragStateRef.current.offsetY)));
        updatePosRef.current(dragStateRef.current.switchId, clampedX, clampedY);
      }
    };

    const endInteraction = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      pendingPointerRef.current = null;
      panStateRef.current = null;
      dragStateRef.current = null;
      setIsPanning(false);
      setDraggingSwitchId(null);
    };

    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        endInteraction();
        return;
      }
      pendingPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(flushPointerFrame);
      }
    };

    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', endInteraction);
    window.addEventListener('pointercancel', endInteraction);
    window.addEventListener('blur', endInteraction);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', endInteraction);
      window.removeEventListener('pointercancel', endInteraction);
      window.removeEventListener('blur', endInteraction);
    };
  }, [isPanning, draggingSwitchId, screenToCanvas]);

  // Escape exits wiring mode when port modal is not open (Port Modal Escape is handled by useModalA11y)
  useEffect(() => {
    if (!wiringMode || portModalSwitchId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWiringSourcePortId(null);
        setWiringSameSwitchNotice(false);
        setWiringMode(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [wiringMode, portModalSwitchId, setWiringMode]);

  const handleClosePortModal = useCallback(() => {
    setPortModalSwitchId(null);
  }, []);

  const isPortModalOpen = Boolean(portModalSwitchId && switches.has(portModalSwitchId));
  const { handleBackdropMouseDown, handleBackdropClick } = useModalA11y(
    isPortModalOpen,
    handleClosePortModal,
    portModalDialogRef
  );

  const getConnectedTargetInfo = (port: Port): string | null => {
    if (!port.connectedLinkId) return null;
    const link = links.get(port.connectedLinkId);
    if (!link) return null;
    const otherPortId = link.portAId === port.id ? link.portBId : link.portAId;
    const otherPort = ports.get(otherPortId);
    if (!otherPort) return null;
    const otherSw = switches.get(otherPort.switchId);
    return `${otherSw?.name || 'SW'}:${otherPort.name}`;
  };

  const handlePointerDownCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragStateRef.current) return;
    panStateRef.current = {
      startX: e.clientX - panRef.current.x,
      startY: e.clientY - panRef.current.y,
    };
    setIsPanning(true);
  };

  const handlePointerDownSwitch = (e: React.PointerEvent<HTMLDivElement>, sw: SwitchNode) => {
    e.stopPropagation();
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    if (wiringMode) {
      const sourcePort = wiringSourcePortId ? ports.get(wiringSourcePortId) : null;
      if (sourcePort && sourcePort.switchId === sw.id) {
        setWiringSameSwitchNotice(true);
        return;
      }
      setWiringSameSwitchNotice(false);
      setPortModalSwitchId(sw.id);
      return;
    }

    onSelectSwitch(sw.id);
    const canvasPt = screenToCanvas(e.clientX, e.clientY);
    dragStateRef.current = {
      switchId: sw.id,
      offsetX: canvasPt.x - sw.x,
      offsetY: canvasPt.y - sw.y,
    };
    setDraggingSwitchId(sw.id);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wiringMode && wiringSourcePortId) {
      setMousePos(screenToCanvas(e.clientX, e.clientY));
    }
  };

  const handleSelectPortInModal = (portId: string) => {
    if (!wiringMode) return;
    if (!wiringSourcePortId) {
      setWiringSourcePortId(portId);
      setWiringSameSwitchNotice(false);
      const startCoord = portCoordsMap.get(portId);
      if (startCoord) setMousePos(startCoord);
      setPortModalSwitchId(null);
    } else {
      const sourcePort = ports.get(wiringSourcePortId);
      const targetPort = ports.get(portId);
      if (sourcePort && targetPort && sourcePort.switchId === targetPort.switchId) {
        setWiringSameSwitchNotice(true);
        setPortModalSwitchId(null);
        return;
      }
      onConnectPorts(wiringSourcePortId, portId);
      setWiringSourcePortId(null);
      setWiringSameSwitchNotice(false);
      setPortModalSwitchId(null);
    }
  };

  const resetView = useCallback(() => {
    const el = canvasRef.current;
    if (!el || switches.size === 0) {
      setZoomLevel(1.0);
      setPanOffset({ x: 0, y: 0 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    switches.forEach((sw) => {
      if (sw.x < minX) minX = sw.x;
      if (sw.y < minY) minY = sw.y;
      if (sw.x + SWITCH_CARD_WIDTH > maxX) maxX = sw.x + SWITCH_CARD_WIDTH;
      if (sw.y + SWITCH_CARD_HEIGHT > maxY) maxY = sw.y + SWITCH_CARD_HEIGHT;
    });

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const rect = el.getBoundingClientRect();
    const padX = 48;
    const padTop = 64;
    const padBottom = 40;
    const availW = Math.max(200, rect.width - padX * 2);
    const availH = Math.max(200, rect.height - padTop - padBottom);

    const fitZoom = Math.max(0.4, Math.min(1.0, Number(Math.min(availW / contentW, availH / contentH).toFixed(2))));
    const nextPanX = Math.round((rect.width - contentW * fitZoom) / 2 - minX * fitZoom);
    const nextPanY = Math.round(padTop + (availH - contentH * fitZoom) / 2 - minY * fitZoom);

    setZoomLevel(fitZoom);
    setPanOffset({ x: nextPanX, y: nextPanY });
  }, [switches]);

  const protocolBadgeText =
    stpVersion === '802.1D'
      ? '802.1D ⏱️ 30s'
      : stpVersion === '802.1w'
      ? '802.1w ⚡ 2s'
      : '802.1s 🌐 MST0';

  const sourcePortObj = wiringSourcePortId ? ports.get(wiringSourcePortId) : null;
  const modalSwitchPorts = portModalSwitchId ? (portsBySwitch.get(portModalSwitchId) ?? []) : [];
  const isModalSameAsSourceSwitch = Boolean(
    sourcePortObj && portModalSwitchId && sourcePortObj.switchId === portModalSwitchId
  );

  return (
    <div
      ref={canvasRef}
      onPointerDown={handlePointerDownCanvas}
      onPointerMove={handleCanvasPointerMove}
      onClick={() => {
        onSelectSwitch(null);
      }}
      className={`relative w-full h-full bg-[#0b0f19] overflow-hidden select-none touch-none ${
        isPanning ? 'cursor-grabbing' : wiringMode ? 'cursor-crosshair' : 'cursor-grab'
      }`}
      style={{
        backgroundImage: 'radial-gradient(#1f293d 1px, transparent 1px)',
        backgroundSize: `${24 * zoomLevel}px ${24 * zoomLevel}px`,
        backgroundPosition: `${panOffset.x}px ${panOffset.y}px`,
      }}
    >
      {/* Top Banner Toolbar */}
      <div className="absolute top-2 left-3 right-3 flex items-center justify-between pointer-events-none z-20">
        <div className="bg-[#111827]/95 border border-[#1f293d] backdrop-blur-sm px-3 py-1.5 rounded text-[11px] text-slate-300 font-mono flex items-center space-x-2 shadow-lg">
          {wiringMode ? (
            <Plug className="w-3.5 h-3.5 text-amber-400 animate-bounce" aria-hidden="true" />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          )}
          <span className="font-bold">
            {wiringMode
              ? wiringSameSwitchNotice
                ? t.wiringSameSwitchWarn
                : wiringSourcePortId
                ? `${t.wiringStep2} (${t.sourceLabel}: ${ports.get(wiringSourcePortId)?.name ?? ''})`
                : t.wiringStep1
              : `${t.modeLabel}: ${protocolBadgeText} | ${t.wiringBannerOff}`}
          </span>
        </div>

        {/* Controls Toolbar */}
        <div
          className="flex items-center space-x-2 pointer-events-auto"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center bg-[#111827] border border-[#1f293d] rounded p-0.5 font-mono text-xs text-slate-300 shadow-md">
            <button
              type="button"
              onClick={() => setZoomLevel((prev) => Math.max(0.4, Number((prev - 0.1).toFixed(2))))}
              className="p-1 hover:bg-[#1e293b] text-slate-300 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              title={t.zoomOut}
              aria-label={t.zoomOut}
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <span className="px-2 font-bold text-[11px] text-cyan-400">
              {Math.round(zoomLevel * 100)}%
            </span>

            <button
              type="button"
              onClick={() => setZoomLevel((prev) => Math.min(2.2, Number((prev + 0.1).toFixed(2))))}
              className="p-1 hover:bg-[#1e293b] text-slate-300 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              title={t.zoomIn}
              aria-label={t.zoomIn}
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={resetView}
              className="p-1 hover:bg-[#1e293b] text-slate-400 hover:text-slate-200 rounded border-l border-[#1f293d] ml-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              title={t.zoomReset}
              aria-label={t.zoomReset}
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            aria-pressed={wiringMode}
            onClick={() => {
              setWiringMode(!wiringMode);
              setWiringSourcePortId(null);
              setWiringSameSwitchNotice(false);
              setPortModalSwitchId(null);
            }}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-mono border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 ${
              wiringMode
                ? 'bg-amber-500 text-slate-950 font-bold border-amber-400 shadow-lg'
                : 'bg-[#111827] text-slate-300 border-[#1f293d] hover:border-slate-500'
            }`}
          >
            <Plug className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{wiringMode ? t.wiringModeOn : t.wiringModeOff}</span>
          </button>

          <button
            type="button"
            aria-pressed={animateTraffic}
            onClick={() => setAnimateTraffic(!animateTraffic)}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded text-xs font-mono border transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 ${
              animateTraffic
                ? 'bg-emerald-950/80 text-emerald-400 border-emerald-700/80'
                : 'bg-[#111827] text-slate-400 border-[#1f293d]'
            }`}
          >
            {animateTraffic ? (
              <Pause className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Play className="w-3 h-3" aria-hidden="true" />
            )}
            <span>
              {t.trafficSimulation}: {animateTraffic ? t.onLabel : t.offLabel}
            </span>
          </button>
        </div>
      </div>

      {/* Scaled & Panned Canvas Viewport */}
      <div
        className="w-full h-full origin-top-left"
        style={{ transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})` }}
      >
        {/* SVG Links Layer (z-0 for cable paths & traffic flow) */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-0" style={{ overflow: 'visible' }}>
          {Array.from(links.values()).map((link) => {
            const portA = ports.get(link.portAId);
            const portB = ports.get(link.portBId);
            const geom = linkGeometries.get(link.id);
            if (!portA || !portB || !geom) return null;

            const isDown = link.status === 'DOWN';
            const isBlocked =
              portA.state === 'BLOCKING' ||
              portA.state === 'DISCARDING' ||
              portB.state === 'BLOCKING' ||
              portB.state === 'DISCARDING';
            const isHighlighted = link.id === highlightLinkId;

            let strokeColor = '#38bdf8';
            let strokeDasharray = 'none';

            if (isDown) {
              strokeColor = '#ef4444';
              strokeDasharray = '6 6';
            } else if (isBlocked) {
              strokeColor = '#f59e0b';
              strokeDasharray = '8 6';
            }

            const pulseDur = TRAFFIC_PULSE_DURATION[link.speed] ?? '1.8s';

            return (
              <g key={link.id} className="pointer-events-auto cursor-pointer">
                {/* Wide invisible hit target for easy interaction at any zoom level */}
                <path
                  d={geom.pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onEditLink(link);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onEditLink(link);
                  }}
                  onClick={(e) => e.stopPropagation()}
                />

                {/* Visible Link Path */}
                <path
                  d={geom.pathD}
                  fill="none"
                  stroke={isHighlighted ? '#eab308' : strokeColor}
                  strokeWidth={isHighlighted ? 4 : isDown ? 3.5 : 3}
                  strokeDasharray={strokeDasharray}
                  className="transition-colors hover:stroke-cyan-300 pointer-events-none"
                />

                {/* Native SVG animated traffic pulse (no CSS transform-origin drift) */}
                {animateTraffic && !isDown && !isBlocked && (
                  <circle r="3.5" fill="#38bdf8" className="pointer-events-none">
                    <animateMotion path={geom.pathD} dur={pulseDur} repeatCount="indefinite" />
                    <animate attributeName="r" values="3;5.5;3" dur="1.2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="1;0.45;1" dur="1.2s" repeatCount="indefinite" />
                  </circle>
                )}
              </g>
            );
          })}

          {/* Cable Drag Preview Line (strictly guarded by wiringMode) */}
          {wiringMode && wiringSourcePortId && (
            <g>
              {(() => {
                const startCoord = portCoordsMap.get(wiringSourcePortId);
                if (!startCoord) return null;
                return (
                  <line
                    x1={startCoord.x}
                    y1={startCoord.y}
                    x2={mousePos.x}
                    y2={mousePos.y}
                    stroke="#f59e0b"
                    strokeWidth="3"
                    strokeDasharray="4 4"
                  />
                );
              })()}
            </g>
          )}
        </svg>

        {/* Switch Nodes Layer (z-10) */}
        {Array.from(switches.values()).map((sw) => {
          const isRoot = sw.isRoot;
          const isSelected = sw.id === selectedSwitchId;
          const isHighlighted = sw.id === highlightSwitchId;
          const swPorts = portsBySwitch.get(sw.id) ?? [];

          return (
            <div
              key={sw.id}
              tabIndex={0}
              role="button"
              aria-label={`${sw.name}${isRoot ? ` (${t.rootBridge})` : ''}, ${t.priority}: ${sw.priority}, ${t.macAddress}: ${sw.mac}`}
              onPointerDown={(e) => handlePointerDownSwitch(e, sw)}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onEditSwitch(sw);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onEditSwitch(sw);
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (wiringMode) {
                    const sourcePort = wiringSourcePortId ? ports.get(wiringSourcePortId) : null;
                    if (sourcePort && sourcePort.switchId === sw.id) {
                      setWiringSameSwitchNotice(true);
                    } else {
                      setWiringSameSwitchNotice(false);
                      setPortModalSwitchId(sw.id);
                    }
                  } else {
                    onEditSwitch(sw);
                  }
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  onUpdateSwitchPosition(sw.id, Math.max(MIN_X, sw.x - 16), sw.y);
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  onUpdateSwitchPosition(sw.id, Math.min(MAX_X, sw.x + 16), sw.y);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  onUpdateSwitchPosition(sw.id, sw.x, Math.max(MIN_Y, sw.y - 16));
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  onUpdateSwitchPosition(sw.id, sw.x, Math.min(MAX_Y, sw.y + 16));
                }
              }}
              className={`absolute z-10 w-[195px] bg-[#111827] border-2 rounded-lg shadow-2xl p-2.5 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isRoot
                  ? 'border-amber-400 shadow-amber-950/50 ring-2 ring-amber-400/30'
                  : isSelected
                  ? 'border-cyan-400 shadow-cyan-950/50'
                  : isHighlighted
                  ? 'border-yellow-400 ring-2 ring-yellow-500/50'
                  : 'border-[#1f293d] hover:border-slate-500'
              }`}
              style={{
                left: `${sw.x}px`,
                top: `${sw.y}px`,
              }}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-1 mb-1 border-b border-[#1f293d]">
                <div className="flex items-center space-x-1.5 min-w-0">
                  {isRoot ? (
                    <span title={t.rootBridge}>
                      <Crown className="w-4 h-4 text-amber-400 fill-amber-400/20 shrink-0" aria-hidden="true" />
                    </span>
                  ) : (
                    <Network className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                  )}
                  <span className="font-mono text-xs font-bold text-slate-100 truncate">{sw.name}</span>
                </div>

                <div className="flex items-center space-x-1 shrink-0">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditSwitch(sw);
                    }}
                    className="p-1 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
                    title={t.editSwitch}
                    aria-label={`${t.editSwitch}: ${sw.name}`}
                  >
                    <Sliders className="w-3 h-3" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSwitch(sw.id);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-950/60 rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                    title={t.deleteSwitch}
                    aria-label={`${t.deleteSwitch}: ${sw.name}`}
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Protocol Badge & Metadata */}
              <div className="space-y-0.5 font-mono text-[10px] text-slate-400">
                <div className="flex justify-between items-center bg-[#0b0f19] px-1 py-0.5 rounded border border-[#1f293d] mb-1">
                  <span className="text-[9px] text-slate-400">{t.modeLabel}:</span>
                  <span className="text-[9px] font-bold text-cyan-400">{protocolBadgeText}</span>
                </div>
                <div className="flex justify-between">
                  <span>PRI:</span>
                  <span className="text-amber-400 font-bold">{sw.priority}</span>
                </div>
                <div className="flex justify-between truncate">
                  <span>MAC:</span>
                  <span className="text-slate-300 truncate">{sw.mac}</span>
                </div>
                <div className="flex justify-between border-t border-[#1f293d]/60 pt-0.5 mt-0.5">
                  <span>COST:</span>
                  <span className={isRoot ? 'text-amber-400 font-bold' : 'text-cyan-400 font-bold'}>
                    {isRoot ? '0 (ROOT)' : sw.rootPathCost === Infinity ? 'INF' : formatCost(sw.rootPathCost, lang)}
                  </span>
                </div>
              </div>

              {/* Spacious 2-Column Port Grid Layout with Protocol-Specific Badges */}
              <div className="grid grid-cols-2 gap-1.5 mt-2 pt-1 border-t border-[#1f293d]">
                {swPorts.map((p) => {
                  let badgeBg = 'bg-slate-800 text-slate-300 border-slate-700';
                  let badgeText = 'DIS';

                  if (p.role === 'ROOT') {
                    badgeBg = 'bg-emerald-950 text-emerald-300 border-emerald-600 font-bold';
                    badgeText = stpVersion === '802.1s' ? 'RP-M0' : 'RP';
                  } else if (p.role === 'DESIGNATED') {
                    badgeBg = 'bg-cyan-950 text-cyan-300 border-cyan-600 font-bold';
                    badgeText = stpVersion === '802.1s' ? 'DP-M0' : 'DP';
                  } else if (p.role === 'ALTERNATE') {
                    badgeBg = 'bg-amber-950 text-amber-300 border-amber-600 font-bold';
                    badgeText =
                      stpVersion === '802.1D'
                        ? 'BLK'
                        : stpVersion === '802.1s'
                        ? 'AP-M0'
                        : 'DISC';
                  } else if (p.role === 'BACKUP') {
                    badgeBg = 'bg-amber-950 text-amber-300 border-amber-600 font-bold';
                    badgeText = stpVersion === '802.1D' ? 'BLK' : 'BKP';
                  }

                  const isOccupied = Boolean(p.connectedLinkId);
                  const isWiringSelected = wiringMode && wiringSourcePortId === p.id;
                  const targetInfo = getConnectedTargetInfo(p);

                  return (
                    <button
                      type="button"
                      key={p.id}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!wiringMode) return;
                        handleSelectPortInModal(p.id);
                      }}
                      className={`flex items-center justify-between px-1.5 py-1 rounded border transition-all relative overflow-hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
                        wiringMode ? 'cursor-pointer' : 'cursor-default'
                      } ${badgeBg} ${
                        isWiringSelected ? 'ring-2 ring-amber-400 scale-105' : wiringMode ? 'hover:scale-105' : ''
                      }`}
                      title={`${p.name} | ${
                        isOccupied ? `${t.portOccupied} (➡️ ${targetInfo ?? '?'})` : t.portAvailable
                      } | ${t.modeLabel}: ${stpVersion} | ${p.role}`}
                      aria-label={`${sw.name} ${p.name} ${badgeText}`}
                    >
                      <div className="flex items-center space-x-1 min-w-0 overflow-hidden">
                        <span
                          className={`w-2 h-2 rounded-full border border-[#0b0f19] shrink-0 ${
                            isOccupied ? 'bg-purple-500' : 'bg-sky-400 animate-pulse'
                          }`}
                        />
                        <span className="text-[9px] font-mono font-bold leading-none truncate">{p.name}</span>
                      </div>
                      <span className="text-[8px] font-mono leading-none px-1 py-0.5 rounded bg-black/40 ml-1 shrink-0">
                        [{badgeText}]
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* High-Level Floating Badges Overlay (z-20) — COST & Port Badges always stay above switch cards */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-20" style={{ overflow: 'visible' }}>
          {Array.from(links.values()).map((link) => {
            const portA = ports.get(link.portAId);
            const portB = ports.get(link.portBId);
            const geom = linkGeometries.get(link.id);
            if (!portA || !portB || !geom) return null;

            const isDown = link.status === 'DOWN';
            const isBlocked =
              portA.state === 'BLOCKING' ||
              portA.state === 'DISCARDING' ||
              portB.state === 'BLOCKING' ||
              portB.state === 'DISCARDING';

            const validCustom = sanitizeCustomCost(link.customCost, costStandard);
            const effectiveCost = validCustom ?? getLinkCost(link.speed, costStandard);
            const displayCostText = isDown ? 'DOWN' : `COST: ${formatCost(effectiveCost, lang)}`;
            const costBoxWidth = Math.max(84, Math.ceil(displayCostText.length * 6.2 + 12));

            return (
              <g key={`floating-badges-${link.id}`} className="pointer-events-auto cursor-pointer">
                {/* Center Bandwidth/Cost Badge */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`${portA.name} - ${portB.name} ${displayCostText}`}
                  transform={`translate(${geom.midX}, ${geom.midY})`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onEditLink(link);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onEditLink(link);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onEditLink(link);
                    }
                  }}
                >
                  <rect
                    x={-costBoxWidth / 2}
                    y="-10"
                    width={costBoxWidth}
                    height="20"
                    rx="4"
                    fill={isDown ? '#450a0a' : isBlocked ? '#451a03' : '#0f172a'}
                    stroke={isDown ? '#f87171' : isBlocked ? '#f59e0b' : validCustom ? '#f59e0b' : '#38bdf8'}
                    strokeWidth="1.5"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill={isDown ? '#fca5a5' : isBlocked ? '#fde68a' : '#7dd3fc'}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono"
                    fontWeight="bold"
                  >
                    {displayCostText}
                  </text>
                </g>

                {/* Port A Floating Label */}
                <g
                  transform={`translate(${geom.portPosA.x}, ${geom.portPosA.y})`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditLink(link);
                  }}
                >
                  <rect
                    x="-22"
                    y="-9"
                    width="44"
                    height="18"
                    rx="4"
                    fill="#0f172a"
                    stroke="#38bdf8"
                    strokeWidth="1.5"
                    className="shadow-xl"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono"
                    fontWeight="bold"
                  >
                    {portA.name}
                  </text>
                </g>

                {/* Port B Floating Label */}
                <g
                  transform={`translate(${geom.portPosB.x}, ${geom.portPosB.y})`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditLink(link);
                  }}
                >
                  <rect
                    x="-22"
                    y="-9"
                    width="44"
                    height="18"
                    rx="4"
                    fill="#0f172a"
                    stroke="#38bdf8"
                    strokeWidth="1.5"
                    className="shadow-xl"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono"
                    fontWeight="bold"
                  >
                    {portB.name}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Centered Port Selector Modal Overlay (Portal outside canvas prevents wheel/pan bleed) */}
      {isPortModalOpen &&
        portModalSwitchId &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 font-mono text-xs select-none"
            onMouseDown={handleBackdropMouseDown}
            onClick={handleBackdropClick}
          >
            <div
              ref={portModalDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="port-selector-modal-title"
              tabIndex={-1}
              className="bg-[#111827] border-2 border-amber-400 shadow-2xl rounded-xl p-4 w-full max-w-md space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
                <span id="port-selector-modal-title" className="font-bold text-amber-400 text-sm">
                  {t.selectPortTitle}
                </span>
                <button
                  type="button"
                  onClick={handleClosePortModal}
                  aria-label={t.close}
                  className="text-slate-400 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded px-1"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {modalSwitchPorts.map((p) => {
                  const isOccupied = Boolean(p.connectedLinkId);
                  const targetInfo = getConnectedTargetInfo(p);

                  return (
                    <div
                      key={p.id}
                      className={`p-2 rounded flex justify-between items-center text-xs border transition-colors ${
                        isOccupied
                          ? 'bg-purple-950/50 border-purple-800 text-purple-200'
                          : 'bg-slate-900 border-slate-700 text-slate-200 font-bold'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isModalSameAsSourceSwitch}
                        onClick={() => handleSelectPortInModal(p.id)}
                        className="flex items-center space-x-2 flex-1 text-left disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 rounded"
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            isOccupied ? 'bg-purple-400' : 'bg-sky-400'
                          }`}
                        />
                        <span className="text-sm font-bold">{p.name}</span>
                        {isOccupied ? (
                          <span className="text-[10px] font-bold text-purple-300 bg-purple-900/60 px-1.5 py-0.5 rounded border border-purple-700">
                            ➡️ {targetInfo}
                          </span>
                        ) : (
                          <span className="text-[10px] uppercase font-bold text-sky-400">
                            ({t.portAvailable})
                          </span>
                        )}
                      </button>

                      {isOccupied && (
                        <button
                          type="button"
                          onClick={() => {
                            onDisconnectPort(p.id);
                          }}
                          className="flex items-center space-x-1 px-2 py-1 bg-rose-900/80 hover:bg-rose-800 text-rose-100 border border-rose-700 rounded text-[10px] font-bold transition-colors ml-2 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
                          title={t.disconnectPort}
                        >
                          <Scissors className="w-3 h-3" aria-hidden="true" />
                          <span>{t.disconnectPort}</span>
                        </button>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  disabled={isModalSameAsSourceSwitch}
                  onClick={() => {
                    if (!wiringSourcePortId) {
                      const newPortId = onAddPortToSwitch(portModalSwitchId);
                      setWiringSourcePortId(newPortId);
                      const sw = switches.get(portModalSwitchId);
                      if (sw) setMousePos({ x: sw.x + 95, y: sw.y + 124 });
                      setPortModalSwitchId(null);
                    } else {
                      // Atomic add-port-and-connect eliminates stale closure race condition
                      onAddPortAndConnect(wiringSourcePortId, portModalSwitchId);
                      setWiringSourcePortId(null);
                      setWiringSameSwitchNotice(false);
                      setPortModalSwitchId(null);
                    }
                  }}
                  className="w-full py-2 bg-[#1e293b] hover:bg-[#334155] disabled:opacity-40 disabled:cursor-not-allowed text-cyan-400 font-bold rounded border border-cyan-800/60 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
                >
                  {t.addNewPort}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
