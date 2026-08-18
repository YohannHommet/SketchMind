import React, { useRef, useEffect, useState, useCallback } from 'react';
import { CanvasItem, DrawingStroke, Point, ShapeType, ToolType, VectorShape, StickyNoteItem, UserPresence } from '../types';
import { recognizeShapeFromPoints, createVectorShapeFromResult } from '../utils/shapeRecognizer';
import { findNearestSnapAnchor, getItemAnchors, getArrowCoordinates, updateConnectedArrows, SnapAnchorResult } from '../utils/connectorHelper';
import { calculateMovingObjectSnapping, calculateShapeCreationSnapping, drawAlignmentGuides, AlignmentGuide } from '../utils/alignmentHelper';
import { getResizeHandleAtPoint, calculateResizedItem, drawSelectionBoxWithHandles, ResizeHandle, ResizeHandleType } from '../utils/resizeHelper';
import { Sparkles, Undo2, Redo2, Check, ZoomIn, ZoomOut, RotateCcw, Undo, Redo } from 'lucide-react';

interface WhiteboardCanvasProps {
  items: CanvasItem[];
  onAddItem: (item: CanvasItem) => void;
  onReplaceItem: (oldId: string, newItem: CanvasItem) => void;
  onDeleteItem: (id: string) => void;
  onUpdateItem: (id: string, updates: Partial<CanvasItem>) => void;
  onEmitDrawChunk: (chunk: any) => void;
  onEmitCursor: (x: number, y: number) => void;
  currentTool: ToolType;
  selectedShape: ShapeType;
  color: string;
  brushSize: number;
  aiAutoShape: boolean;
  enableSnapping?: boolean;
  canvasTheme: 'dark' | 'light';
  showGrid?: boolean;
  remoteCursors: Record<string, { x: number; y: number; name: string; color: string }>;
  remoteStrokes?: Record<string, DrawingStroke>;
  onShapeRecognizedToast?: (shape: string, onRevert: () => void) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

export const WhiteboardCanvas: React.FC<WhiteboardCanvasProps> = ({
  items,
  onAddItem,
  onReplaceItem,
  onDeleteItem,
  onUpdateItem,
  onEmitDrawChunk,
  onEmitCursor,
  currentTool,
  selectedShape,
  color,
  brushSize,
  aiAutoShape,
  enableSnapping = true,
  canvasTheme,
  showGrid = true,
  remoteCursors,
  remoteStrokes = {},
  onShapeRecognizedToast,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Zoom & Pan state
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef<number>(1);
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  zoomRef.current = zoom;
  panRef.current = pan;

  // Spacebar Panning state
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);
  const isSpacePressedRef = useRef<boolean>(false);
  const panStartRef = useRef<{ clientX: number; clientY: number; initialPan: { x: number; y: number } } | null>(null);

  // Active drawing state
  const isDrawingRef = useRef<boolean>(false);
  const currentPointsRef = useRef<Point[]>([]);
  const currentStrokeIdRef = useRef<string>('');
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  // Magnetic Anchor Snapping state (draw.io style connectors)
  const [hoveredSnapAnchor, setHoveredSnapAnchor] = useState<SnapAnchorResult | null>(null);
  const hoveredSnapAnchorRef = useRef<SnapAnchorResult | null>(null);
  const startSnapAnchorRef = useRef<SnapAnchorResult | null>(null);

  // Smart Alignment & Snapping Guides state
  const [activeGuides, setActiveGuides] = useState<AlignmentGuide[]>([]);
  const activeGuidesRef = useRef<AlignmentGuide[]>([]);

  // Selection & dragging state
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const isDraggingItemRef = useRef<boolean>(false);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragInitialItemRef = useRef<CanvasItem | null>(null);

  // Interactive Shape & Item Resizing State
  const [hoveredResizeHandle, setHoveredResizeHandle] = useState<ResizeHandle | null>(null);
  const hoveredResizeHandleRef = useRef<ResizeHandle | null>(null);
  const isResizingRef = useRef<boolean>(false);
  const activeResizeHandleRef = useRef<ResizeHandleType | null>(null);
  const resizeStartPointRef = useRef<Point>({ x: 0, y: 0 });
  const resizeStartItemRef = useRef<CanvasItem | null>(null);

  // Inline editing state for text / sticky note
  const [editingItem, setEditingItem] = useState<{ id: string; text: string; x: number; y: number; width: number; height: number } | null>(null);

  // AI recognition toast state
  const [lastReplaced, setLastReplaced] = useState<{ stroke: DrawingStroke; shape: VectorShape } | null>(null);

  // Spacebar pan keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !editingItem &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        if (!isSpacePressedRef.current) {
          isSpacePressedRef.current = true;
          setIsSpacePressed(true);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpacePressedRef.current = false;
        setIsSpacePressed(false);
        panStartRef.current = null;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [editingItem]);

  // Mouse Wheel Zoom Listener (Ctrl + Scroll / Trackpad pinch)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = container.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const currentZoom = zoomRef.current;
        const currentPan = panRef.current;

        // Zoom sensitivity calculation
        const delta = -e.deltaY;
        const factor = delta > 0 ? 1.08 : 0.92;
        const newZoom = Math.min(3.0, Math.max(0.25, Number((currentZoom * factor).toFixed(3))));

        if (newZoom !== currentZoom) {
          // Keep world coordinate under mouse cursor stable
          const worldX = (mouseX - currentPan.x) / currentZoom;
          const worldY = (mouseY - currentPan.y) / currentZoom;

          const newPanX = mouseX - worldX * newZoom;
          const newPanY = mouseY - worldY * newZoom;

          setZoom(newZoom);
          setPan({ x: newPanX, y: newPanY });
        }
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Zoom control helpers
  const handleZoomIn = () => {
    const container = containerRef.current;
    const currentZoom = zoomRef.current;
    const currentPan = panRef.current;
    const newZoom = Math.min(3.0, Number((currentZoom + 0.1).toFixed(2)));
    if (newZoom !== currentZoom && container) {
      const centerX = container.clientWidth / 2;
      const centerY = container.clientHeight / 2;
      const worldX = (centerX - currentPan.x) / currentZoom;
      const worldY = (centerY - currentPan.y) / currentZoom;
      const newPanX = centerX - worldX * newZoom;
      const newPanY = centerY - worldY * newZoom;
      setZoom(newZoom);
      setPan({ x: newPanX, y: newPanY });
    }
  };

  const handleZoomOut = () => {
    const container = containerRef.current;
    const currentZoom = zoomRef.current;
    const currentPan = panRef.current;
    const newZoom = Math.max(0.25, Number((currentZoom - 0.1).toFixed(2)));
    if (newZoom !== currentZoom && container) {
      const centerX = container.clientWidth / 2;
      const centerY = container.clientHeight / 2;
      const worldX = (centerX - currentPan.x) / currentZoom;
      const worldY = (centerY - currentPan.y) / currentZoom;
      const newPanX = centerX - worldX * newZoom;
      const newPanY = centerY - worldY * newZoom;
      setZoom(newZoom);
      setPan({ x: newPanX, y: newPanY });
    }
  };

  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Resize canvas to fill window/container
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const { clientWidth, clientHeight } = container;
    const dpr = window.devicePixelRatio || 1;

    canvas.width = clientWidth * dpr;
    canvas.height = clientHeight * dpr;
    canvas.style.width = `${clientWidth}px`;
    canvas.style.height = `${clientHeight}px`;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }
    renderCanvas();
  }, [items, selectedItemId, remoteCursors, canvasTheme]);

  useEffect(() => {
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  // Main Render Loop
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.clearRect(0, 0, width, height);

    ctx.save();
    // Apply zoom and pan transformations
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // Draw all items from history
    for (const item of items) {
      ctx.save();
      const isSelected = item.id === selectedItemId;

      if (item.type === 'stroke') {
        drawStroke(ctx, item);
      } else if (item.type === 'shape') {
        drawShape(ctx, item);
      } else if (item.type === 'sticky') {
        drawStickyNote(ctx, item);
      } else if (item.type === 'text') {
        drawText(ctx, item);
      }

      // Draw Selection bounding box if selected
      if (isSelected) {
        drawSelectionBox(ctx, item);
      }
      ctx.restore();
    }

    // Draw active in-flight remote strokes
    if (remoteStrokes && Object.keys(remoteStrokes).length > 0) {
      for (const rStroke of Object.values(remoteStrokes) as DrawingStroke[]) {
        if (rStroke && rStroke.points && rStroke.points.length > 0) {
          ctx.save();
          drawStroke(ctx, rStroke);
          ctx.restore();
        }
      }
    }

    // Draw active drawing in progress
    if (isDrawingRef.current && currentPointsRef.current.length > 0) {
      ctx.save();
      if (currentTool === 'pen' || currentTool === 'eraser' || currentTool === 'highlighter') {
        const tempStroke: DrawingStroke = {
          id: 'temp',
          type: 'stroke',
          tool: currentTool,
          color: currentTool === 'eraser' ? (canvasTheme === 'dark' ? '#0f172a' : '#ffffff') : color,
          size: currentTool === 'eraser' ? brushSize * 2 : brushSize,
          opacity: currentTool === 'highlighter' ? 0.4 : 1,
          points: currentPointsRef.current,
          timestamp: Date.now(),
        };
        drawStroke(ctx, tempStroke);
      } else if ((currentTool === 'shape' || currentTool === 'arrow') && startPosRef.current) {
        const isArrowOrLine = currentTool === 'arrow' || selectedShape === 'arrow' || selectedShape === 'line';
        const start = startPosRef.current;
        const rawLastPoint = currentPointsRef.current[currentPointsRef.current.length - 1];
        const lastPoint = isArrowOrLine && hoveredSnapAnchorRef.current ? hoveredSnapAnchorRef.current.point : rawLastPoint;

        const w = lastPoint.x - start.x;
        const h = lastPoint.y - start.y;
        const effectiveShape = currentTool === 'arrow' ? 'arrow' : selectedShape;

        const tempShape: VectorShape = {
          id: 'temp',
          type: 'shape',
          shape: effectiveShape,
          x: effectiveShape === 'arrow' || effectiveShape === 'line' ? start.x : (w < 0 ? start.x + w : start.x),
          y: effectiveShape === 'arrow' || effectiveShape === 'line' ? start.y : (h < 0 ? start.y + h : start.y),
          width: effectiveShape === 'arrow' || effectiveShape === 'line' ? w : Math.abs(w),
          height: effectiveShape === 'arrow' || effectiveShape === 'line' ? h : Math.abs(h),
          color,
          fill: 'transparent',
          strokeWidth: brushSize,
          points: effectiveShape === 'arrow' || effectiveShape === 'line' ? [start, lastPoint] : undefined,
          timestamp: Date.now(),
        };
        drawShape(ctx, tempShape);
      }
      ctx.restore();
    }

    // Draw Magnetic Connector Anchors (draw.io style)
    drawSnapAnchors(ctx);

    // Draw Smart Alignment Guides (when moving or creating shapes)
    if (activeGuidesRef.current && activeGuidesRef.current.length > 0) {
      drawAlignmentGuides(ctx, activeGuidesRef.current, canvasTheme);
    }

    // Draw Remote Cursors
    drawRemoteCursors(ctx);

    ctx.restore();
  }, [items, selectedItemId, remoteCursors, remoteStrokes, canvasTheme, currentTool, color, brushSize, selectedShape, zoom, pan, hoveredSnapAnchor, activeGuides]);

  // Re-render whenever items, selectedItem or cursors change
  useEffect(() => {
    renderCanvas();
  }, [items, selectedItemId, remoteCursors, canvasTheme, zoom, pan, renderCanvas]);

  // Drawing Helper Functions
  const drawStroke = (ctx: CanvasRenderingContext2D, stroke: DrawingStroke) => {
    const { points, color: strokeColor, size, opacity, tool } = stroke;
    if (!points || points.length < 1) return;

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = opacity || 1;

    if (tool === 'highlighter') {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = size * 2.2;
    }

    if (points.length === 1) {
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, size / 2, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    for (let i = 1; i < points.length - 1; i++) {
      const xc = (points[i].x + points[i + 1].x) / 2;
      const yc = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
    }

    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  };

  const drawShape = (ctx: CanvasRenderingContext2D, shapeItem: VectorShape) => {
    const { shape, x, y, width, height, color: shapeColor, fill, strokeWidth } = shapeItem;

    ctx.save();
    ctx.strokeStyle = shapeColor;
    ctx.fillStyle = fill || 'transparent';
    ctx.lineWidth = strokeWidth || 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();

    if (shape === 'circle') {
      const radius = Math.min(width, height) / 2;
      ctx.arc(x + width / 2, y + height / 2, Math.max(radius, 2), 0, Math.PI * 2);
    } else if (shape === 'ellipse') {
      ctx.ellipse(x + width / 2, y + height / 2, Math.max(width / 2, 2), Math.max(height / 2, 2), 0, 0, Math.PI * 2);
    } else if (shape === 'square' || shape === 'rectangle') {
      const radius = Math.min(8, width / 4, height / 4);
      ctx.roundRect(x, y, width, height, radius);
    } else if (shape === 'triangle') {
      ctx.moveTo(x + width / 2, y);
      ctx.lineTo(x, y + height);
      ctx.lineTo(x + width, y + height);
      ctx.closePath();
    } else if (shape === 'diamond') {
      ctx.moveTo(x + width / 2, y);
      ctx.lineTo(x + width, y + height / 2);
      ctx.lineTo(x + width / 2, y + height);
      ctx.lineTo(x, y + height / 2);
      ctx.closePath();
    } else if (shape === 'arrow' || shape === 'line') {
      const itemsMap = new Map<string, CanvasItem>(items.map((i) => [i.id, i]));
      const { start, end } = getArrowCoordinates(shapeItem, itemsMap);
      const startX = start.x;
      const startY = start.y;
      const endX = end.x;
      const endY = end.y;

      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      if (shape === 'arrow') {
        // Arrowhead
        const angle = Math.atan2(endY - startY, endX - startX);
        const headLen = Math.min(24, Math.max(14, strokeWidth * 3.5));
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - headLen * Math.cos(angle - Math.PI / 6), endY - headLen * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - headLen * Math.cos(angle + Math.PI / 6), endY - headLen * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      }

      // If text label is attached to the connector, draw label badge centered over the line
      if (shapeItem.text) {
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;
        ctx.save();
        ctx.font = '12px "Plus Jakarta Sans", sans-serif';
        const labelWidth = ctx.measureText(shapeItem.text).width;
        ctx.fillStyle = canvasTheme === 'dark' ? '#1e293b' : '#ffffff';
        ctx.strokeStyle = shapeColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(midX - labelWidth / 2 - 8, midY - 10, labelWidth + 16, 20, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = shapeColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shapeItem.text, midX, midY);
        ctx.restore();
      }
    } else if (shape === 'star') {
      const cx = x + width / 2;
      const cy = y + height / 2;
      const spikes = 5;
      const outerRadius = Math.min(width, height) / 2;
      const innerRadius = outerRadius * 0.45;
      let rot = (Math.PI / 2) * 3;
      let step = Math.PI / spikes;

      ctx.moveTo(cx, cy - outerRadius);
      for (let i = 0; i < spikes; i++) {
        let px = cx + Math.cos(rot) * outerRadius;
        let py = cy + Math.sin(rot) * outerRadius;
        ctx.lineTo(px, py);
        rot += step;

        px = cx + Math.cos(rot) * innerRadius;
        py = cy + Math.sin(rot) * innerRadius;
        ctx.lineTo(px, py);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerRadius);
      ctx.closePath();
    }

    if (fill && fill !== 'transparent') {
      ctx.fill();
    }
    ctx.stroke();
    ctx.restore();
  };

  const drawStickyNote = (ctx: CanvasRenderingContext2D, note: StickyNoteItem) => {
    const { x, y, width, height, color: noteColor, text, textColor } = note;

    ctx.save();
    // Shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;

    // Body
    ctx.fillStyle = noteColor;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 10);
    ctx.fill();

    // Reset shadow for text
    ctx.shadowColor = 'transparent';

    // Header strip
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(x, y, width, 18);

    // Text rendering
    ctx.fillStyle = textColor || '#1e293b';
    ctx.font = '14px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'top';

    const words = (text || 'Note...').split(' ');
    let line = '';
    let lineY = y + 26;
    const maxWidth = width - 20;

    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + ' ';
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line, x + 12, lineY);
        line = words[n] + ' ';
        lineY += 18;
        if (lineY > y + height - 20) break; // clip if exceeds height
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line, x + 12, lineY);

    ctx.restore();
  };

  const drawText = (ctx: CanvasRenderingContext2D, textItem: any) => {
    ctx.save();
    ctx.fillStyle = textItem.color || color;
    ctx.font = `${textItem.fontSize || 18}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(textItem.text || '', textItem.x, textItem.y);
    ctx.restore();
  };

  const drawSelectionBox = (ctx: CanvasRenderingContext2D, item: CanvasItem) => {
    drawSelectionBoxWithHandles(ctx, item, zoomRef.current);
  };

  const drawSnapAnchors = (ctx: CanvasRenderingContext2D) => {
    const isArrowOrLine = (currentTool === 'shape' && (selectedShape === 'arrow' || selectedShape === 'line')) || currentTool === 'arrow';
    const showAnchors = isArrowOrLine || currentTool === 'select' || (currentTool === 'pen' && isDrawingRef.current);

    if (!showAnchors) return;

    for (const item of items) {
      if (item.type === 'stroke') continue;
      if (item.type === 'shape' && (item.shape === 'arrow' || item.shape === 'line')) continue;

      const anchors = getItemAnchors(item);
      for (const { anchor, point: apt } of anchors) {
        if (anchor === 'center') continue; // Only compass edge anchors

        const isHovered = hoveredSnapAnchor?.itemId === item.id && hoveredSnapAnchor?.anchor === anchor;
        const isStartSnapped = startSnapAnchorRef.current?.itemId === item.id && startSnapAnchorRef.current?.anchor === anchor;
        const isActive = isHovered || isStartSnapped;

        ctx.save();
        if (isActive) {
          // Animated glowing magnetic snap ring
          ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
          ctx.beginPath();
          ctx.arc(apt.x, apt.y, 14, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#2563eb';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(apt.x, apt.y, 7, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#2563eb';
          ctx.beginPath();
          ctx.arc(apt.x, apt.y, 3, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Standard magnetic anchor point (draw.io style)
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(apt.x, apt.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  };

  const drawRemoteCursors = (ctx: CanvasRenderingContext2D) => {
    Object.values(remoteCursors).forEach((cursor: { x: number; y: number; name: string; color: string }) => {
      if (!cursor) return;
      const { x, y, name, color: cursorColor } = cursor;

      ctx.save();
      const themeColor = cursorColor || '#4f46e5';

      // Outer ring
      ctx.strokeStyle = themeColor;
      ctx.lineWidth = 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner colored dot
      ctx.fillStyle = themeColor;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();

      // Name pill badge
      const displayName = name || 'User';
      ctx.font = 'bold 11px sans-serif';
      const textWidth = ctx.measureText(displayName).width;
      
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x - (textWidth + 14) / 2, y + 14, textWidth + 14, 20, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = themeColor;
      ctx.fillText(displayName, x - textWidth / 2, y + 28);
      ctx.restore();
    });
  };

  // Coordinates helper
  const getCanvasCoords = (e: React.MouseEvent | React.TouchEvent): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();

    let clientX = 0;
    let clientY = 0;

    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ('changedTouches' in e && (e as any).changedTouches?.length > 0) {
      clientX = (e as any).changedTouches[0].clientX;
      clientY = (e as any).changedTouches[0].clientY;
    } else if ('clientX' in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const screenX = clientX - rect.left;
    const screenY = clientY - rect.top;

    return {
      x: (screenX - panRef.current.x) / zoomRef.current,
      y: (screenY - panRef.current.y) / zoomRef.current,
    };
  };

  // Helper to extract screen coordinates for panning
  const getScreenCoords = (e: React.MouseEvent | React.TouchEvent): { x: number; y: number } => {
    if ('touches' in e && e.touches.length > 0) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if ('changedTouches' in e && (e as any).changedTouches?.length > 0) {
      return { x: (e as any).changedTouches[0].clientX, y: (e as any).changedTouches[0].clientY };
    } else if ('clientX' in e) {
      return { x: e.clientX, y: e.clientY };
    }
    return { x: 0, y: 0 };
  };

  // Mouse & Touch Event Handlers
  const handlePointerDown = (e: React.MouseEvent | React.TouchEvent) => {
    const isMiddleClick = 'button' in e && e.button === 1;

    // Check for Spacebar Pan or Middle Mouse Button Drag
    if (isMiddleClick || isSpacePressedRef.current) {
      const screenPos = getScreenCoords(e);
      panStartRef.current = {
        clientX: screenPos.x,
        clientY: screenPos.y,
        initialPan: { ...panRef.current },
      };
      return;
    }

    const pos = getCanvasCoords(e);
    isDrawingRef.current = true;
    currentStrokeIdRef.current = 'stroke_' + Math.random().toString(36).substring(2, 9);

    const isArrowOrLine = (currentTool === 'shape' && (selectedShape === 'arrow' || selectedShape === 'line')) || currentTool === 'arrow';
    if (isArrowOrLine) {
      const snap = findNearestSnapAnchor(pos, items, undefined, 32);
      startSnapAnchorRef.current = snap;
      startPosRef.current = snap ? snap.point : pos;
    } else {
      startSnapAnchorRef.current = null;
      startPosRef.current = pos;
    }
    currentPointsRef.current = [startPosRef.current];

    if (currentTool === 'eraser') {
      // Check if user clicked an existing shape, note, text, or stroke to delete it
      let hitId: string | null = null;
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (item.type === 'shape' || item.type === 'sticky') {
          if (pos.x >= item.x && pos.x <= item.x + item.width && pos.y >= item.y && pos.y <= item.y + item.height) {
            hitId = item.id;
            break;
          }
        } else if (item.type === 'text') {
          const fontSize = item.fontSize || 18;
          const textWidth = Math.max(40, (item.text || '').length * (fontSize * 0.6));
          if (pos.x >= item.x && pos.x <= item.x + textWidth && pos.y >= item.y && pos.y <= item.y + fontSize * 1.4) {
            hitId = item.id;
            break;
          }
        } else if (item.type === 'stroke') {
          for (const p of item.points) {
            if (Math.hypot(p.x - pos.x, p.y - pos.y) <= Math.max(12, item.size * 2)) {
              hitId = item.id;
              break;
            }
          }
          if (hitId) break;
        }
      }

      if (hitId) {
        onDeleteItem(hitId);
        if (selectedItemId === hitId) setSelectedItemId(null);
        renderCanvas();
        return;
      }

      onEmitDrawChunk({
        type: 'start',
        strokeId: currentStrokeIdRef.current,
        x: pos.x,
        y: pos.y,
        color: canvasTheme === 'dark' ? '#0f172a' : '#ffffff',
        size: brushSize * 2,
        tool: currentTool,
      });
    } else if (currentTool === 'select') {
      // 1. Check if clicking on an active resize handle of currently selected item
      if (selectedItemId) {
        const currentlySelectedItem = items.find((i) => i.id === selectedItemId);
        if (currentlySelectedItem) {
          const handle = getResizeHandleAtPoint(pos, currentlySelectedItem, zoomRef.current, 12);
          if (handle) {
            isResizingRef.current = true;
            activeResizeHandleRef.current = handle.type;
            resizeStartPointRef.current = pos;
            resizeStartItemRef.current = JSON.parse(JSON.stringify(currentlySelectedItem));
            isDrawingRef.current = true;
            renderCanvas();
            return;
          }
        }
      }

      // 2. Find item under cursor (reverse iterate to select top-most item)
      let foundId: string | null = null;
      let foundItem: CanvasItem | null = null;

      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (item.type === 'shape' || item.type === 'sticky') {
          if (
            pos.x >= item.x &&
            pos.x <= item.x + item.width &&
            pos.y >= item.y &&
            pos.y <= item.y + item.height
          ) {
            foundId = item.id;
            foundItem = item;
            dragOffsetRef.current = { x: pos.x - item.x, y: pos.y - item.y };
            break;
          }
        } else if (item.type === 'text') {
          const fontSize = item.fontSize || 18;
          const textWidth = Math.max(40, (item.text || '').length * (fontSize * 0.6));
          if (pos.x >= item.x && pos.x <= item.x + textWidth && pos.y >= item.y && pos.y <= item.y + fontSize * 1.4) {
            foundId = item.id;
            foundItem = item;
            dragOffsetRef.current = { x: pos.x - item.x, y: pos.y - item.y };
            break;
          }
        } else if (item.type === 'stroke') {
          for (const p of item.points) {
            if (Math.hypot(p.x - pos.x, p.y - pos.y) <= Math.max(10, item.size * 2)) {
              foundId = item.id;
              foundItem = item;
              dragOffsetRef.current = { x: pos.x, y: pos.y };
              break;
            }
          }
          if (foundId) break;
        }
      }

      setSelectedItemId(foundId);
      if (foundId && foundItem) {
        isDraggingItemRef.current = true;
        dragInitialItemRef.current = JSON.parse(JSON.stringify(foundItem));
      } else {
        dragInitialItemRef.current = null;
      }
    } else if (currentTool === 'sticky') {
      // Create a new sticky note at position
      const note: StickyNoteItem = {
        id: 'sticky_' + Math.random().toString(36).substring(2, 9),
        type: 'sticky',
        x: pos.x - 85,
        y: pos.y - 65,
        width: 170,
        height: 130,
        color: '#fef08a',
        textColor: '#1e293b',
        text: 'Brainstorm note...',
        timestamp: Date.now(),
      };
      onAddItem(note);
      setSelectedItemId(note.id);
      isDrawingRef.current = false;
    } else if (currentTool === 'text') {
      const textItem = {
        id: 'text_' + Math.random().toString(36).substring(2, 9),
        type: 'text' as const,
        x: pos.x,
        y: pos.y,
        text: 'Double click to edit text',
        color,
        fontSize: 20,
        fontFamily: 'sans-serif',
        timestamp: Date.now(),
      };
      onAddItem(textItem);
      setSelectedItemId(textItem.id);
      isDrawingRef.current = false;
    } else if (currentTool === 'pen' || currentTool === 'highlighter') {
      onEmitDrawChunk({
        type: 'start',
        strokeId: currentStrokeIdRef.current,
        x: pos.x,
        y: pos.y,
        color,
        size: brushSize,
        tool: currentTool,
      });
    }

    renderCanvas();
  };

  const handlePointerMove = (e: React.MouseEvent | React.TouchEvent) => {
    // Handle Active Canvas Drag Panning (Spacebar / Middle Click)
    if (panStartRef.current) {
      const screenPos = getScreenCoords(e);
      const dx = screenPos.x - panStartRef.current.clientX;
      const dy = screenPos.y - panStartRef.current.clientY;
      setPan({
        x: panStartRef.current.initialPan.x + dx,
        y: panStartRef.current.initialPan.y + dy,
      });
      return;
    }

    const pos = getCanvasCoords(e);
    onEmitCursor(pos.x, pos.y);

    // Detect hovered magnetic snap anchor if in arrow / connector mode or drawing
    const isArrowOrLine = (currentTool === 'shape' && (selectedShape === 'arrow' || selectedShape === 'line')) || currentTool === 'arrow';
    if (isArrowOrLine) {
      const snap = findNearestSnapAnchor(pos, items, startSnapAnchorRef.current?.itemId, 32);
      setHoveredSnapAnchor(snap);
      hoveredSnapAnchorRef.current = snap;
    } else if (hoveredSnapAnchorRef.current) {
      setHoveredSnapAnchor(null);
      hoveredSnapAnchorRef.current = null;
    }

    // In select mode: check hover state for resize handles when not actively dragging or resizing
    if (currentTool === 'select' && selectedItemId && !isDrawingRef.current && !isResizingRef.current) {
      const selectedItem = items.find((i) => i.id === selectedItemId);
      if (selectedItem) {
        const handle = getResizeHandleAtPoint(pos, selectedItem, zoomRef.current, 12);
        if (handle?.type !== hoveredResizeHandleRef.current?.type) {
          setHoveredResizeHandle(handle);
          hoveredResizeHandleRef.current = handle;
        }
      } else if (hoveredResizeHandleRef.current) {
        setHoveredResizeHandle(null);
        hoveredResizeHandleRef.current = null;
      }
    } else if (!selectedItemId && hoveredResizeHandleRef.current) {
      setHoveredResizeHandle(null);
      hoveredResizeHandleRef.current = null;
    }

    if (!isDrawingRef.current) return;

    // Handle Active Resizing of Selected Item
    if (currentTool === 'select' && isResizingRef.current && activeResizeHandleRef.current && resizeStartItemRef.current && selectedItemId) {
      const isShift = 'shiftKey' in e ? (e as React.MouseEvent).shiftKey : false;
      const updates = calculateResizedItem(
        resizeStartItemRef.current,
        activeResizeHandleRef.current,
        pos,
        resizeStartPointRef.current,
        isShift
      );

      if (updates) {
        onUpdateItem(selectedItemId, updates);

        // Update all connected arrows linked to this shape (draw.io magnetic links)
        const updatedList: CanvasItem[] = items.map((it) => (it.id === selectedItemId ? ({ ...it, ...updates } as CanvasItem) : it));
        const { updatedArrows } = updateConnectedArrows(updatedList, selectedItemId);
        for (const arrow of updatedArrows) {
          onUpdateItem(arrow.id, {
            x: arrow.x,
            y: arrow.y,
            width: arrow.width,
            height: arrow.height,
            points: arrow.points,
            startBinding: arrow.startBinding,
            endBinding: arrow.endBinding,
          });
        }
      }

      renderCanvas();
      return;
    }

    if (currentTool === 'select' && isDraggingItemRef.current && selectedItemId) {
      const selectedItem = items.find((i) => i.id === selectedItemId);
      if (!selectedItem) return;

      if (selectedItem.type === 'shape' || selectedItem.type === 'sticky' || selectedItem.type === 'text') {
        const rawX = pos.x - dragOffsetRef.current.x;
        const rawY = pos.y - dragOffsetRef.current.y;

        let finalX = rawX;
        let finalY = rawY;

        if (enableSnapping) {
          const snapResult = calculateMovingObjectSnapping(
            selectedItem,
            rawX,
            rawY,
            items,
            10 / Math.max(0.4, zoomRef.current)
          );
          finalX = snapResult.x;
          finalY = snapResult.y;
          activeGuidesRef.current = snapResult.guides;
          setActiveGuides(snapResult.guides);
        } else if (activeGuidesRef.current.length > 0) {
          activeGuidesRef.current = [];
          setActiveGuides([]);
        }

        onUpdateItem(selectedItemId, { x: finalX, y: finalY });

        // Update all connected arrows linked to this shape (draw.io magnetic links)
        const updatedList = items.map((it) => (it.id === selectedItemId ? { ...it, x: finalX, y: finalY } : it));
        const { updatedArrows } = updateConnectedArrows(updatedList, selectedItemId);
        for (const arrow of updatedArrows) {
          onUpdateItem(arrow.id, {
            x: arrow.x,
            y: arrow.y,
            width: arrow.width,
            height: arrow.height,
            points: arrow.points,
            startBinding: arrow.startBinding,
            endBinding: arrow.endBinding,
          });
        }
      } else if (selectedItem.type === 'stroke' && dragInitialItemRef.current && dragInitialItemRef.current.type === 'stroke') {
        const dx = pos.x - dragOffsetRef.current.x;
        const dy = pos.y - dragOffsetRef.current.y;
        const initPoints = (dragInitialItemRef.current as DrawingStroke).points;
        const movedPoints = initPoints.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        onUpdateItem(selectedItemId, { points: movedPoints });
      }

      renderCanvas();
      return;
    }

    let activePoint = pos;

    // Smart Alignment Snapping while creating a vector shape
    if (
      currentTool === 'shape' &&
      selectedShape !== 'arrow' &&
      selectedShape !== 'line' &&
      startPosRef.current &&
      enableSnapping
    ) {
      const snapResult = calculateShapeCreationSnapping(
        startPosRef.current,
        pos,
        items,
        10 / Math.max(0.4, zoomRef.current)
      );
      activePoint = snapResult.point;
      activeGuidesRef.current = snapResult.guides;
      setActiveGuides(snapResult.guides);
    } else if (currentTool !== 'select' && activeGuidesRef.current.length > 0) {
      activeGuidesRef.current = [];
      setActiveGuides([]);
    }

    const lastPoint = currentPointsRef.current[currentPointsRef.current.length - 1];
    currentPointsRef.current.push(activePoint);

    if (currentTool === 'pen' || currentTool === 'highlighter' || currentTool === 'eraser') {
      onEmitDrawChunk({
        type: 'move',
        strokeId: currentStrokeIdRef.current,
        x: activePoint.x,
        y: activePoint.y,
        lastX: lastPoint.x,
        lastY: lastPoint.y,
        color: currentTool === 'eraser' ? (canvasTheme === 'dark' ? '#0f172a' : '#ffffff') : color,
        size: currentTool === 'eraser' ? brushSize * 2 : brushSize,
        tool: currentTool,
      });
    }

    renderCanvas();
  };

  const handlePointerUp = () => {
    if (panStartRef.current) {
      panStartRef.current = null;
    }

    // Clear active alignment guides on mouse/touch release
    activeGuidesRef.current = [];
    setActiveGuides([]);

    // Clear resizing state
    isResizingRef.current = false;
    activeResizeHandleRef.current = null;
    resizeStartItemRef.current = null;

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    isDraggingItemRef.current = false;
    dragInitialItemRef.current = null;

    const points = currentPointsRef.current;
    if (points.length === 0) return;

    if (currentTool === 'pen' || currentTool === 'highlighter' || currentTool === 'eraser') {
      const strokeId = currentStrokeIdRef.current;
      const completedStroke: DrawingStroke = {
        id: strokeId,
        type: 'stroke',
        tool: currentTool,
        color: currentTool === 'eraser' ? (canvasTheme === 'dark' ? '#0f172a' : '#ffffff') : color,
        size: currentTool === 'eraser' ? brushSize * 2 : brushSize,
        opacity: currentTool === 'highlighter' ? 0.35 : 1,
        points: [...points],
        timestamp: Date.now(),
      };

      onAddItem(completedStroke);
      onEmitDrawChunk({
        type: 'stroke-complete',
        strokeId,
        stroke: completedStroke,
      });

      // AI Shape Recognition on Pen Strokes
      if (currentTool === 'pen' && points.length >= 6) {
        const recognized = recognizeShapeFromPoints(points);
        if (recognized && recognized.confidence >= 0.7) {
          if (aiAutoShape) {
            let vectorShape = createVectorShapeFromResult(recognized, color, brushSize);

            // If recognized as arrow or line, check if endpoints snap to nearby shapes
            if (vectorShape.shape === 'arrow' || vectorShape.shape === 'line') {
              const startPt = points[0];
              const endPt = points[points.length - 1];
              const snapStart = findNearestSnapAnchor(startPt, items, undefined, 36);
              const snapEnd = findNearestSnapAnchor(endPt, items, snapStart?.itemId, 36);

              const boundStart = snapStart ? snapStart.point : startPt;
              const boundEnd = snapEnd ? snapEnd.point : endPt;

              vectorShape = {
                ...vectorShape,
                x: boundStart.x,
                y: boundStart.y,
                width: boundEnd.x - boundStart.x,
                height: boundEnd.y - boundStart.y,
                points: [boundStart, boundEnd],
                startBinding: snapStart ? { itemId: snapStart.itemId, anchor: snapStart.anchor } : undefined,
                endBinding: snapEnd ? { itemId: snapEnd.itemId, anchor: snapEnd.anchor } : undefined,
              };
            }

            onReplaceItem(strokeId, vectorShape);
            setLastReplaced({ stroke: completedStroke, shape: vectorShape });

            if (onShapeRecognizedToast) {
              onShapeRecognizedToast(recognized.shape, () => {
                // Revert to freehand stroke
                onReplaceItem(vectorShape.id, completedStroke);
              });
            }
          }
        }
      }
    } else if ((currentTool === 'shape' || currentTool === 'arrow') && startPosRef.current) {
      const rawLastPoint = points[points.length - 1];
      const isArrowOrLine = currentTool === 'arrow' || selectedShape === 'arrow' || selectedShape === 'line';
      const effectiveShape = currentTool === 'arrow' ? 'arrow' : selectedShape;
      const start = startPosRef.current;
      const endSnap = isArrowOrLine ? findNearestSnapAnchor(rawLastPoint, items, startSnapAnchorRef.current?.itemId, 32) : null;
      const lastPoint = endSnap ? endSnap.point : rawLastPoint;

      const w = lastPoint.x - start.x;
      const h = lastPoint.y - start.y;

      if (Math.abs(w) > 5 || Math.abs(h) > 5) {
        const shapeItem: VectorShape = {
          id: 'shape_' + Math.random().toString(36).substring(2, 9),
          type: 'shape',
          shape: effectiveShape,
          x: (effectiveShape === 'arrow' || effectiveShape === 'line') ? start.x : (w < 0 ? start.x + w : start.x),
          y: (effectiveShape === 'arrow' || effectiveShape === 'line') ? start.y : (h < 0 ? start.y + h : start.y),
          width: (effectiveShape === 'arrow' || effectiveShape === 'line') ? w : Math.max(10, Math.abs(w)),
          height: (effectiveShape === 'arrow' || effectiveShape === 'line') ? h : Math.max(10, Math.abs(h)),
          color,
          fill: 'transparent',
          strokeWidth: brushSize,
          points: (effectiveShape === 'arrow' || effectiveShape === 'line') ? [start, lastPoint] : undefined,
          startBinding: (effectiveShape === 'arrow' || effectiveShape === 'line') && startSnapAnchorRef.current ? {
            itemId: startSnapAnchorRef.current.itemId,
            anchor: startSnapAnchorRef.current.anchor,
          } : undefined,
          endBinding: (effectiveShape === 'arrow' || effectiveShape === 'line') && endSnap ? {
            itemId: endSnap.itemId,
            anchor: endSnap.anchor,
          } : undefined,
          timestamp: Date.now(),
        };
        onAddItem(shapeItem);
      }
    }

    startSnapAnchorRef.current = null;
    currentPointsRef.current = [];
    renderCanvas();
  };

  // Double click sticky note / text to edit
  const handleDoubleClick = (e: React.MouseEvent) => {
    const pos = getCanvasCoords(e);
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (item.type === 'sticky' || item.type === 'text') {
        const width = item.type === 'sticky' ? item.width : Math.max(180, ((item as any).text || '').length * 12);
        const height = item.type === 'sticky' ? item.height : 40;
        if (
          pos.x >= item.x &&
          pos.x <= item.x + width &&
          pos.y >= item.y &&
          pos.y <= item.y + height
        ) {
          setEditingItem({
            id: item.id,
            text: (item as any).text || '',
            x: item.x,
            y: item.y,
            width: width,
            height: Math.max(120, height),
          });
          break;
        }
      }
    }
  };

  const handleSaveEditText = () => {
    if (editingItem) {
      onUpdateItem(editingItem.id, { text: editingItem.text });
      setEditingItem(null);
    }
  };

  // Keyboard shortcut delete for selected items
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedItemId && !editingItem) {
          onDeleteItem(selectedItemId);
          setSelectedItemId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedItemId, editingItem, onDeleteItem]);

  const getCanvasCursorStyle = (): string => {
    if (isSpacePressed) {
      return panStartRef.current ? 'grabbing' : 'grab';
    }
    if (isResizingRef.current && activeResizeHandleRef.current) {
      const handleType = activeResizeHandleRef.current;
      if (handleType === 'nw' || handleType === 'se') return 'nwse-resize';
      if (handleType === 'ne' || handleType === 'sw') return 'nesw-resize';
      if (handleType === 'n' || handleType === 's') return 'ns-resize';
      if (handleType === 'e' || handleType === 'w') return 'ew-resize';
      if (handleType === 'start' || handleType === 'end') return 'crosshair';
    }
    if (currentTool === 'select' && hoveredResizeHandle) {
      return hoveredResizeHandle.cursor;
    }
    if (currentTool === 'select') return 'default';
    if (currentTool === 'eraser') return 'pointer';
    if (currentTool === 'text') return 'text';
    return 'crosshair';
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none transition-colors duration-200 ${
        canvasTheme === 'dark'
          ? (showGrid ? 'canvas-grid-dark bg-slate-900' : 'bg-slate-900')
          : (showGrid ? 'canvas-grid-light bg-white' : 'bg-white')
      }`}
      style={{
        cursor: getCanvasCursorStyle(),
        ...(showGrid
          ? {
              backgroundPosition: `${pan.x}px ${pan.y}px`,
              backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
            }
          : {}),
      }}
      onMouseDown={handlePointerDown}
      onMouseMove={handlePointerMove}
      onMouseUp={handlePointerUp}
      onMouseLeave={() => {
        if (panStartRef.current) panStartRef.current = null;
        if (isDrawingRef.current) handlePointerUp();
      }}
      onTouchStart={handlePointerDown}
      onTouchMove={handlePointerMove}
      onTouchEnd={handlePointerUp}
      onDoubleClick={handleDoubleClick}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 touch-none"
        style={{ cursor: getCanvasCursorStyle() }}
      />

      {/* Floating Inline Text Editor for Sticky Note / Text Item */}
      {editingItem && (
        <div
          className="absolute z-30 p-2.5 bg-white border border-slate-200 rounded-2xl shadow-2xl animate-in fade-in duration-150"
          style={{
            left: `${editingItem.x * zoom + pan.x}px`,
            top: `${editingItem.y * zoom + pan.y}px`,
            width: `${editingItem.width + 20}px`,
            transform: `scale(${Math.max(0.75, Math.min(1.3, zoom))})`,
            transformOrigin: 'top left',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <textarea
            autoFocus
            value={editingItem.text}
            onChange={(e) => setEditingItem({ ...editingItem, text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                handleSaveEditText();
              } else if (e.key === 'Escape') {
                setEditingItem(null);
              }
            }}
            className="w-full h-24 p-2 bg-slate-50 text-slate-900 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-500 resize-none font-sans"
            placeholder="Edit text... (Ctrl+Enter to save, Esc to cancel)"
          />
          <div className="flex justify-between items-center mt-2">
            <span className="text-[10px] text-slate-400">Ctrl+Enter to save</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setEditingItem(null)}
                className="px-2.5 py-1 text-[11px] text-slate-500 hover:text-slate-700 font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEditText}
                className="px-3 py-1 text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg flex items-center gap-1 font-semibold cursor-pointer shadow-xs"
              >
                <Check className="w-3 h-3" />
                <span>Done</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Undo/Redo & Zoom Level Controls in Bottom-Right Corner */}
      <div 
        className="absolute bottom-6 right-6 z-20 flex items-center bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-md rounded-2xl p-1 gap-1 select-none animate-in fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {onUndo && (
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 rounded-xl transition-colors cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo className="w-3.5 h-3.5" />
          </button>
        )}

        {onRedo && (
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 rounded-xl transition-colors cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo className="w-3.5 h-3.5" />
          </button>
        )}

        {(onUndo || onRedo) && <div className="w-px h-4 bg-slate-200 mx-0.5" />}

        <button
          onClick={handleZoomOut}
          disabled={zoom <= 0.25}
          className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 rounded-xl transition-colors cursor-pointer"
          title="Zoom Out (-)"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={handleResetZoom}
          className="px-2 py-1 text-xs font-bold text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/70 rounded-xl transition-colors cursor-pointer min-w-[54px] text-center"
          title="Reset Zoom to 100% (Ctrl+Scroll to zoom)"
        >
          {Math.round(zoom * 100)}%
        </button>

        <button
          onClick={handleZoomIn}
          disabled={zoom >= 3.0}
          className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 rounded-xl transition-colors cursor-pointer"
          title="Zoom In (+)"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-200 mx-0.5" />

        <button
          onClick={handleResetZoom}
          className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          title="Reset Canvas View"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};