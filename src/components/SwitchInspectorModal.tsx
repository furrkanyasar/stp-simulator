import React, { useState, useEffect, useRef } from 'react';
import { SwitchNode, Language } from '../core/types';
import { getTranslation } from '../core/i18n';
import { sanitizeSwitchName, validateMacAddress, isValidBridgePriority, MacValidationError } from '../core/validation';
import { useModalA11y } from '../hooks/useModalA11y';
import { Settings, Trash2, X } from 'lucide-react';

interface SwitchInspectorModalProps {
  sw: SwitchNode | null;
  existingMacs: string[];
  lang: Language;
  onClose: () => void;
  onSave: (updated: SwitchNode) => void;
  onDeleteSwitch: (switchId: string) => void;
}

export const SwitchInspectorModal: React.FC<SwitchInspectorModalProps> = ({
  sw,
  existingMacs,
  lang,
  onClose,
  onSave,
  onDeleteSwitch,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState('');
  const [priority, setPriority] = useState(32768);
  const [mac, setMac] = useState('');
  const [macError, setMacError] = useState<MacValidationError>(null);

  useEffect(() => {
    if (sw) {
      setName(sw.name);
      setPriority(sw.priority);
      setMac(sw.mac);
      setMacError(null);
    }
  }, [sw]);

  const { handleBackdropMouseDown, handleBackdropClick } = useModalA11y(Boolean(sw), onClose, dialogRef);

  if (!sw) return null;
  const t = getTranslation(lang);

  const priorityOptions = Array.from({ length: 16 }, (_, i) => i * 4096);

  const macErrorText =
    macError === 'duplicate'
      ? t.macErrorDuplicate
      : macError === 'reserved'
      ? t.macErrorReserved
      : macError === 'format'
      ? t.macErrorFormat
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sanitizedName = sanitizeSwitchName(name, sw.name);
    const macResult = validateMacAddress(mac, existingMacs, sw.mac);
    if (!macResult.valid) {
      setMacError(macResult.error);
      return;
    }

    const safePriority = isValidBridgePriority(Number(priority)) ? Number(priority) : sw.priority;

    setMacError(null);
    onSave({
      ...sw,
      name: sanitizedName,
      priority: safePriority,
      mac: macResult.normalized,
    });
    onClose();
  };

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
        aria-labelledby="switch-inspector-title"
        tabIndex={-1}
        className="bg-[#111827] border border-[#1f293d] shadow-2xl rounded-xl w-full max-w-md p-4 space-y-4 text-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-[#1f293d]">
          <div className="flex items-center space-x-2 text-cyan-400 font-bold text-sm">
            <Settings className="w-4 h-4" aria-hidden="true" />
            <span id="switch-inspector-title">
              {t.editSwitch}: {sw.name}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="text-slate-400 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Inputs Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-3">
            {/* Switch Name */}
            <div>
              <label htmlFor="switch-name-input" className="block text-slate-400 mb-1">
                {t.switchName}:
              </label>
              <input
                id="switch-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={32}
                className="w-full bg-[#0b0f19] border border-[#1f293d] rounded px-3 py-1.5 text-slate-100 focus:outline-none focus:border-cyan-500 font-mono"
              />
            </div>

            {/* STP Priority Dropdown (Step 4096) */}
            <div>
              <label htmlFor="switch-priority-select" className="block text-slate-400 mb-1">
                {t.priority} {t.priorityStepHint}:
              </label>
              <select
                id="switch-priority-select"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
                className="w-full bg-[#0b0f19] border border-[#1f293d] rounded px-3 py-1.5 text-amber-400 font-bold focus:outline-none focus:border-cyan-500 font-mono"
              >
                {priorityOptions.map((pri) => (
                  <option key={pri} value={pri} className="bg-[#111827] text-slate-100">
                    {pri}{' '}
                    {pri === 4096
                      ? t.priorityPrimaryRootHint
                      : pri === 32768
                      ? t.priorityDefaultHint
                      : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* MAC Address with strict validation */}
            <div>
              <label htmlFor="switch-mac-input" className="block text-slate-400 mb-1">
                {t.macAddress}:
              </label>
              <input
                id="switch-mac-input"
                type="text"
                value={mac}
                aria-invalid={Boolean(macError)}
                aria-describedby={macError ? 'switch-mac-error' : undefined}
                onChange={(e) => {
                  setMac(e.target.value);
                  setMacError(null);
                }}
                placeholder="00:11:22:33:44:55"
                className={`w-full bg-[#0b0f19] border rounded px-3 py-1.5 text-slate-100 focus:outline-none font-mono ${
                  macError ? 'border-rose-500 focus:border-rose-400' : 'border-[#1f293d] focus:border-cyan-500'
                }`}
              />
              {macErrorText && (
                <p id="switch-mac-error" role="alert" className="text-rose-400 text-[10px] mt-1 font-bold">
                  ⚠️ {macErrorText}
                </p>
              )}
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-between pt-3 border-t border-[#1f293d]">
            <button
              type="button"
              onClick={() => {
                onDeleteSwitch(sw.id);
                onClose();
              }}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-rose-950 hover:bg-rose-900 text-rose-300 border border-rose-800 rounded font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.deleteSwitch}</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 bg-[#1e293b] hover:bg-[#334155] text-slate-300 rounded font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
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
