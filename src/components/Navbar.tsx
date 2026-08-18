import React, { useState } from 'react';
import { 
  Sparkles, 
  Share2, 
  Users, 
  Cloud, 
  Download, 
  Trash2, 
  Plus, 
  Copy, 
  Check, 
  Sun, 
  Moon, 
  FolderOpen,
  Save,
  FileImage,
  FileCode,
  FileJson,
  Pencil,
  Undo,
  Redo
} from 'lucide-react';

interface NavbarProps {
  roomId: string;
  userCount: number;
  canvasTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNewRoom: () => void;
  onOpenJoinModal: () => void;
  onOpenDriveModal: (mode: 'save' | 'open') => void;
  onExportPNG: () => void;
  onExportSVG: () => void;
  onExportJSON: () => void;
  onClearCanvas: () => void;
  driveConnected: boolean;
  onToggleChat?: () => void;
  isChatOpen?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  roomId,
  userCount,
  canvasTheme,
  onToggleTheme,
  onNewRoom,
  onOpenJoinModal,
  onOpenDriveModal,
  onExportPNG,
  onExportSVG,
  onExportJSON,
  onClearCanvas,
  driveConnected,
  onToggleChat,
  isChatOpen = false,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);

  const handleCopyLink = () => {
    const url = `${window.location.origin}/?room=${roomId}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <nav className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shrink-0 select-none z-30 relative shadow-xs">
      {/* Brand & Room Identification */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-xs">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
          </div>
          <span className="font-bold text-xl tracking-tight text-slate-900">
            SketchMind
          </span>
        </div>

        {/* Room ID Pill Badge */}
        <div className="flex items-center bg-slate-100 rounded-full px-4 py-1.5 border border-slate-200">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mr-2">Room:</span>
          <span className="text-sm font-mono font-medium text-slate-700 max-w-[110px] sm:max-w-[160px] truncate" title={roomId}>
            {roomId.length > 13 ? `${roomId.substring(0, 12)}…` : roomId}
          </span>
          <button
            onClick={handleCopyLink}
            title="Copy share link"
            className="ml-3 text-indigo-600 hover:text-indigo-700 transition-colors p-0.5 rounded cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            )}
          </button>
        </div>

        {/* Active Collaborators Overlapping Avatars */}
        <div className="hidden lg:flex items-center -space-x-2">
          <div className="w-8 h-8 rounded-full bg-blue-500 border-2 border-white flex items-center justify-center text-[10px] text-white font-bold italic shadow-xs" title="You">
            JS
          </div>
          {userCount > 1 && (
            <div className="w-8 h-8 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-[10px] text-white font-bold italic shadow-xs" title="Collaborator">
              AM
            </div>
          )}
          {userCount > 2 && (
            <div className="w-8 h-8 rounded-full bg-amber-500 border-2 border-white flex items-center justify-center text-[10px] text-white font-bold italic shadow-xs" title="Collaborator">
              RK
            </div>
          )}
          {userCount > 3 && (
            <div className="w-8 h-8 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-[10px] text-slate-600 font-bold shadow-xs">
              +{userCount - 3}
            </div>
          )}
        </div>
      </div>

      {/* Center Controls: Room Creation, History & History Undo/Redo */}
      <div className="flex items-center gap-2">
        {/* Undo / Redo Quick Controls */}
        <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl p-0.5 shadow-xs">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent rounded-lg transition-all cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">Undo</span>
          </button>
          <div className="w-px h-3.5 bg-slate-200" />
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent rounded-lg transition-all cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">Redo</span>
          </button>
        </div>

        <button
          onClick={onNewRoom}
          className="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all shadow-xs"
        >
          <Plus className="w-3.5 h-3.5 text-indigo-600" />
          <span>New Room</span>
        </button>

        <button
          onClick={onOpenJoinModal}
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-all shadow-xs"
        >
          <span>Rooms</span>
        </button>
      </div>

      {/* Right Controls: Google Drive, Export, Theme, Clear */}
      <div className="flex items-center gap-2">
        {/* Google Drive Dropdown / Actions */}
        <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl p-0.5 shadow-xs">
          <button
            onClick={() => onOpenDriveModal('save')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white rounded-lg transition-all"
            title="Save to Google Drive"
          >
            <Cloud className={`w-3.5 h-3.5 ${driveConnected ? 'text-emerald-600' : 'text-slate-500'}`} />
            <span className="hidden md:inline">Drive</span>
          </button>
          <button
            onClick={() => onOpenDriveModal('open')}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white rounded-lg transition-all"
            title="Open from Google Drive"
          >
            <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
          </button>
        </div>

        {/* Export Menu */}
        <div className="relative">
          <button
            onClick={() => setExportOpen(!exportOpen)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Export</span>
          </button>

          {exportOpen && (
            <div 
              className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100"
              onMouseLeave={() => setExportOpen(false)}
            >
              <button
                onClick={() => { onExportPNG(); setExportOpen(false); }}
                className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <FileImage className="w-4 h-4 text-emerald-600" />
                <span>Export as PNG Image</span>
              </button>
              <button
                onClick={() => { onExportSVG(); setExportOpen(false); }}
                className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <FileCode className="w-4 h-4 text-indigo-600" />
                <span>Export as SVG Vector</span>
              </button>
              <button
                onClick={() => { onExportJSON(); setExportOpen(false); }}
                className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <FileJson className="w-4 h-4 text-amber-600" />
                <span>Export JSON Project</span>
              </button>
            </div>
          )}
        </div>

        {/* Canvas Theme Toggle */}
        <button
          onClick={onToggleTheme}
          title={`Switch to ${canvasTheme === 'dark' ? 'Light' : 'Dark'} Canvas`}
          className="p-2 text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors shadow-xs"
        >
          {canvasTheme === 'dark' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* AI Co-Pilot & Team Chat Toggle */}
        {onToggleChat && (
          <button
            onClick={onToggleChat}
            title="Open Gemini AI Co-Pilot & Room Chat"
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all shadow-xs border ${
              isChatOpen
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white hover:bg-slate-50 text-indigo-600 border-indigo-200 hover:border-indigo-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Co-Pilot</span>
          </button>
        )}

        {/* Clear Canvas */}
        <div className="relative">
          <button
            onClick={() => setClearConfirm(true)}
            title="Clear canvas for everyone"
            className="p-2 text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200 rounded-xl transition-colors shadow-xs"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {clearConfirm && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3.5 z-50 animate-in fade-in duration-100">
              <p className="text-xs text-slate-800 font-semibold mb-1">Clear canvas for all users?</p>
              <p className="text-[11px] text-slate-500 mb-3">This action will remove all items from the current room.</p>
              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setClearConfirm(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => { onClearCanvas(); setClearConfirm(false); }}
                  className="px-3 py-1.5 text-xs text-white bg-rose-600 hover:bg-rose-500 rounded-lg font-medium shadow-xs transition-colors"
                >
                  Clear All
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

