import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { SIZE_GUIDE_DATA } from '../lib/catalog';

interface SizeGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const SizeGuideModal: React.FC<SizeGuideModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-guide-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-2xl bg-[#F7F7F5] rounded-3xl p-6 md:p-8 border border-[#DCDCD5] shadow-2xl">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E5E5DF]">
          <div>
            <h2 id="size-guide-title" className="font-display text-2xl font-bold text-[#111111]">
              ZORVIQUE Fit &amp; Size Guide
            </h2>
            <p className="text-[13px] text-[#6E6E68] mt-1">
              Boxy dropped-shoulder silhouette. Take your usual size for a relaxed drape, or size down for a closer fit.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close size guide"
            className="w-9 h-9 rounded-full bg-[#EFEFEA] text-[#111111] inline-flex items-center justify-center hover:bg-[#E2E2DC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCDCD5] text-[11px] font-mono uppercase text-[#6E6E68]">
                <th className="py-2.5 pr-4">Size</th>
                <th className="py-2.5 pr-4">Chest (Around)</th>
                <th className="py-2.5 pr-4">Body Length</th>
                <th className="py-2.5 pr-4">Shoulder</th>
                <th className="py-2.5">Height Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5DF] font-mono text-[13px] tabular-nums text-[#111111]">
              {SIZE_GUIDE_DATA.map((row) => (
                <tr key={row.size}>
                  <td className="py-3 pr-4 font-semibold">{row.size}</td>
                  <td className="py-3 pr-4">{row.chestIn}</td>
                  <td className="py-3 pr-4">{row.lengthIn}</td>
                  <td className="py-3 pr-4">{row.shoulderIn}</td>
                  <td className="py-3 font-sans text-[#52524E]">{row.fitNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 pt-4 border-t border-[#E5E5DF] flex items-center justify-between text-[12px] text-[#6E6E68]">
          <span>Pre-shrunk enzyme wash — minimal shrinkage under cold wash.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[12px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
