import React, { useState, useEffect, useRef } from 'react';
import { Language } from '../core/types';
import { getTranslation } from '../core/i18n';
import { useModalA11y } from '../hooks/useModalA11y';
import { Rocket, BookOpen, ChevronRight, ChevronLeft, CheckCircle, HelpCircle, X, Sliders, ShieldCheck } from 'lucide-react';

interface GuidedTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export const GuidedTourModal: React.FC<GuidedTourModalProps> = ({ isOpen, onClose, lang }) => {
  const t = getTranslation(lang);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<'tour' | 'manual'>('tour');
  const [currentStep, setCurrentStep] = useState<number>(0);

  // Reset step & tab whenever the modal is opened so returning users always start cleanly at Step 1
  useEffect(() => {
    if (isOpen) {
      setCurrentStep(0);
      setActiveTab('tour');
    }
  }, [isOpen]);

  const { handleBackdropMouseDown, handleBackdropClick } = useModalA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  const tourSteps = [
    { title: t.tourStep1Title, desc: t.tourStep1Desc, tag: 'ENGINE' },
    { title: t.tourStep2Title, desc: t.tourStep2Desc, tag: 'COST' },
    { title: t.tourStep3Title, desc: t.tourStep3Desc, tag: 'CANVAS' },
    { title: t.tourStep4Title, desc: t.tourStep4Desc, tag: 'WIRING' },
    { title: t.tourStep5Title, desc: t.tourStep5Desc, tag: 'ROOT & PRIORITY' },
    { title: t.tourStep6Title, desc: t.tourStep6Desc, tag: 'PATH COST & SPEED' },
    { title: t.tourStep7Title, desc: t.tourStep7Desc, tag: 'BPDU LOGS' },
    { title: t.tourStep8Title, desc: t.tourStep8Desc, tag: 'FAILOVER SIMULATION' },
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
        aria-labelledby="guided-tour-title"
        tabIndex={-1}
        className="bg-[#111827] border-2 border-amber-400 shadow-2xl rounded-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal Bar */}
        <div className="bg-[#0d1322] border-b border-[#1f293d] p-3 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 bg-amber-500/20 border border-amber-400/60 rounded text-amber-400">
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="guided-tour-title" className="text-sm font-bold text-amber-400 tracking-wide">
                {t.helpTitle}
              </h2>
              <p className="text-[10px] text-slate-400">IEEE 802.1D / 802.1w / 802.1s Network Operating Center</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div role="tablist" className="flex bg-[#0b0f19] border-b border-[#1f293d] px-3 shrink-0">
          <button
            type="button"
            role="tab"
            id="tab-tour"
            aria-selected={activeTab === 'tour'}
            aria-controls="panel-tour"
            onClick={() => setActiveTab('tour')}
            className={`flex items-center space-x-2 px-4 py-2.5 font-bold border-b-2 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
              activeTab === 'tour'
                ? 'border-amber-400 text-amber-400 bg-[#111827]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Rocket className="w-4 h-4" aria-hidden="true" />
            <span>{t.tourTabTitle}</span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-manual"
            aria-selected={activeTab === 'manual'}
            aria-controls="panel-manual"
            onClick={() => setActiveTab('manual')}
            className={`flex items-center space-x-2 px-4 py-2.5 font-bold border-b-2 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
              activeTab === 'manual'
                ? 'border-amber-400 text-amber-400 bg-[#111827]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>{t.manualTabTitle}</span>
          </button>
        </div>

        {/* Modal Content (select-text enables copying guide text) */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4 select-text">
          {activeTab === 'tour' ? (
            <div role="tabpanel" id="panel-tour" aria-labelledby="tab-tour" className="space-y-4">
              {/* Progress Indicator */}
              <div className="flex items-center justify-between bg-[#0b0f19] p-2 rounded border border-[#1f293d]">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                  [{tourSteps[currentStep].tag}] {tourSteps[currentStep].title}
                </span>
                <span className="text-[10px] text-slate-400 font-bold bg-[#1e293b] px-2 py-0.5 rounded shrink-0 ml-2">
                  {currentStep + 1} / {tourSteps.length}
                </span>
              </div>

              {/* Step Card Content */}
              <div className="bg-[#0b0f19] border border-cyan-800/60 p-4 rounded-lg text-slate-200 leading-relaxed text-xs space-y-2">
                <p>{tourSteps[currentStep].desc}</p>
              </div>

              {/* Step Dots Bar */}
              <div className="flex items-center justify-center space-x-1.5 pt-2">
                {tourSteps.map((step, idx) => (
                  <button
                    type="button"
                    key={step.tag}
                    aria-label={`${idx + 1} / ${tourSteps.length}: ${step.title}`}
                    aria-current={idx === currentStep ? 'step' : undefined}
                    onClick={() => setCurrentStep(idx)}
                    className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
                      idx === currentStep ? 'w-6 bg-amber-400' : 'w-2 bg-slate-700 hover:bg-slate-500'
                    }`}
                  />
                ))}
              </div>

              {/* Tour Controls */}
              <div className="flex justify-between items-center pt-3 border-t border-[#1f293d]">
                <button
                  type="button"
                  onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
                  disabled={currentStep === 0}
                  className="flex items-center space-x-1 px-3 py-1.5 bg-[#1e293b] hover:bg-[#334155] disabled:opacity-30 rounded font-bold text-slate-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{t.prevTourStep}</span>
                </button>

                {currentStep < tourSteps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentStep((prev) => Math.min(tourSteps.length - 1, prev + 1))}
                    className="flex items-center space-x-1 px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-bold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400"
                  >
                    <span>{t.nextTourStep}</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex items-center space-x-1 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400"
                  >
                    <CheckCircle className="w-4 h-4" aria-hidden="true" />
                    <span>{t.finishTour}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Fully Localized STP Manual & Operations Checklist Tab */
            <div
              role="tabpanel"
              id="panel-manual"
              aria-labelledby="tab-manual"
              className="space-y-4 text-xs text-slate-300 leading-relaxed font-sans"
            >
              <div className="bg-[#0b0f19] p-3 rounded-lg border border-[#1f293d] space-y-2">
                <h3 className="font-mono text-sm font-bold text-amber-400 flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <span>{t.manualIntroTitle}</span>
                </h3>
                <p>{t.manualIntroBody}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono text-[11px]">
                <div className="bg-[#0b0f19] p-3 rounded border border-emerald-800/60 space-y-1">
                  <span className="font-bold text-emerald-400 uppercase">{t.manualRootCardTitle}</span>
                  <p className="text-slate-300 text-[10px] leading-tight">{t.manualRootCardBody}</p>
                </div>

                <div className="bg-[#0b0f19] p-3 rounded border border-cyan-800/60 space-y-1">
                  <span className="font-bold text-cyan-400 uppercase">{t.manualCostCardTitle}</span>
                  <p className="text-slate-300 text-[10px] leading-tight">{t.manualCostCardBody}</p>
                </div>
              </div>

              <div className="bg-[#0b0f19] p-3 rounded-lg border border-[#1f293d] space-y-2">
                <h4 className="font-mono text-xs font-bold text-cyan-400 flex items-center space-x-1">
                  <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.manualOpsTitle}</span>
                </h4>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300">
                  <li>
                    <strong>{t.manualOp1Label}</strong> {t.manualOp1Desc}
                  </li>
                  <li>
                    <strong>{t.manualOp2Label}</strong> {t.manualOp2Desc}
                  </li>
                  <li>
                    <strong>{t.manualOp3Label}</strong> {t.manualOp3Desc}
                  </li>
                  <li>
                    <strong>{t.manualOp4Label}</strong> {t.manualOp4Desc}
                  </li>
                  <li>
                    <strong>{t.manualOp5Label}</strong> {t.manualOp5Desc}
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
