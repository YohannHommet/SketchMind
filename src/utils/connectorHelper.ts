import { Point, CanvasItem, VectorShape, StickyNoteItem, ShapeBinding, AnchorPosition } from '../types';

export interface SnapAnchorResult {
  itemId: string;
  item: CanvasItem;
  anchor: AnchorPosition;
  point: Point;
  distance: number;
}

export function getItemAnchors(item: CanvasItem): { anchor: AnchorPosition; point: Point }[] {
  if (item.type === 'stroke') return [];

  const { x, y } = item;
  let width = 0;
  let height = 0;

  if (item.type === 'shape' || item.type === 'sticky') {
    width = item.width;
    height = item.height;
  } else if (item.type === 'text') {
    const fontSize = item.fontSize || 18;
    width = Math.max(60, (item.text || '').length * (fontSize * 0.6));
    height = fontSize * 1.5;
  }

  if (width <= 0 || height <= 0) return [];

  // For arrows and lines, don't generate connectable body anchors
  if (item.type === 'shape' && (item.shape === 'arrow' || item.shape === 'line')) {
    return [];
  }

  const cx = x + width / 2;
  const cy = y + height / 2;

  return [
    { anchor: 'top', point: { x: cx, y: y } },
    { anchor: 'bottom', point: { x: cx, y: y + height } },
    { anchor: 'left', point: { x: x, y: cy } },
    { anchor: 'right', point: { x: x + width, y: cy } },
    { anchor: 'center', point: { x: cx, y: cy } },
  ];
}

export function findNearestSnapAnchor(
  point: Point,
  items: CanvasItem[],
  excludeItemId?: string,
  threshold: number = 32
): SnapAnchorResult | null {
  let bestMatch: SnapAnchorResult | null = null;
  let minDistance = threshold;

  for (const item of items) {
    if (item.id === excludeItemId) continue;
    if (item.type === 'stroke') continue;
    if (item.type === 'shape' && (item.shape === 'arrow' || item.shape === 'line')) continue;

    const anchors = getItemAnchors(item);
    for (const { anchor, point: anchorPoint } of anchors) {
      const d = Math.hypot(point.x - anchorPoint.x, point.y - anchorPoint.y);
      if (d < minDistance) {
        minDistance = d;
        bestMatch = {
          itemId: item.id,
          item,
          anchor,
          point: anchorPoint,
          distance: d,
        };
      }
    }
  }

  return bestMatch;
}

export function resolveAnchorPoint(item: CanvasItem, anchor?: AnchorPosition): Point {
  const anchors = getItemAnchors(item);
  if (!anchors.length) {
    if (item.type === 'shape' || item.type === 'sticky') {
      return { x: item.x + item.width / 2, y: item.y + item.height / 2 };
    }
    return { x: (item as any).x || 0, y: (item as any).y || 0 };
  }

  const found = anchors.find((a) => a.anchor === anchor);
  return found ? found.point : anchors[0].point;
}

export function getArrowCoordinates(
  arrow: VectorShape,
  itemsMap: Map<string, CanvasItem>
): { start: Point; end: Point } {
  let startX = arrow.points && arrow.points.length > 0 ? arrow.points[0].x : arrow.x;
  let startY = arrow.points && arrow.points.length > 0 ? arrow.points[0].y : arrow.y;
  let endX = arrow.points && arrow.points.length > 1 ? arrow.points[1].x : arrow.x + arrow.width;
  let endY = arrow.points && arrow.points.length > 1 ? arrow.points[1].y : arrow.y + arrow.height;

  // Resolve start binding
  if (arrow.startBinding?.itemId) {
    const sourceItem = itemsMap.get(arrow.startBinding.itemId);
    if (sourceItem) {
      const pt = resolveAnchorPoint(sourceItem, arrow.startBinding.anchor);
      startX = pt.x;
      startY = pt.y;
    }
  }

  // Resolve end binding
  if (arrow.endBinding?.itemId) {
    const targetItem = itemsMap.get(arrow.endBinding.itemId);
    if (targetItem) {
      const pt = resolveAnchorPoint(targetItem, arrow.endBinding.anchor);
      endX = pt.x;
      endY = pt.y;
    }
  }

  return {
    start: { x: startX, y: startY },
    end: { x: endX, y: endY },
  };
}

/**
 * Recomputes all arrows bound to a moved item and returns updated items array
 */
export function updateConnectedArrows(
  items: CanvasItem[],
  movedItemId: string
): { updatedItems: CanvasItem[]; updatedArrows: VectorShape[] } {
  const itemsMap = new Map<string, CanvasItem>(items.map((i) => [i.id, i]));
  const updatedArrows: VectorShape[] = [];

  const updatedItems = items.map((item) => {
    if (item.type === 'shape' && (item.shape === 'arrow' || item.shape === 'line')) {
      const isStartBound = item.startBinding?.itemId === movedItemId;
      const isEndBound = item.endBinding?.itemId === movedItemId;

      if (isStartBound || isEndBound) {
        const { start, end } = getArrowCoordinates(item, itemsMap);
        const minX = Math.min(start.x, end.x);
        const minY = Math.min(start.y, end.y);
        const width = Math.abs(end.x - start.x);
        const height = Math.abs(end.y - start.y);

        const updatedArrow: VectorShape = {
          ...item,
          x: start.x,
          y: start.y,
          width: end.x - start.x,
          height: end.y - start.y,
          points: [start, end],
        };

        updatedArrows.push(updatedArrow);
        return updatedArrow;
      }
    }
    return item;
  });

  return { updatedItems, updatedArrows };
}
