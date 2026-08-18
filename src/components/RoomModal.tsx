import React, { useState } from 'react';
import { Users, Plus, ArrowRight, Copy, Check, Sparkles, Hash, History } from 'lucide-react';

interface RoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRoomId: string;
  onSwitchRoom: (newRoomId: string) => void;
  recentRooms: string[];
}

export const RoomModal: React.FC<RoomModalProps> = ({
  isOpen,
  onClose,
  currentRoomId,
  onSwitchRoom,
  recentRooms,
}) => {
  const [inputRoomId, setInputRoomId] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = inputRoomId.trim().replace(/^.*[?&]room=/, '');
    if (cleanId) {
      onSwitchRoom(cleanId);
      onClose();
    }
  };

  const handleCopyCurrent = () => {
    const url = `${window.location.origin}/?room=${currentRoomId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Whiteboard Rooms</h3>
              <p className="text-xs text-slate-500">Collaborate with your team in real time</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Current Room Info */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block mb-0.5">
                Current Active Room
              </span>
              <span className="text-xs font-mono font-bold text-indigo-600">{currentRoomId}</span>
            </div>
            <button
              onClick={handleCopyCurrent}
              className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 rounded-xl flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
              <span>{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>
          </div>

          {/* Join Another Room Form */}
          <form onSubmit={handleJoin} className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Join Room by ID or Link:
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={inputRoomId}
                  onChange={(e) => setInputRoomId(e.target.value)}
                  placeholder="e.g. 550e8400-e29b-41d4... or room URL"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={!inputRoomId.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              >
                <span>Join</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          {/* Recent Rooms */}
          {recentRooms.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold mb-1">
                <History className="w-3.5 h-3.5 text-slate-400" />
                <span>Recently Visited Rooms:</span>
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto custom-scrollbar">
                {recentRooms.map((id) => (
                  <button
                    key={id}
                    onClick={() => {
                      onSwitchRoom(id);
                      onClose();
                    }}
                    className={`w-full px-3 py-2 text-left text-xs font-mono rounded-xl transition-all flex items-center justify-between cursor-pointer ${
                      id === currentRoomId
                        ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200'
                        : 'bg-slate-50 hover:bg-slate-100 border border-slate-200/60 text-slate-700'
                    }`}
                  >
                    <span className="truncate max-w-[280px]">{id}</span>
                    {id === currentRoomId && <span className="text-[10px] text-emerald-600 font-sans font-semibold">Active</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
