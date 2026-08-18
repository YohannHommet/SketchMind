import React, { useState, useEffect, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { v4 as uuidv4 } from 'uuid';
import { 
  CanvasItem, 
  DrawingStroke, 
  ShapeType, 
  ToolType, 
  VectorShape, 
  SketchMindProject 
} from './types';
import { Navbar } from './components/Navbar';
import { Toolbar } from './components/Toolbar';
import { CommandBar } from './components/CommandBar';
import { WhiteboardCanvas } from './components/WhiteboardCanvas';
import { GoogleDriveModal } from './components/GoogleDriveModal';
import { RoomModal } from './components/RoomModal';
import { ShapeRecognitionToast } from './components/ShapeRecognitionToast';
import { ChatDrawer, ChatMessage } from './components/ChatDrawer';
import { parseNaturalLanguageCommand, generateLocalDiagramLayout } from './utils/commandParser';
import { 
  exportCanvasAsPNG, 
  exportCanvasAsSVG, 
  exportProjectAsJSON,
  getDriveAccessToken 
} from './utils/googleDrive';

export default function App() {
  // Room State
  const [roomId, setRoomId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    return roomParam || uuidv4();
  });

  const [recentRooms, setRecentRooms] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('sketchmind_recent_rooms');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [userCount, setUserCount] = useState<number>(1);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, { x: number; y: number; name: string; color: string }>>({});
  const [remoteStrokes, setRemoteStrokes] = useState<Record<string, DrawingStroke>>({});

  // Canvas Drawing & Tools State
  const [items, setItems] = useState<CanvasItem[]>([]);
  const [undoStack, setUndoStack] = useState<CanvasItem[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasItem[][]>([]);

  const [currentTool, setCurrentTool] = useState<ToolType>('pen');
  const [selectedShape, setSelectedShape] = useState<ShapeType>('circle');
  const [color, setColor] = useState<string>('#3b82f6'); // vibrant blue default
  const [brushSize, setBrushSize] = useState<number>(4);
  const [aiAutoShape, setAiAutoShape] = useState<boolean>(true);
  const [enableSnapping, setEnableSnapping] = useState<boolean>(true);
  const [canvasTheme, setCanvasTheme] = useState<'dark' | 'light'>('light');
  const [showGrid, setShowGrid] = useState<boolean>(true);

  // Modals & UI states
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [driveModalMode, setDriveModalMode] = useState<'save' | 'open'>('save');
  const [driveConnected, setDriveConnected] = useState<boolean>(!!getDriveAccessToken());
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [roomMessages, setRoomMessages] = useState<ChatMessage[]>([]);

  // Feedback Toasts
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [recognizedToast, setRecognizedToast] = useState<{ shape: string; onRevert: () => void } | null>(null);

  // User Profile
  const myUserRef = useRef<{ id: string; name: string; color: string }>({
    id: 'u_' + Math.random().toString(36).substring(2, 7),
    name: 'User ' + Math.floor(Math.random() * 899 + 100),
    color: ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'][Math.floor(Math.random() * 6)],
  });

  // Socket reference
  const socketRef = useRef<Socket | null>(null);

  // Save room to recent rooms & sync URL
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    window.history.replaceState({}, '', url.toString());

    setRecentRooms((prev) => {
      const filtered = prev.filter((r) => r !== roomId);
      const updated = [roomId, ...filtered].slice(0, 8);
      localStorage.setItem('sketchmind_recent_rooms', JSON.stringify(updated));
      return updated;
    });
  }, [roomId]);

  // Connect Socket.io
  useEffect(() => {
    const socket = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join-room', {
        roomId,
        user: myUserRef.current,
      });
    });

    socket.on('load-drawings', (history: CanvasItem[]) => {
      if (Array.isArray(history)) {
        setItems(history);
      }
    });

    socket.on('draw', (data: any) => {
      if (data.type === 'start') {
        const newStroke: DrawingStroke = {
          id: data.strokeId,
          type: 'stroke',
          tool: data.tool || 'pen',
          color: data.color || '#3b82f6',
          size: data.size || 4,
          opacity: data.tool === 'highlighter' ? 0.35 : 1,
          points: [{ x: data.x, y: data.y }],
          timestamp: Date.now(),
        };
        setRemoteStrokes((prev) => ({ ...prev, [data.strokeId]: newStroke }));
      } else if (data.type === 'move') {
        setRemoteStrokes((prev) => {
          const current = prev[data.strokeId];
          if (!current) {
            return {
              ...prev,
              [data.strokeId]: {
                id: data.strokeId,
                type: 'stroke',
                tool: data.tool || 'pen',
                color: data.color || '#3b82f6',
                size: data.size || 4,
                opacity: data.tool === 'highlighter' ? 0.35 : 1,
                points: [{ x: data.x, y: data.y }],
                timestamp: Date.now(),
              },
            };
          }
          return {
            ...prev,
            [data.strokeId]: {
              ...current,
              points: [...current.points, { x: data.x, y: data.y }],
            },
          };
        });
      } else if (data.type === 'stroke-complete' && data.stroke) {
        setRemoteStrokes((prev) => {
          const next = { ...prev };
          delete next[data.strokeId];
          return next;
        });
        setItems((prev) => {
          if (prev.some((i) => i.id === data.stroke.id)) return prev;
          return [...prev, data.stroke];
        });
      }
    });

    socket.on('shape', (data: { item: CanvasItem }) => {
      if (data?.item) {
        setItems((prev) => {
          if (prev.some((i) => i.id === data.item.id)) return prev;
          return [...prev, data.item];
        });
      }
    });

    socket.on('replace-stroke', (data: { strokeId: string; newShape: CanvasItem }) => {
      if (data?.strokeId && data?.newShape) {
        setItems((prev) => {
          const idx = prev.findIndex((i) => i.id === data.strokeId);
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = data.newShape;
            return next;
          }
          return [...prev, data.newShape];
        });
      }
    });

    socket.on('update-item', (data: { id: string; updates: Partial<CanvasItem> }) => {
      if (data?.id && data?.updates) {
        setItems((prev) =>
          prev.map((item) => (item.id === data.id ? ({ ...item, ...data.updates } as CanvasItem) : item))
        );
      }
    });

    socket.on('clear', () => {
      setItems([]);
      setRemoteStrokes({});
      showToast('Canvas cleared by room participant', 'info');
    });

    socket.on('user-count', (data: { count: number }) => {
      if (typeof data.count === 'number') {
        setUserCount(data.count);
      }
    });

    socket.on('cursor', (data: { userId: string; x: number; y: number; name?: string; color?: string }) => {
      if (data.userId) {
        setRemoteCursors((prev) => ({
          ...prev,
          [data.userId]: {
            x: data.x,
            y: data.y,
            name: data.name || `User ${data.userId.substring(0, 4)}`,
            color: data.color || '#6366f1',
          },
        }));
      }
    });

    socket.on('chat-message', (data: ChatMessage) => {
      setRoomMessages((prev) => [...prev, data]);
      // If chat is closed, show a toast notification
      if (!isChatOpen) {
        showToast(`💬 ${data.sender}: ${data.text.substring(0, 35)}...`, 'info');
      }
    });

    socket.on('user-left', (data: { id: string }) => {
      if (data.id) {
        setRemoteCursors((prev) => {
          const next = { ...prev };
          delete next[data.id];
          return next;
        });
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [roomId, isChatOpen]);

  // Handle sending a room message to collaborators
  const handleSendRoomMessage = (text: string) => {
    const newMsg: ChatMessage = {
      id: 'msg_' + Math.random().toString(36).substring(2, 9),
      sender: myUserRef.current.name,
      role: 'collaborator',
      text,
      time: Date.now(),
      color: myUserRef.current.color,
    };
    setRoomMessages((prev) => [...prev, newMsg]);
    if (socketRef.current) {
      socketRef.current.emit('chat-message', {
        roomId,
        ...newMsg,
      });
    }
  };

  // Helper to show temporary toasts
  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setStatusMessage({ text, type });
    setTimeout(() => {
      setStatusMessage((cur) => (cur?.text === text ? null : cur));
    }, 4000);
  };

  // Canvas Item Mutations with Undo/Redo tracking
  const handleAddItem = useCallback((item: CanvasItem) => {
    setItems((prev) => {
      setUndoStack((u) => [...u, prev]);
      setRedoStack([]);
      return [...prev, item];
    });

    if (socketRef.current) {
      if (item.type === 'shape' || item.type === 'sticky' || item.type === 'text') {
        socketRef.current.emit('shape', { roomId, item });
      }
    }
  }, [roomId]);

  const handleReplaceItem = useCallback((oldId: string, newItem: CanvasItem) => {
    setItems((prev) => {
      setUndoStack((u) => [...u, prev]);
      setRedoStack([]);
      const idx = prev.findIndex((i) => i.id === oldId);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = newItem;
        return next;
      }
      return [...prev, newItem];
    });

    if (socketRef.current) {
      socketRef.current.emit('replace-stroke', {
        roomId,
        strokeId: oldId,
        newShape: newItem,
      });
    }
  }, [roomId]);

  const handleDeleteItem = useCallback((id: string) => {
    setItems((prev) => {
      setUndoStack((u) => [...u, prev]);
      setRedoStack([]);
      return prev.filter((i) => i.id !== id);
    });

    if (socketRef.current) {
      socketRef.current.emit('undo', { roomId, itemId: id });
    }
  }, [roomId]);

  const handleUpdateItem = useCallback((id: string, updates: Partial<CanvasItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? ({ ...item, ...updates } as CanvasItem) : item))
    );

    if (socketRef.current) {
      socketRef.current.emit('update-item', { roomId, id, updates });
    }
  }, [roomId]);

  const handleEmitDrawChunk = useCallback((chunk: any) => {
    if (socketRef.current) {
      socketRef.current.emit('draw', { ...chunk, roomId });
    }
  }, [roomId]);

  const handleEmitCursor = useCallback((x: number, y: number) => {
    if (socketRef.current) {
      socketRef.current.emit('cursor', {
        roomId,
        x,
        y,
        name: myUserRef.current.name,
        color: myUserRef.current.color,
      });
    }
  }, [roomId]);

  // Undo & Redo Handlers
  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, items]);
    setItems(previous);

    if (socketRef.current) {
      socketRef.current.emit('undo', { roomId });
    }
  }, [undoStack, items, roomId]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, items]);
    setItems(next);

    if (socketRef.current) {
      socketRef.current.emit('shape', { roomId, item: next[next.length - 1] });
    }
  }, [redoStack, items, roomId]);

  // Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, V, P, H, E, S, N, T)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore when inside input/textarea
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        e.preventDefault();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        handleRedo();
        e.preventDefault();
      } else if (e.key.toLowerCase() === 'v') {
        setCurrentTool('select');
      } else if (e.key.toLowerCase() === 'p') {
        setCurrentTool('pen');
      } else if (e.key.toLowerCase() === 'h') {
        setCurrentTool('highlighter');
      } else if (e.key.toLowerCase() === 'e') {
        setCurrentTool('eraser');
      } else if (e.key.toLowerCase() === 's') {
        setCurrentTool('shape');
      } else if (e.key.toLowerCase() === 'a') {
        setSelectedShape('arrow');
        setCurrentTool('arrow');
      } else if (e.key.toLowerCase() === 'n') {
        setCurrentTool('sticky');
      } else if (e.key.toLowerCase() === 't') {
        setCurrentTool('text');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Natural Language & Generative AI Command Execution
  const handleExecuteCommand = async (rawCommand: string) => {
    const trimmed = rawCommand.trim();
    if (!trimmed) return;

    // 1. Try instant local heuristic parse for quick single-shape commands
    const localResult = parseNaturalLanguageCommand(trimmed, window.innerWidth, window.innerHeight);

    if (localResult.action === 'clear') {
      handleClearCanvas();
      showToast(localResult.message, 'success');
      return;
    }

    if (localResult.action === 'undo') {
      handleUndo();
      showToast(localResult.message, 'info');
      return;
    }

    // If local heuristic finds a clear direct single-shape match, execute immediately
    if (localResult.success && localResult.item && (trimmed.startsWith('draw ') || trimmed.startsWith('add sticky') || trimmed.startsWith('note '))) {
      handleAddItem(localResult.item);
      showToast(localResult.message, 'success');
      return;
    }

    // 2. Query Gemini 3.7 Flash Server-Side AI for advanced generative diagrams, mind maps, and layouts
    showToast('AI is generating whiteboard layout...', 'info');
    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          canvasWidth: window.innerWidth || 1000,
          canvasHeight: window.innerHeight || 700,
        }),
      });

      const data = await response.json();

      if (data.success && Array.isArray(data.items) && data.items.length > 0) {
        // Add all items in one batched undo snapshot
        setItems((prev) => {
          setUndoStack((u) => [...u, prev]);
          setRedoStack([]);
          return [...prev, ...data.items];
        });

        // Broadcast items to room
        if (socketRef.current) {
          for (const it of data.items) {
            socketRef.current.emit('shape', { roomId, item: it });
          }
        }

        showToast(data.summary || `Generated ${data.items.length} whiteboard items`, 'success');
        return;
      }

      // If Gemini returned fallback or no items, fallback to local diagram/item match if available
      const localDiagram = generateLocalDiagramLayout(trimmed, window.innerWidth, window.innerHeight);
      if (localDiagram && localDiagram.items.length > 0) {
        setItems((prev) => {
          setUndoStack((u) => [...u, prev]);
          setRedoStack([]);
          return [...prev, ...localDiagram.items];
        });
        if (socketRef.current) {
          for (const it of localDiagram.items) {
            socketRef.current.emit('shape', { roomId, item: it });
          }
        }
        showToast(localDiagram.summary, 'success');
        return;
      }

      if (localResult.success && localResult.item) {
        handleAddItem(localResult.item);
        showToast(localResult.message, 'success');
      } else {
        showToast(data.error || localResult.message || 'Could not generate items for this prompt', 'info');
      }
    } catch {
      // Offline / network fallback
      const localDiagram = generateLocalDiagramLayout(trimmed, window.innerWidth, window.innerHeight);
      if (localDiagram && localDiagram.items.length > 0) {
        setItems((prev) => {
          setUndoStack((u) => [...u, prev]);
          setRedoStack([]);
          return [...prev, ...localDiagram.items];
        });
        if (socketRef.current) {
          for (const it of localDiagram.items) {
            socketRef.current.emit('shape', { roomId, item: it });
          }
        }
        showToast(localDiagram.summary, 'success');
        return;
      }

      if (localResult.success && localResult.item) {
        handleAddItem(localResult.item);
        showToast(localResult.message, 'success');
      } else {
        showToast(localResult.message, 'error');
      }
    }
  };

  // Clear Canvas for Room
  const handleClearCanvas = () => {
    setUndoStack((u) => [...u, items]);
    setRedoStack([]);
    setItems([]);
    if (socketRef.current) {
      socketRef.current.emit('clear', { roomId });
    }
    showToast('Cleared canvas', 'info');
  };

  // Room Switchers
  const handleNewRoom = async () => {
    try {
      const res = await fetch('/api/room');
      const data = await res.json();
      if (data.roomId) {
        setRoomId(data.roomId);
        showToast('Created new whiteboard room', 'success');
      }
    } catch {
      const newId = uuidv4();
      setRoomId(newId);
    }
  };

  const handleSwitchRoom = (newId: string) => {
    setRoomId(newId);
    showToast(`Joined room: ${newId.substring(0, 8)}...`, 'info');
  };

  // Export handlers
  const handleExportPNG = () => {
    const canvas = document.querySelector('canvas');
    if (canvas) {
      exportCanvasAsPNG(canvas, `sketchmind-${roomId.substring(0, 6)}.png`);
      showToast('Exported PNG image', 'success');
    }
  };

  const handleExportSVG = () => {
    const bgColor = canvasTheme === 'dark' ? '#0f172a' : '#ffffff';
    exportCanvasAsSVG(items, window.innerWidth, window.innerHeight, `sketchmind-${roomId.substring(0, 6)}.svg`, bgColor);
    showToast('Exported SVG vector file', 'success');
  };

  const handleExportJSON = () => {
    const project: SketchMindProject = {
      version: '1.0.0',
      roomId,
      title: `SketchMind-${roomId.substring(0, 6)}`,
      items,
      backgroundColor: canvasTheme === 'dark' ? '#171717' : '#f5f5f5',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    exportProjectAsJSON(project, `sketchmind-${roomId.substring(0, 6)}.json`);
    showToast('Exported project JSON', 'success');
  };

  // Load from Google Drive Project
  const handleLoadProject = (project: SketchMindProject) => {
    if (project.items) {
      setUndoStack((u) => [...u, items]);
      setRedoStack([]);
      setItems(project.items);
      if (socketRef.current) {
        socketRef.current.emit('load-drawings', project.items);
      }
    }
  };

  return (
    <div className={`flex flex-col w-screen h-screen overflow-hidden ${canvasTheme === 'dark' ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-800'} font-sans select-none relative`}>
      {/* Top Navigation */}
      <Navbar
        roomId={roomId}
        userCount={userCount}
        canvasTheme={canvasTheme}
        onToggleTheme={() => setCanvasTheme(canvasTheme === 'dark' ? 'light' : 'dark')}
        onNewRoom={handleNewRoom}
        onOpenJoinModal={() => setRoomModalOpen(true)}
        onOpenDriveModal={(mode) => {
          setDriveModalMode(mode);
          setDriveModalOpen(true);
        }}
        onExportPNG={handleExportPNG}
        onExportSVG={handleExportSVG}
        onExportJSON={handleExportJSON}
        onClearCanvas={handleClearCanvas}
        driveConnected={driveConnected}
        onToggleChat={() => setIsChatOpen((v) => !v)}
        isChatOpen={isChatOpen}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      {/* Main Whiteboard Canvas */}
      <main className="flex-1 relative overflow-hidden">
        {/* Left Floating Toolbar */}
        <Toolbar
          currentTool={currentTool}
          onSelectTool={setCurrentTool}
          selectedShape={selectedShape}
          onSelectShape={setSelectedShape}
          color={color}
          onChangeColor={setColor}
          brushSize={brushSize}
          onChangeBrushSize={setBrushSize}
          aiAutoShape={aiAutoShape}
          onToggleAiAutoShape={() => {
            const next = !aiAutoShape;
            setAiAutoShape(next);
            showToast(`AI Shape Recognition: ${next ? 'Enabled' : 'Disabled'}`, 'info');
          }}
          enableSnapping={enableSnapping}
          onToggleSnapping={() => {
            const next = !enableSnapping;
            setEnableSnapping(next);
            showToast(`Smart Alignment & Snapping: ${next ? 'Enabled (Magnetic Guides)' : 'Disabled'}`, 'info');
          }}
          showGrid={showGrid}
          onToggleGrid={() => {
            const next = !showGrid;
            setShowGrid(next);
            showToast(`Canvas Grid: ${next ? 'Visible' : 'Hidden (Clean Mode)'}`, 'info');
          }}
        />

        {/* AI Shape Recognition Reversible Toast */}
        {recognizedToast && (
          <ShapeRecognitionToast
            shape={recognizedToast.shape}
            onRevert={recognizedToast.onRevert}
            onDismiss={() => setRecognizedToast(null)}
          />
        )}

        {/* The Whiteboard Canvas */}
        <WhiteboardCanvas
          items={items}
          onAddItem={handleAddItem}
          onReplaceItem={handleReplaceItem}
          onDeleteItem={handleDeleteItem}
          onUpdateItem={handleUpdateItem}
          onEmitDrawChunk={handleEmitDrawChunk}
          onEmitCursor={handleEmitCursor}
          currentTool={currentTool}
          selectedShape={selectedShape}
          color={color}
          brushSize={brushSize}
          aiAutoShape={aiAutoShape}
          enableSnapping={enableSnapping}
          canvasTheme={canvasTheme}
          showGrid={showGrid}
          remoteCursors={remoteCursors}
          remoteStrokes={remoteStrokes}
          onShapeRecognizedToast={(shape, onRevert) => {
            setRecognizedToast({ shape, onRevert });
          }}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
        />

        {/* Bottom Floating Natural Language AI Command Bar */}
        <CommandBar
          onExecuteCommand={handleExecuteCommand}
          statusMessage={statusMessage}
        />

        {/* AI Co-Pilot & Room Team Chat Drawer */}
        <ChatDrawer
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          items={items}
          userName={myUserRef.current.name}
          userColor={myUserRef.current.color}
          roomId={roomId}
          onAddItem={handleAddItem}
          onSendRoomMessage={handleSendRoomMessage}
          roomMessages={roomMessages}
        />
      </main>

      {/* Google Drive Modal */}
      <GoogleDriveModal
        isOpen={driveModalOpen}
        onClose={() => setDriveModalOpen(false)}
        mode={driveModalMode}
        roomId={roomId}
        items={items}
        canvasTheme={canvasTheme}
        onLoadProject={handleLoadProject}
        onShowToast={(msg, type) => {
          showToast(msg, type);
          if (type === 'success' && getDriveAccessToken()) {
            setDriveConnected(true);
          }
        }}
      />

      {/* Room Switcher Modal */}
      <RoomModal
        isOpen={roomModalOpen}
        onClose={() => setRoomModalOpen(false)}
        currentRoomId={roomId}
        onSwitchRoom={handleSwitchRoom}
        recentRooms={recentRooms}
      />
    </div>
  );
}
