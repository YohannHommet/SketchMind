import React, { useState, useEffect } from 'react';
import { 
  Cloud, 
  Save, 
  FolderOpen, 
  FileText, 
  Check, 
  Loader2, 
  ExternalLink, 
  RefreshCw, 
  Trash2,
  Lock,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { CanvasItem, DriveFileInfo, SketchMindProject } from '../types';
import { 
  getDriveAccessToken, 
  requestDriveToken, 
  saveSketchToDrive, 
  listDriveSketches, 
  loadSketchFromDrive,
  setDriveAccessToken
} from '../utils/googleDrive';

interface GoogleDriveModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'save' | 'open';
  roomId: string;
  items: CanvasItem[];
  canvasTheme: 'dark' | 'light';
  onLoadProject: (project: SketchMindProject) => void;
  onShowToast: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const GoogleDriveModal: React.FC<GoogleDriveModalProps> = ({
  isOpen,
  onClose,
  mode: initialMode,
  roomId,
  items,
  canvasTheme,
  onLoadProject,
  onShowToast,
}) => {
  const [mode, setMode] = useState<'save' | 'open'>(initialMode);
  const [token, setToken] = useState<string | null>(getDriveAccessToken());
  const [title, setTitle] = useState(`SketchMind-${roomId.substring(0, 6)}`);
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState<DriveFileInfo[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
  }, [initialMode, isOpen]);

  // Load files when modal opens in 'open' mode or when token is acquired
  useEffect(() => {
    if (isOpen && token && mode === 'open') {
      fetchFiles(token);
    }
  }, [isOpen, token, mode]);

  const handleConnectDrive = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const newToken = await requestDriveToken();
      setToken(newToken);
      onShowToast('Connected to Google Drive successfully!', 'success');
      if (mode === 'open') {
        fetchFiles(newToken);
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to authenticate with Google Drive');
      onShowToast(err.message || 'Drive connection error', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchFiles = async (authToken: string) => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const list = await listDriveSketches(authToken);
      setFiles(list);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to list files from Google Drive');
      if (err.message?.includes('expired')) {
        setToken(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!token) {
      handleConnectDrive();
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Please enter a document title');
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);

      const project: SketchMindProject = {
        version: '1.0.0',
        roomId,
        title: title.trim(),
        items,
        backgroundColor: canvasTheme === 'dark' ? '#171717' : '#f5f5f5',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      const result = await saveSketchToDrive(token, title.trim(), project);
      onShowToast(`Saved "${result.name}" to your Google Drive!`, 'success');
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error saving file to Google Drive');
      onShowToast('Failed to save to Google Drive', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleLoad = async (fileId: string) => {
    if (!token) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const project = await loadSketchFromDrive(token, fileId);
      onLoadProject(project);
      onShowToast(`Loaded "${project.title || 'Sketch'}" with ${project.items?.length || 0} items!`, 'success');
      onClose();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to load document');
      onShowToast('Failed to load document from Google Drive', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Google Drive Integration</h3>
              <p className="text-xs text-slate-500">Save and synchronize whiteboard sketches to your Google Workspace</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-slate-100 bg-slate-50/70 p-1.5 gap-1.5">
          <button
            onClick={() => setMode('save')}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'save'
                ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/60'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Sketch</span>
          </button>
          <button
            onClick={() => setMode('open')}
            className={`flex-1 py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer ${
              mode === 'open'
                ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/60'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Open from Drive</span>
          </button>
        </div>

        {/* Body content */}
        <div className="p-5 flex-1 overflow-y-auto custom-scrollbar">
          {errorMsg && (
            <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!token ? (
            /* Auth prompt */
            <div className="py-8 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-3.5">
                <Lock className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">Connect Your Google Drive</h4>
              <p className="text-xs text-slate-500 max-w-xs mb-6">
                Authorize SketchMind to securely store and open vector whiteboard projects directly in your Google Drive.
              </p>
              <button
                onClick={handleConnectDrive}
                disabled={loading}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-2 transition-all shadow-xs cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                <span>Authorize with Google</span>
              </button>
            </div>
          ) : mode === 'save' ? (
            /* Save Mode Form */
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Document Title:
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Q3 System Architecture Map"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-indigo-500 transition-colors font-sans"
                />
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs text-slate-500">
                <div className="flex justify-between">
                  <span>Room ID:</span>
                  <span className="font-mono font-medium text-slate-700">{roomId}</span>
                </div>
                <div className="flex justify-between">
                  <span>Items on Canvas:</span>
                  <span className="text-slate-800 font-semibold">{items.length} elements</span>
                </div>
                <div className="flex justify-between">
                  <span>File Format:</span>
                  <span className="text-emerald-600 font-medium">.sketchmind JSON (Vector & Strokes)</span>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={loading || !title.trim()}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl flex items-center gap-2 transition-all shadow-xs cursor-pointer"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Save to Google Drive</span>
                </button>
              </div>
            </div>
          ) : (
            /* Open Mode - File Browser */
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1">
                <span className="text-xs font-semibold text-slate-700">Sketches in your Google Drive:</span>
                <button
                  onClick={() => token && fetchFiles(token)}
                  disabled={loading}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Refresh files"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
                  <span className="text-xs">Fetching sketches from Drive...</span>
                </div>
              ) : files.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  <p className="text-xs text-slate-500">No saved .sketchmind drawings found in your Drive yet.</p>
                  <button
                    onClick={() => setMode('save')}
                    className="mt-3 px-3.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-xs text-indigo-600 font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save your current drawing now</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      onClick={() => setSelectedFileId(file.id)}
                      className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                        selectedFileId === file.id
                          ? 'bg-indigo-50/70 border-indigo-300 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-xs font-semibold truncate text-slate-800">{file.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {file.modifiedTime ? new Date(file.modifiedTime).toLocaleString() : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLoad(file.id);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors ml-2 shrink-0 shadow-xs cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
