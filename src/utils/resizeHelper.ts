import { CanvasItem, Point, VectorShape, StickyNoteItem, DrawingStroke } from '../types';
import { getItemBounds, RectBounds } from './alignmentHelper';

export type ResizeHandleType = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'start' | 'end';

export interface ResizeHandle {
  type: ResizeHandleType;
  x: number;
  y: number;
  cursor: string;
}

/**
 * Returns all active resize handles for a canvas item
 */
export function getResizeHandles(item: CanvasItem): ResizeHandle[] {
  if (item.type === 'shape' && (item.shape === 'arrow' || item.shape === 'line')) {
    const startX = item.x;
    const startY = item.y;
    const endX = item.points?.[1]?.x ?? (item.x + item.width);
    const endY = item.points?.[1]?.y ?? (item.y + item.height);

    return [
      { type: 'start', x: startX, y: startY, cursor: 'crosshair' },
      { type: 'end', x: endX, y: endY, cursor: 'crosshair' },
    ];
  }

  const bounds = getItemBounds(item);
  if (!bounds) return [];

  const { left, right, top, bottom, centerX, centerY } = bounds;

  return [
    { type: 'nw', x: left, y: top, cursor: 'nwse-resize' },
    { type: 'n', x: centerX, y: top, cursor: 'ns-resize' },
    { type: 'ne', x: right, y: top, cursor: 'nesw-resize' },
    { type: 'e', x: right, y: centerY, cursor: 'ew-resize' },
    { type: 'se', x: right, y: bottom, cursor: 'nwse-resize' },
    { type: 's', x: centerX, y: bottom, cursor: 'ns-resize' },
    { type: 'sw', x: left, y: bottom, cursor: 'nesw-resize' },
    { type: 'w', x: left, y: centerY, cursor: 'ew-resize' },
  ];
}

/**
 * Hit test to determine if pointer is touching a resize handle
 */
export function getResizeHandleAtPoint(
  point: Point,
  item: CanvasItem,
  zoom: number = 1,
  hitRadius: number = 10
): ResizeHandle | null {
  const handles = getResizeHandles(item);
  const adjustedRadius = hitRadius / Math.max(0.2, zoom);

  for (const h of handles) {
    const dist = Math.hypot(point.x - h.x, point.y - h.y);
    if (dist <= adjustedRadius) {
      return h;
    }
  }

  return null;
}

/**
 * Calculates updated item parameters during resize
 */
export function calculateResizedItem(
  initialItem: CanvasItem,
  handleType: ResizeHandleType,
  currentPoint: Point,
  startPoint: Point,
  lockAspectRatio: boolean = false
): Partial<CanvasItem> | null {
  const minDim = 16;

  // 1. Arrow / Line resizing (start/end endpoints)
  if (initialItem.type === 'shape' && (initialItem.shape === 'arrow' || initialItem.shape === 'line')) {
    const startX = initialItem.x;
    const startY = initialItem.y;
    const endX = initialItem.points?.[1]?.x ?? (initialItem.x + initialItem.width);
    const endY = initialItem.points?.[1]?.y ?? (initialItem.y + initialItem.height);

    if (handleType === 'start') {
      return {
        x: currentPoint.x,
        y: currentPoint.y,
        width: endX - currentPoint.x,
        height: endY - currentPoint.y,
        points: [{ x: currentPoint.x, y: currentPoint.y }, { x: endX, y: endY }],
      };
    } else if (handleType === 'end') {
      return {
        x: startX,
        y: startY,
        width: currentPoint.x - startX,
        height: currentPoint.y - startY,
        points: [{ x: startX, y: startY }, { x: currentPoint.x, y: currentPoint.y }],
      };
    }
    return null;
  }

  // 2. Shape / Sticky note / Text / Stroke resizing
  const initialBounds = getItemBounds(initialItem);
  if (!initialBounds) return null;

  const dx = currentPoint.x - startPoint.x;
  const dy = currentPoint.y - startPoint.y;

  let newLeft = initialBounds.left;
  let newTop = initialBounds.top;
  let newRight = initialBounds.right;
  let newBottom = initialBounds.bottom;

  switch (handleType) {
    case 'nw':
      newLeft = Math.min(initialBounds.left + dx, initialBounds.right - minDim);
      newTop = Math.min(initialBounds.top + dy, initialBounds.bottom - minDim);
      break;
    case 'n':
      newTop = Math.min(initialBounds.top + dy, initialBounds.bottom - minDim);
      break;
    case 'ne':
      newRight = Math.max(initialBounds.right + dx, initialBounds.left + minDim);
      newTop = Math.min(initialBounds.top + dy, initialBounds.bottom - minDim);
      break;
    case 'e':
      newRight = Math.max(initialBounds.right + dx, initialBounds.left + minDim);
      break;
    case 'se':
      newRight = Math.max(initialBounds.right + dx, initialBounds.left + minDim);
      newBottom = Math.max(initialBounds.bottom + dy, initialBounds.top + minDim);
      break;
    case 's':
      newBottom = Math.max(initialBounds.bottom + dy, initialBounds.top + minDim);
      break;
    case 'sw':
      newLeft = Math.min(initialBounds.left + dx, initialBounds.right - minDim);
      newBottom = Math.max(initialBounds.bottom + dy, initialBounds.top + minDim);
      break;
    case 'w':
      newLeft = Math.min(initialBounds.left + dx, initialBounds.right - minDim);
      break;
  }

  let finalWidth = Math.max(minDim, newRight - newLeft);
  let finalHeight = Math.max(minDim, newBottom - newTop);

  // Maintain aspect ratio if requested or for square/circle
  if (
    lockAspectRatio ||
    (initialItem.type === 'shape' && (initialItem.shape === 'circle' || initialItem.shape === 'square'))
  ) {
    const initRatio = initialBounds.width / initialBounds.height;
    if (handleType === 'e' || handleType === 'w') {
      finalHeight = finalWidth / initRatio;
    } else if (handleType === 'n' || handleType === 's') {
      finalWidth = finalHeight * initRatio;
    } else {
      const maxDim = Math.max(finalWidth, finalHeight);
      finalWidth = maxDim;
      finalHeight = maxDim;
    }
  }

  if (initialItem.type === 'shape' || initialItem.type === 'sticky') {
    return {
      x: newLeft,
      y: newTop,
      width: finalWidth,
      height: finalHeight,
    };
  }

  if (initialItem.type === 'text') {
    // Scale font size proportionally
    const scale = finalHeight / Math.max(1, initialBounds.height);
    const newFontSize = Math.max(12, Math.min(72, Math.round((initialItem.fontSize || 18) * scale)));
    return {
      x: newLeft,
      y: newTop,
      fontSize: newFontSize,
    };
  }

  if (initialItem.type === 'stroke') {
    const scaleX = finalWidth / Math.max(1, initialBounds.width);
    const scaleY = finalHeight / Math.max(1, initialBounds.height);

    const updatedPoints = initialItem.points.map((p) => ({
      x: newLeft + (p.x - initialBounds.left) * scaleX,
      y: newTop + (p.y - initialBounds.top) * scaleY,
    }));

    return {
      points: updatedPoints,
    };
  }

  return null;
}

/**
 * Draws crisp Figma/draw.io style selection bounding box and 8 resize handles
 */
export function drawSelectionBoxWithHandles(
  ctx: CanvasRenderingContext2D,
  item: CanvasItem,
  zoom: number = 1
) {
  const handles = getResizeHandles(item);
  if (handles.length === 0) return;

  const bounds = getItemBounds(item);
  if (!bounds) return;

  ctx.save();

  // 1. Selection Bounding Box Outline
  ctx.strokeStyle = '#4f46e5'; // Indigo-600
  ctx.lineWidth = 1.5 / Math.max(0.5, zoom);
  ctx.setLineDash([4 / Math.max(0.5, zoom), 3 / Math.max(0.5, zoom)]);
  ctx.strokeRect(bounds.left - 2, bounds.top - 2, bounds.width + 4, bounds.height + 4);
  ctx.setLineDash([]);

  // 2. Draw 8 Handles (or 2 for arrow/line)
  const handleSize = 8 / Math.max(0.4, zoom);
  const half = handleSize / 2;

  for (const h of handles) {
    // Drop shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 4 / Math.max(0.5, zoom);
    ctx.shadowOffsetY = 1 / Math.max(0.5, zoom);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 1.5 / Math.max(0.5, zoom);

    ctx.beginPath();
    ctx.roundRect(h.x - half, h.y - half, handleSize, handleSize, 2 / Math.max(0.5, zoom));
    ctx.fill();
    ctx.stroke();
  }

  // 3. Dimension Tooltip (displays e.g. "180 × 120")
  if (bounds.width > 30 && bounds.height > 20) {
    const dimText = `${Math.round(bounds.width)} × ${Math.round(bounds.height)}`;
    const fontSize = Math.max(10, Math.min(12, 11 / Math.max(0.5, zoom)));
    ctx.font = `${fontSize}px "Plus Jakarta Sans", sans-serif`;
    const textWidth = ctx.measureText(dimText).width;
    const badgeW = textWidth + 12 / Math.max(0.5, zoom);
    const badgeH = 18 / Math.max(0.5, zoom);
    const badgeX = bounds.centerX - badgeW / 2;
    const badgeY = bounds.bottom + 8 / Math.max(0.5, zoom);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
    ctx.shadowBlur = 6 / Math.max(0.5, zoom);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4 / Math.max(0.5, zoom));
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dimText, bounds.centerX, badgeY + badgeH / 2);
  }

  ctx.restore();
}
