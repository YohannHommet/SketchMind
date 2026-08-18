import React, { useState } from 'react';
import { Sparkles, HelpCircle } from 'lucide-react';

interface CommandBarProps {
  onExecuteCommand: (command: string) => void;
  statusMessage?: { text: string; type: 'success' | 'error' | 'info' } | null;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  onExecuteCommand,
  statusMessage,
}) => {
  const [command, setCommand] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    onExecuteCommand(command);
    setCommand('');
  };

  return (
    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 w-[520px] max-w-[94vw] flex flex-col items-center gap-2.5 select-none">
      {/* Toast Feedback */}
      {statusMessage && (
        <div
          className={`px-4 py-1.5 rounded-full text-xs font-medium bg-white shadow-md border animate-in fade-in slide-in-from-bottom-2 duration-200 flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'text-emerald-700 border-emerald-200 bg-emerald-50/90'
              : statusMessage.type === 'error'
              ? 'text-rose-700 border-rose-200 bg-rose-50/90'
              : 'text-slate-700 border-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Clean Minimalist AI Command Input Box */}
      <div className="w-full bg-white rounded-2xl shadow-lg border border-slate-200 p-1.5 flex items-center">
        <div className="px-3.5 py-2 text-indigo-600 bg-indigo-50 rounded-xl mr-2 flex items-center justify-center shrink-0">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="e.g., draw blue square, draw red circle, note..."
            className="flex-1 outline-none text-slate-700 text-sm px-1 bg-transparent placeholder-slate-400 font-sans"
          />

          <button
            type="submit"
            disabled={!command.trim()}
            className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wide transition-colors shrink-0 shadow-xs cursor-pointer"
          >
            Execute
          </button>
        </form>

        <button
          type="button"
          onClick={() => setShowHelp(!showHelp)}
          className="p-2 text-slate-400 hover:text-slate-600 rounded-xl transition-colors ml-1 cursor-pointer"
          title="Command Help & Syntax"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>

      {/* Help Modal Popup */}
      {showHelp && (
        <div 
          className="absolute bottom-full mb-3 w-full bg-white border border-slate-200 p-4 rounded-2xl shadow-2xl text-xs text-slate-700 z-50 animate-in fade-in zoom-in-95 duration-150"
          onMouseLeave={() => setShowHelp(false)}
        >
          <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-100">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Natural Language Drawing Syntax
            </span>
            <button
              onClick={() => setShowHelp(false)}
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
            <div>
              <p className="text-slate-500 font-semibold mb-1">Shape Prompts:</p>
              <ul className="space-y-1 text-slate-700">
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">draw red circle</code></li>
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">draw blue square</code></li>
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">draw green triangle</code></li>
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">draw purple star</code></li>
              </ul>
            </div>
            <div>
              <p className="text-slate-500 font-semibold mb-1">Sticky Notes & Utility:</p>
              <ul className="space-y-1 text-slate-700">
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">add sticky note Sprint Plan</code></li>
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">draw orange arrow</code></li>
                <li><code className="text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-mono">clear canvas</code></li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

