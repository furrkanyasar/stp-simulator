import React, { useState, useEffect, useRef } from 'react';
import { LinkConnection, LinkSpeed, Language, STPVersion, CostStandard } from '../core/types';
import { getTranslation } from '../core/i18n';
import { SHORT_COST_TABLE, LONG_COST_TABLE, getLinkCost, getMaxCost, formatCost } from '../core/costTable';
import { validateCustomCostInput } from '../core/validation';
import { useModalA11y } from '../hooks/useModalA11y';
import { Sliders, Activity, Power, Trash2, X, CheckCircle, Zap, Cpu, FileText } from 'lucide-react';

interface LinkInspectorModalProps {
  link: LinkConnection | null;
  onClose: () => void;
  onSave: (updatedLink: LinkConnection) => void;
  onDeleteLink: (linkId: string) => void;
  lang: Language;
  stpVersion?: STPVersion;
  costStandard?: CostStandard;
  onViewBPDU?: (linkId: string) => void;
}

export const LinkInspectorModal: React.FC<LinkInspectorModalProps> = ({
  link,
  onClose,
  onSave,
  onDeleteLink,
  lang,
  stpVersion = '802.1w',
  costStandard = 'long',
  onViewBPDU,
}) => {
  const t = getTranslation(lang);
  const dialogRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<'UP' | 'DOWN'>('UP');
  const [speed, setSpeed] = useState<LinkSpeed>('100M');
  const [customCostText, setCustomCostText] = useState<string>('');
  const [costError, setCostError] = useState<boolean>(false);

  useEffect(() => {
    if (link) {
      setStatus(link.status || 'UP');
      setSpeed(link.speed || '100M');
      setCustomCostText(link.customCost !== undefined ? String(link.customCost) : '');
      setCostError(false);
    }
  }, [link]);

  const { handleBackdropMouseDown, handleBackdropClick } = useModalA11y(Boolean(link), onClose, dialogRef);

  if (!link) return null;

  const isLong = costStandard === 'long';
  const maxCost = getMaxCost(costStandard);
  const costsMap = isLong ? LONG_COST_TABLE : SHORT_COST_TABLE;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCustomCostInput(customCostText, costStandard);
    if (!validation.valid) {
      setCostError(true);
      return;
    }

    setCostError(false);
    onSave({
      ...link,
      status,
      speed,
      customCost: validation.value,
      cost: validation.value ?? getLinkCost(speed, costStandard),
    });
    onClose();
  };

  const speedOptions: { value: LinkSpeed; label: string; cost: number }[] = [
    { value: '100G', label: '100 Gbps (IEEE 802.3ba)', cost: costsMap['100G'] },
    { value: '40G', label: '40 Gbps (IEEE 802.3ba)', cost: costsMap['40G'] },
    { value: '10G', label: '10 Gbps (10G Ultra Fiber)', cost: costsMap['10G'] },
    { value: '1G', label: '1 Gbps (Gigabit Ethernet)', cost: costsMap['1G'] },
    { value: '100M', label: '100 Mbps (Fast Ethernet)', cost: costsMap['100M'] },
    { value: '10M', label: '10 Mbps (Standard Ethernet)', cost: costsMap['10M'] },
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
        aria-labelledby="link-inspector-title"
        tabIndex={-1}
        className="bg-[#111827] border-2 border-cyan-400 shadow-2xl rounded-xl p-4 w-full max-w-md space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
          <div className="flex items-center space-x-2">
            <div className="p-1 bg-cyan-950 border border-cyan-700 rounded text-cyan-400">
              <Sliders className="w-4 h-4" aria-hidden="true" />
            </div>
            <span id="link-inspector-title" className="font-bold text-cyan-400 text-sm">
              {t.inspectorTitleLink}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="text-slate-400 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Active Protocol Banner Indicator */}
        <div className="flex items-center justify-between bg-[#0b0f19] px-2.5 py-1.5 rounded border border-[#1f293d]">
          <span className="text-[10px] text-slate-400 flex items-center space-x-1">
            <Cpu className="w-3 h-3 text-cyan-400" aria-hidden="true" />
            <span>{t.activeProtocolStandard}:</span>
          </span>
          <span className="text-[10px] font-bold text-amber-400">
            {stpVersion} ({isLong ? 'Long 32-bit 802.1t' : 'Short 16-bit'})
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Link Status Control (UP / DOWN) */}
          <div className="space-y-1.5">
            <span className="block text-slate-300 font-bold flex items-center space-x-1">
              <Power className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>{t.linkStatus}:</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={status === 'UP'}
                onClick={() => setStatus('UP')}
                className={`p-2 rounded border font-bold flex items-center justify-center space-x-1.5 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 ${
                  status === 'UP'
                    ? 'bg-emerald-950 border-emerald-500 text-emerald-300 ring-2 ring-emerald-500/40'
                    : 'bg-[#0b0f19] border-[#1f293d] text-slate-400 hover:text-slate-200'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.linkUp}</span>
              </button>

              <button
                type="button"
                aria-pressed={status === 'DOWN'}
                onClick={() => setStatus('DOWN')}
                className={`p-2 rounded border font-bold flex items-center justify-center space-x-1.5 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 ${
                  status === 'DOWN'
                    ? 'bg-rose-950 border-rose-500 text-rose-300 ring-2 ring-rose-500/40 animate-pulse'
                    : 'bg-[#0b0f19] border-[#1f293d] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Power className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.linkDown}</span>
              </button>
            </div>
          </div>

          {/* Bandwidth Speed Selector */}
          <div className="space-y-1.5">
            <label htmlFor="link-speed-select" className="block text-slate-300 font-bold flex items-center space-x-1">
              <Zap className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>
                {t.linkSpeed} ({stpVersion} {t.standardSuffix}):
              </span>
            </label>
            <select
              id="link-speed-select"
              value={speed}
              onChange={(e) => setSpeed(e.target.value as LinkSpeed)}
              className="w-full bg-[#0b0f19] border border-[#1f293d] text-slate-100 font-bold p-2 rounded focus:outline-none focus:border-cyan-400"
            >
              {speedOptions.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#111827] text-slate-200">
                  {opt.label} ➡️ {t.pathCostLabel}: {formatCost(opt.cost, lang)}
                </option>
              ))}
            </select>
          </div>

          {/* Custom Path Cost Override */}
          <div className="space-y-1.5">
            <label htmlFor="link-custom-cost-input" className="block text-slate-300 font-bold flex items-center space-x-1">
              <Activity className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
              <span>{t.customCost}:</span>
            </label>
            <input
              id="link-custom-cost-input"
              type="number"
              min={1}
              max={maxCost}
              step={1}
              aria-invalid={costError}
              aria-describedby={costError ? 'link-custom-cost-error' : undefined}
              placeholder={t.customCostPlaceholder}
              value={customCostText}
              onChange={(e) => {
                setCustomCostText(e.target.value);
                setCostError(false);
              }}
              className={`w-full bg-[#0b0f19] border p-2 rounded text-amber-300 font-bold focus:outline-none ${
                costError ? 'border-rose-500 focus:border-rose-400' : 'border-[#1f293d] focus:border-amber-400'
              }`}
            />
            {costError && (
              <p id="link-custom-cost-error" role="alert" className="text-rose-400 text-[10px] font-bold">
                ⚠️ {t.costErrorInvalid} {formatCost(maxCost, lang)}.
              </p>
            )}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[#1f293d] flex justify-between items-center">
            <button
              type="button"
              onClick={() => {
                onDeleteLink(link.id);
                onClose();
              }}
              className="flex items-center space-x-1 px-3 py-1.5 bg-rose-950 hover:bg-rose-900 text-rose-200 border border-rose-700 rounded font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.deleteLink}</span>
            </button>

            {onViewBPDU && status === 'UP' && link.status === 'UP' && (
              <button
                type="button"
                onClick={() => onViewBPDU(link.id)}
                className="flex items-center space-x-1 px-3 py-1.5 bg-emerald-950 hover:bg-emerald-900 text-emerald-200 border border-emerald-700 rounded font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>BPDU</span>
              </button>
            )}

            <div className="flex space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 bg-[#1e293b] hover:bg-[#334155] text-slate-300 rounded font-bold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-bold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              >
                {t.save}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
