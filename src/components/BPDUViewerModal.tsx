import React, { useEffect, useRef } from 'react';
import { BPDUFrame, Language, LinkConnection, SwitchNode, Port, STPVersion } from '../core/types';
import { getTranslation } from '../core/i18n';
import { formatCost } from '../core/costTable';
import { useModalA11y } from '../hooks/useModalA11y';
import { FileText, X } from 'lucide-react';

interface BPDUViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  link: LinkConnection | null;
  bpdu: BPDUFrame | null;
  switches: Map<string, SwitchNode>;
  ports: Map<string, Port>;
  stpVersion: STPVersion;
  lang: Language;
}

export const BPDUViewerModal: React.FC<BPDUViewerModalProps> = ({
  isOpen,
  onClose,
  link,
  bpdu,
  switches,
  ports,
  stpVersion,
  lang,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const isVisible = isOpen && Boolean(link) && Boolean(bpdu);

  // Auto-close cleanly if the viewed link was deleted or went DOWN while open
  useEffect(() => {
    if (isOpen && (!link || !bpdu)) {
      onClose();
    }
  }, [isOpen, link, bpdu, onClose]);

  const { handleBackdropMouseDown, handleBackdropClick } = useModalA11y(isVisible, onClose, dialogRef);

  if (!isVisible || !link || !bpdu) return null;

  const t = getTranslation(lang);
  const pA = ports.get(link.portAId);
  const pB = ports.get(link.portBId);
  const swA = pA ? switches.get(pA.switchId) : null;
  const swB = pB ? switches.get(pB.switchId) : null;

  const linkLabel = `${swA?.name || '?'}:${pA?.name || '?'} ↔ ${swB?.name || '?'}:${pB?.name || '?'}`;

  const bpduBannerHeader =
    stpVersion === '802.1D'
      ? 'IEEE 802.1D BPDU — Configuration BPDU (Type 0x00)'
      : stpVersion === '802.1w'
      ? 'IEEE 802.1w RSTP — RST BPDU (Type 0x02)'
      : 'IEEE 802.1s MSTP — MST BPDU (Type 0x02, CIST/MST0)';

  const rows: [string, string][] = [
    [t.bpduRootBridgeId, bpdu.rootBridgeId],
    [t.bpduRootPathCost, formatCost(bpdu.rootPathCost, lang)],
    [t.bpduSenderBridgeId, bpdu.senderBridgeId],
    [t.bpduSenderPortId, `${bpdu.senderPortPriority}.${bpdu.senderPortNumber} (${bpdu.senderPortName})`],
    [t.bpduMessageAge, `${bpdu.messageAge}s`],
    [t.bpduMaxAge, `${bpdu.maxAge}s`],
    [t.bpduHelloTime, `${bpdu.helloTime}s`],
    [t.bpduForwardDelay, `${bpdu.forwardDelay}s`],
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 font-mono text-xs select-none"
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bpdu-viewer-title"
        tabIndex={-1}
        className="bg-[#111827] border-2 border-emerald-500 shadow-2xl rounded-xl p-4 w-full max-w-md space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
          <div className="flex items-center space-x-2">
            <div className="p-1 bg-emerald-950 border border-emerald-700 rounded text-emerald-400">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </div>
            <span id="bpdu-viewer-title" className="font-bold text-emerald-400 text-sm">
              {t.bpduViewerTitle}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="text-slate-400 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Link Label */}
        <div className="bg-[#0b0f19] px-2.5 py-1.5 rounded border border-[#1f293d] text-[10px] text-slate-400 select-text">
          <span className="text-emerald-400 font-bold">{t.linkLabel}:</span>{' '}
          <span className="text-slate-200">{linkLabel}</span>
        </div>

        {/* BPDU Content Table (select-text enables copying BID / cost values) */}
        <div className="bg-[#0b0f19] rounded border border-[#1f293d] overflow-hidden select-text">
          <div className="bg-emerald-950/60 px-2.5 py-1 text-emerald-300 text-[10px] font-bold border-b border-[#1f293d]">
            {bpduBannerHeader}
          </div>
          <table className="w-full text-[11px]">
            <tbody>
              {rows.map(([label, value], idx) => (
                <tr key={label} className={idx % 2 === 0 ? 'bg-[#0b0f19]' : 'bg-[#111827]'}>
                  <th scope="row" className="px-2.5 py-1.5 text-slate-400 font-medium w-[45%] text-left">
                    {label}
                  </th>
                  <td className="px-2.5 py-1.5 text-amber-300 font-bold font-mono">
                    {value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-[#1f293d] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#1e293b] hover:bg-[#334155] text-slate-300 rounded font-bold text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
