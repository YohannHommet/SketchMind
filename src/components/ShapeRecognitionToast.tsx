import React, { useEffect } from 'react';
import { Sparkles, Undo2, Check } from 'lucide-react';

interface ShapeRecognitionToastProps {
  shape: string;
  onRevert: () => void;
  onDismiss: () => void;
}

export const ShapeRecognitionToast: React.FC<ShapeRecognitionToastProps> = ({
  shape,
  onRevert,
  onDismiss,
}) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss();
    }, 5000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div className="absolute top-6 left-1/2 -translate-x-1/2 z-40 bg-white border border-slate-200 px-4 py-2 rounded-2xl shadow-xl flex items-center gap-3 text-xs animate-in fade-in slide-in-from-top-3 duration-200">
      <div className="flex items-center gap-2 text-slate-700 font-medium">
        <span className="bg-indigo-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
          AI Identified: {shape}
        </span>
        <span className="text-slate-500 hidden sm:inline">Vectorized cleanly</span>
      </div>

      <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
        <button
          onClick={() => {
            onRevert();
            onDismiss();
          }}
          className="px-2.5 py-1 text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1 transition-colors text-[11px] font-medium cursor-pointer"
          title="Keep original freehand drawing"
        >
          <Undo2 className="w-3 h-3" />
          <span>Keep Freehand</span>
        </button>
        <button
          onClick={onDismiss}
          className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          title="Dismiss"
        >
          <Check className="w-3.5 h-3.5 text-emerald-600" />
        </button>
      </div>
    </div>
  );
};

