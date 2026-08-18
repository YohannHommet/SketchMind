import { CanvasItem, Point } from '../types';

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

export interface AlignmentGuide {
  type: 'vertical' | 'horizontal';
  position: number; // x for vertical guide, y for horizontal guide
  start: number; // min coordinate along opposite axis
  end: number; // max coordinate along opposite axis
  targetItemId?: string;
  snapType: 'left' | 'right' | 'top' | 'bottom' | 'center-x' | 'center-y' | 'edge-adjacent';
}

export interface SnapResult {
  x: number;
  y: number;
  hasSnappedX: boolean;
  hasSnappedY: boolean;
  guides: AlignmentGuide[];
}

/**
 * Calculates the bounding rectangle for any canvas item
 */
export function getItemBounds(item: CanvasItem): RectBounds | null {
  if (item.type === 'shape' || item.type === 'sticky') {
    const width = Math.max(1, Math.abs(item.width));
    const height = Math.max(1, Math.abs(item.height));
    const minX = Math.min(item.x, item.x + item.width);
    const minY = Math.min(item.y, item.y + item.height);

    return {
      x: minX,
      y: minY,
      width,
      height,
      left: minX,
      right: minX + width,
      top: minY,
      bottom: minY + height,
      centerX: minX + width / 2,
      centerY: minY + height / 2,
    };
  }

  if (item.type === 'text') {
    const fontSize = item.fontSize || 18;
    const width = Math.max(40, (item.text || '').length * (fontSize * 0.6));
    const height = fontSize * 1.5;

    return {
      x: item.x,
      y: item.y,
      width,
      height,
      left: item.x,
      right: item.x + width,
      top: item.y,
      bottom: item.y + height,
      centerX: item.x + width / 2,
      centerY: item.y + height / 2,
    };
  }

  if (item.type === 'stroke') {
    if (!item.points || item.points.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const p of item.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }

    const width = Math.max(4, maxX - minX);
    const height = Math.max(4, maxY - minY);

    return {
      x: minX,
      y: minY,
      width,
      height,
      left: minX,
      right: maxX,
      top: minY,
      bottom: maxY,
      centerX: minX + width / 2,
      centerY: minY + height / 2,
    };
  }

  return null;
}

/**
 * Calculates snapping and guide lines for an object being moved
 */
export function calculateMovingObjectSnapping(
  draggedItem: CanvasItem,
  candidateX: number,
  candidateY: number,
  allItems: CanvasItem[],
  threshold: number = 8
): SnapResult {
  const baseBounds = getItemBounds(draggedItem);
  if (!baseBounds) {
    return { x: candidateX, y: candidateY, hasSnappedX: false, hasSnappedY: false, guides: [] };
  }

  const width = baseBounds.width;
  const height = baseBounds.height;

  // Dragged object bounds at candidate position
  const dragged = {
    left: candidateX,
    right: candidateX + width,
    centerX: candidateX + width / 2,
    top: candidateY,
    bottom: candidateY + height,
    centerY: candidateY + height / 2,
  };

  let snappedX = candidateX;
  let snappedY = candidateY;
  let hasSnappedX = false;
  let hasSnappedY = false;

  let minDeltaX = threshold;
  let minDeltaY = threshold;

  const guides: AlignmentGuide[] = [];

  // Iterate over all other items to find snap candidates
  for (const other of allItems) {
    if (other.id === draggedItem.id) continue;
    // Skip freehand strokes from alignment unless needed
    if (other.type === 'stroke' && other.points.length > 50) continue;
    if (other.type === 'shape' && (other.shape === 'arrow' || other.shape === 'line')) continue;

    const otherBounds = getItemBounds(other);
    if (!otherBounds) continue;

    // --- VERTICAL ALIGNMENT (X-axis) ---
    // 1. Left to Left
    const dLeftLeft = Math.abs(dragged.left - otherBounds.left);
    if (dLeftLeft < minDeltaX) {
      minDeltaX = dLeftLeft;
      snappedX = otherBounds.left;
      hasSnappedX = true;
      guides.filter((g) => g.type !== 'vertical');
      guides.push({
        type: 'vertical',
        position: otherBounds.left,
        start: Math.min(dragged.top, otherBounds.top) - 20,
        end: Math.max(dragged.bottom, otherBounds.bottom) + 20,
        targetItemId: other.id,
        snapType: 'left',
      });
    }

    // 2. Center to Center
    const dCenterCenterX = Math.abs(dragged.centerX - otherBounds.centerX);
    if (dCenterCenterX < minDeltaX) {
      minDeltaX = dCenterCenterX;
      snappedX = otherBounds.centerX - width / 2;
      hasSnappedX = true;
      guides.filter((g) => g.type !== 'vertical');
      guides.push({
        type: 'vertical',
        position: otherBounds.centerX,
        start: Math.min(dragged.top, otherBounds.top) - 20,
        end: Math.max(dragged.bottom, otherBounds.bottom) + 20,
        targetItemId: other.id,
        snapType: 'center-x',
      });
    }

    // 3. Right to Right
    const dRightRight = Math.abs(dragged.right - otherBounds.right);
    if (dRightRight < minDeltaX) {
      minDeltaX = dRightRight;
      snappedX = otherBounds.right - width;
      hasSnappedX = true;
      guides.filter((g) => g.type !== 'vertical');
      guides.push({
        type: 'vertical',
        position: otherBounds.right,
        start: Math.min(dragged.top, otherBounds.top) - 20,
        end: Math.max(dragged.bottom, otherBounds.bottom) + 20,
        targetItemId: other.id,
        snapType: 'right',
      });
    }

    // 4. Left to Right (adjacent)
    const dLeftRight = Math.abs(dragged.left - otherBounds.right);
    if (dLeftRight < minDeltaX) {
      minDeltaX = dLeftRight;
      snappedX = otherBounds.right;
      hasSnappedX = true;
      guides.filter((g) => g.type !== 'vertical');
      guides.push({
        type: 'vertical',
        position: otherBounds.right,
        start: Math.min(dragged.top, otherBounds.top) - 20,
        end: Math.max(dragged.bottom, otherBounds.bottom) + 20,
        targetItemId: other.id,
        snapType: 'edge-adjacent',
      });
    }

    // 5. Right to Left (adjacent)
    const dRightLeft = Math.abs(dragged.right - otherBounds.left);
    if (dRightLeft < minDeltaX) {
      minDeltaX = dRightLeft;
      snappedX = otherBounds.left - width;
      hasSnappedX = true;
      guides.filter((g) => g.type !== 'vertical');
      guides.push({
        type: 'vertical',
        position: otherBounds.left,
        start: Math.min(dragged.top, otherBounds.top) - 20,
        end: Math.max(dragged.bottom, otherBounds.bottom) + 20,
        targetItemId: other.id,
        snapType: 'edge-adjacent',
      });
    }

    // --- HORIZONTAL ALIGNMENT (Y-axis) ---
    // 1. Top to Top
    const dTopTop = Math.abs(dragged.top - otherBounds.top);
    if (dTopTop < minDeltaY) {
      minDeltaY = dTopTop;
      snappedY = otherBounds.top;
      hasSnappedY = true;
      guides.filter((g) => g.type !== 'horizontal');
      guides.push({
        type: 'horizontal',
        position: otherBounds.top,
        start: Math.min(dragged.left, otherBounds.left) - 20,
        end: Math.max(dragged.right, otherBounds.right) + 20,
        targetItemId: other.id,
        snapType: 'top',
      });
    }

    // 2. Center to Center
    const dCenterCenterY = Math.abs(dragged.centerY - otherBounds.centerY);
    if (dCenterCenterY < minDeltaY) {
      minDeltaY = dCenterCenterY;
      snappedY = otherBounds.centerY - height / 2;
      hasSnappedY = true;
      guides.filter((g) => g.type !== 'horizontal');
      guides.push({
        type: 'horizontal',
        position: otherBounds.centerY,
        start: Math.min(dragged.left, otherBounds.left) - 20,
        end: Math.max(dragged.right, otherBounds.right) + 20,
        targetItemId: other.id,
        snapType: 'center-y',
      });
    }

    // 3. Bottom to Bottom
    const dBottomBottom = Math.abs(dragged.bottom - otherBounds.bottom);
    if (dBottomBottom < minDeltaY) {
      minDeltaY = dBottomBottom;
      snappedY = otherBounds.bottom - height;
      hasSnappedY = true;
      guides.filter((g) => g.type !== 'horizontal');
      guides.push({
        type: 'horizontal',
        position: otherBounds.bottom,
        start: Math.min(dragged.left, otherBounds.left) - 20,
        end: Math.max(dragged.right, otherBounds.right) + 20,
        targetItemId: other.id,
        snapType: 'bottom',
      });
    }

    // 4. Top to Bottom (adjacent)
    const dTopBottom = Math.abs(dragged.top - otherBounds.bottom);
    if (dTopBottom < minDeltaY) {
      minDeltaY = dTopBottom;
      snappedY = otherBounds.bottom;
      hasSnappedY = true;
      guides.filter((g) => g.type !== 'horizontal');
      guides.push({
        type: 'horizontal',
        position: otherBounds.bottom,
        start: Math.min(dragged.left, otherBounds.left) - 20,
        end: Math.max(dragged.right, otherBounds.right) + 20,
        targetItemId: other.id,
        snapType: 'edge-adjacent',
      });
    }

    // 5. Bottom to Top (adjacent)
    const dBottomTop = Math.abs(dragged.bottom - otherBounds.top);
    if (dBottomTop < minDeltaY) {
      minDeltaY = dBottomTop;
      snappedY = otherBounds.top - height;
      hasSnappedY = true;
      guides.filter((g) => g.type !== 'horizontal');
      guides.push({
        type: 'horizontal',
        position: otherBounds.top,
        start: Math.min(dragged.left, otherBounds.left) - 20,
        end: Math.max(dragged.right, otherBounds.right) + 20,
        targetItemId: other.id,
        snapType: 'edge-adjacent',
      });
    }
  }

  // Filter guides to keep only the active ones for the snapped positions
  const activeGuides = guides.filter((g) => {
    if (g.type === 'vertical' && hasSnappedX) {
      return (
        Math.abs(g.position - snappedX) < 1 ||
        Math.abs(g.position - (snappedX + width / 2)) < 1 ||
        Math.abs(g.position - (snappedX + width)) < 1
      );
    }
    if (g.type === 'horizontal' && hasSnappedY) {
      return (
        Math.abs(g.position - snappedY) < 1 ||
        Math.abs(g.position - (snappedY + height / 2)) < 1 ||
        Math.abs(g.position - (snappedY + height)) < 1
      );
    }
    return false;
  });

  return {
    x: snappedX,
    y: snappedY,
    hasSnappedX,
    hasSnappedY,
    guides: activeGuides,
  };
}

/**
 * Calculates snapping and guide lines when drawing/creating a new shape
 */
export function calculateShapeCreationSnapping(
  startPoint: Point,
  currentPoint: Point,
  allItems: CanvasItem[],
  threshold: number = 8
): { point: Point; guides: AlignmentGuide[] } {
  let snappedX = currentPoint.x;
  let snappedY = currentPoint.y;
  let minDeltaX = threshold;
  let minDeltaY = threshold;

  const guides: AlignmentGuide[] = [];

  // 1. Equal dimension / square snapping (dx == dy)
  const dx = Math.abs(currentPoint.x - startPoint.x);
  const dy = Math.abs(currentPoint.y - startPoint.y);
  if (Math.abs(dx - dy) < threshold && dx > 15) {
    const avgDim = (dx + dy) / 2;
    snappedX = startPoint.x + Math.sign(currentPoint.x - startPoint.x || 1) * avgDim;
    snappedY = startPoint.y + Math.sign(currentPoint.y - startPoint.y || 1) * avgDim;
  }

  // 2. Align edges with other existing canvas shapes
  for (const other of allItems) {
    if (other.type === 'stroke' && other.points.length > 50) continue;
    if (other.type === 'shape' && (other.shape === 'arrow' || other.shape === 'line')) continue;

    const otherBounds = getItemBounds(other);
    if (!otherBounds) continue;

    // Check X snap points (Left, Center, Right)
    const xTargets = [
      { pos: otherBounds.left, type: 'left' as const },
      { pos: otherBounds.centerX, type: 'center-x' as const },
      { pos: otherBounds.right, type: 'right' as const },
    ];

    for (const tgt of xTargets) {
      const d = Math.abs(currentPoint.x - tgt.pos);
      if (d < minDeltaX) {
        minDeltaX = d;
        snappedX = tgt.pos;
        guides.push({
          type: 'vertical',
          position: tgt.pos,
          start: Math.min(startPoint.y, otherBounds.top) - 20,
          end: Math.max(currentPoint.y, otherBounds.bottom) + 20,
          targetItemId: other.id,
          snapType: tgt.type,
        });
      }
    }

    // Check Y snap points (Top, Center, Bottom)
    const yTargets = [
      { pos: otherBounds.top, type: 'top' as const },
      { pos: otherBounds.centerY, type: 'center-y' as const },
      { pos: otherBounds.bottom, type: 'bottom' as const },
    ];

    for (const tgt of yTargets) {
      const d = Math.abs(currentPoint.y - tgt.pos);
      if (d < minDeltaY) {
        minDeltaY = d;
        snappedY = tgt.pos;
        guides.push({
          type: 'horizontal',
          position: tgt.pos,
          start: Math.min(startPoint.x, otherBounds.left) - 20,
          end: Math.max(currentPoint.x, otherBounds.right) + 20,
          targetItemId: other.id,
          snapType: tgt.type,
        });
      }
    }
  }

  return {
    point: { x: snappedX, y: snappedY },
    guides,
  };
}

/**
 * Renders alignment guide lines and indicator ticks on the canvas context
 */
export function drawAlignmentGuides(
  ctx: CanvasRenderingContext2D,
  guides: AlignmentGuide[],
  theme: 'light' | 'dark' = 'light'
) {
  if (!guides || guides.length === 0) return;

  ctx.save();
  const guideColor = '#ec4899'; // Vibrant Pink / Magenta (Figma style)
  const glowColor = theme === 'dark' ? 'rgba(236, 72, 153, 0.4)' : 'rgba(236, 72, 153, 0.25)';

  ctx.strokeStyle = guideColor;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([4, 3]);

  for (const guide of guides) {
    if (guide.type === 'vertical') {
      const x = guide.position;
      const startY = guide.start;
      const endY = guide.end;

      // Subtle glow
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 4;

      ctx.beginPath();
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
      ctx.stroke();

      // Draw end ticks
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x - 4, startY);
      ctx.lineTo(x + 4, startY);
      ctx.moveTo(x - 4, endY);
      ctx.lineTo(x + 4, endY);
      ctx.stroke();
      ctx.setLineDash([4, 3]);
    } else if (guide.type === 'horizontal') {
      const y = guide.position;
      const startX = guide.start;
      const endX = guide.end;

      // Subtle glow
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 4;

      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
      ctx.stroke();

      // Draw end ticks
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(startX, y - 4);
      ctx.lineTo(startX, y + 4);
      ctx.moveTo(endX, y - 4);
      ctx.lineTo(endX, y + 4);
      ctx.stroke();
      ctx.setLineDash([4, 3]);
    }
  }

  ctx.restore();
}
