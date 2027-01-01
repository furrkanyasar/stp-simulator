import React, { useState, useEffect, useRef } from 'react';
import { STPTimers, Language } from '../core/types';
import { getTranslation } from '../core/i18n';
import { validateSTPTimers } from '../core/validation';
import { useModalA11y } from '../hooks/useModalA11y';
import { Timer, X, Save } from 'lucide-react';

interface STPTimersModalProps {
  isOpen: boolean;
  onClose: () => void;
  timers: STPTimers;
  onSave: (timers: STPTimers) => void;
  lang: Language;
}

export const STPTimersModal: React.FC<STPTimersModalProps> = ({
  isOpen,
  onClose,
  timers,
  onSave,
  lang,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [maxAge, setMaxAge] = useState(timers.maxAge);
  const [helloTime, setHelloTime] = useState(timers.helloTime);
  const [forwardDelay, setForwardDelay] = useState(timers.forwardDelay);

  useEffect(() => {
    if (isOpen) {
      setMaxAge(timers.maxAge);
      setHelloTime(timers.helloTime);
      setForwardDelay(timers.forwardDelay);
    }
  }, [isOpen, timers]);

  const { handleBackdropMouseDown, handleBackdropClick } = useModalA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  const t = getTranslation(lang);
  const isValid = validateSTPTimers({ maxAge, helloTime, forwardDelay });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    onSave({ maxAge, helloTime, forwardDelay });
    onClose();
  };

  const timerFields: {
    id: string;
    label: string;
    value: number;
    setter: (v: number) => void;
    min: number;
    max: number;
    unit: string;
    desc: string;
  }[] = [
    {
      id: 'timer-max-age',
      label: t.bpduMaxAge,
      value: maxAge,
      setter: setMaxAge,
      min: 6,
      max: 40,
      unit: 's',
      desc: t.timerMaxAgeDesc,
    },
    {
      id: 'timer-hello-time',
      label: t.bpduHelloTime,
      value: helloTime,
      setter: setHelloTime,
      min: 1,
      max: 10,
      unit: 's',
      desc: t.timerHelloDesc,
    },
    {
      id: 'timer-forward-delay',
      label: t.bpduForwardDelay,
      value: forwardDelay,
      setter: setForwardDelay,
      min: 4,
      max: 30,
      unit: 's',
      desc: t.timerFwdDelayDesc,
    },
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
        aria-labelledby="stp-timers-title"
        tabIndex={-1}
        className="bg-[#111827] border-2 border-violet-500 shadow-2xl rounded-xl p-4 w-full max-w-md space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center pb-2 border-b border-[#1f293d]">
          <div className="flex items-center space-x-2">
            <div className="p-1 bg-violet-950 border border-violet-700 rounded text-violet-400">
              <Timer className="w-4 h-4" aria-hidden="true" />
            </div>
            <span id="stp-timers-title" className="font-bold text-violet-400 text-sm">
              {t.timersTitle}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="text-slate-400 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-violet-400 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* IEEE Note */}
        <div className="bg-violet-950/30 px-2.5 py-1.5 rounded border border-violet-800/50 text-[10px] text-violet-300">
          {t.timersIeeeNote}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Timer Controls */}
          <div className="space-y-3">
            {timerFields.map((field) => (
              <div key={field.id} className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor={field.id} className="text-slate-300 font-bold text-[11px]">
                    {field.label}
                  </label>
                  <span className="text-amber-400 font-bold text-sm">
                    {field.value}
                    {field.unit}
                  </span>
                </div>
                <input
                  id={field.id}
                  type="range"
                  min={field.min}
                  max={field.max}
                  step={1}
                  value={field.value}
                  onChange={(e) => field.setter(Math.trunc(Number(e.target.value)))}
                  className="w-full h-1.5 bg-[#1e293b] rounded-lg appearance-none cursor-pointer accent-violet-500"
                />
                <div className="flex justify-between text-[9px] text-slate-500">
                  <span>
                    {field.min}
                    {field.unit}
                  </span>
                  <span className="text-slate-400 italic">{field.desc}</span>
                  <span>
                    {field.max}
                    {field.unit}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Convergence Info */}
          <div className="bg-[#0b0f19] px-2.5 py-2 rounded border border-[#1f293d] text-[10px]">
            <div className="flex justify-between text-slate-400">
              <span>{t.timersConvergenceLabel}:</span>
              <span className="text-amber-400 font-bold">
                {forwardDelay * 2}s / {maxAge + forwardDelay * 2}s
              </span>
            </div>
            {!isValid && (
              <div role="alert" className="mt-1.5 text-rose-400 font-bold space-y-0.5">
                <div>⚠️ {t.timersIeeeRulesHeader}</div>
                <div className="text-[9px] font-normal">• 2 × (Fwd Delay - 1) ≥ Max Age</div>
                <div className="text-[9px] font-normal">• Max Age ≥ 2 × (Hello Time + 1)</div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="pt-2 border-t border-[#1f293d] flex justify-end space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-[#1e293b] hover:bg-[#334155] text-slate-300 rounded font-bold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-violet-400"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className={`flex items-center space-x-1 px-4 py-1.5 rounded font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-violet-400 ${
                isValid
                  ? 'bg-violet-600 hover:bg-violet-500 text-white'
                  : 'bg-slate-700 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.apply}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
