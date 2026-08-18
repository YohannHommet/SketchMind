import { Point, ShapeType, VectorShape } from '../types';

export interface ShapeRecognitionResult {
  shape: ShapeType;
  confidence: number;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
  };
  details?: {
    isClosed: boolean;
    aspectRatio: number;
    cornersCount: number;
    direction?: 'right' | 'left' | 'up' | 'down';
  };
}

// Distance between two points
function distance(p1: Point, p2: Point): number {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Total path length
function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += distance(points[i], points[i - 1]);
  }
  return len;
}

// Compute Bounding Box
export function getBoundingBox(points: Point[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(maxX - minX, 10);
  const height = Math.max(maxY - minY, 10);
  return {
    x: minX,
    y: minY,
    width,
    height,
    centerX: minX + width / 2,
    centerY: minY + height / 2,
  };
}

// Douglas-Peucker simplification algorithm
function douglasPeucker(points: Point[], epsilon: number): Point[] {
  if (points.length <= 2) return points;
  let dmax = 0;
  let index = 0;
  const end = points.length - 1;

  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(points[i], points[0], points[end]);
    if (d > dmax) {
      index = i;
      dmax = d;
    }
  }

  if (dmax > epsilon) {
    const recResults1 = douglasPeucker(points.slice(0, index + 1), epsilon);
    const recResults2 = douglasPeucker(points.slice(index), epsilon);
    return recResults1.slice(0, recResults1.length - 1).concat(recResults2);
  } else {
    return [points[0], points[end]];
  }
}

function perpendicularDistance(p: Point, lineStart: Point, lineEnd: Point): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const mag = Math.sqrt(dx * dx + dy * dy);
  if (mag === 0) return distance(p, lineStart);
  const u = ((p.x - lineStart.x) * dx + (p.y - lineStart.y) * dy) / (mag * mag);
  const ix = lineStart.x + u * dx;
  const iy = lineStart.y + u * dy;
  return distance(p, { x: ix, y: iy });
}

// Calculate polygon area
function polygonArea(points: Point[]): number {
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  return Math.abs(area) / 2;
}

// Compute angular turns and count sharp corners from simplified vertices
function analyzeCorners(vertices: Point[]): { count: number; rightAnglesCount: number; cornerAngles: number[] } {
  if (vertices.length < 3) return { count: 0, rightAnglesCount: 0, cornerAngles: [] };

  const cornerAngles: number[] = [];
  let rightAnglesCount = 0;
  const n = vertices.length;

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];

    const v1 = { x: prev.x - curr.x, y: prev.y - curr.y };
    const v2 = { x: next.x - curr.x, y: next.y - curr.y };

    const len1 = Math.hypot(v1.x, v1.y);
    const len2 = Math.hypot(v2.x, v2.y);

    if (len1 < 5 || len2 < 5) continue;

    const dot = (v1.x * v2.x + v1.y * v2.y) / (len1 * len2);
    const clampedDot = Math.max(-1, Math.min(1, dot));
    const angleDeg = (Math.acos(clampedDot) * 180) / Math.PI;

    // Corner angle: between 40 deg (very sharp turn) and 140 deg (noticeable vertex)
    if (angleDeg >= 40 && angleDeg <= 140) {
      cornerAngles.push(angleDeg);
      if (angleDeg >= 65 && angleDeg <= 115) {
        rightAnglesCount++;
      }
    }
  }

  return { count: cornerAngles.length, rightAnglesCount, cornerAngles };
}

/**
 * Recognize hand-drawn shape from a sequence of stroke points
 */
export function recognizeShapeFromPoints(points: Point[]): ShapeRecognitionResult | null {
  if (!points || points.length < 6) return null;

  const bbox = getBoundingBox(points);
  const totalLength = pathLength(points);
  const startEndDist = distance(points[0], points[points.length - 1]);
  const minDim = Math.min(bbox.width, bbox.height);
  const maxDim = Math.max(bbox.width, bbox.height);

  // Closed shape if ends meet close to each other
  const isClosed = startEndDist < Math.max(38, totalLength * 0.22, minDim * 0.4);
  const aspectRatio = bbox.width / bbox.height;

  // 1. Line and Arrow check (for open strokes)
  const directDist = distance(points[0], points[points.length - 1]);
  if (!isClosed && directDist / totalLength > 0.82) {
    const lastChunk = points.slice(Math.floor(points.length * 0.72));
    const lastSimplified = douglasPeucker(lastChunk, 6);
    if (lastSimplified.length >= 3) {
      return {
        shape: 'arrow',
        confidence: 0.88,
        bounds: bbox,
      };
    }

    return {
      shape: 'line',
      confidence: Math.min(0.95, directDist / totalLength),
      bounds: bbox,
    };
  }

  // 2. Closed / Loop Shapes
  if (isClosed) {
    const { centerX, centerY } = bbox;
    
    // Radial analysis from centroid
    const radii: number[] = points.map((p) => distance(p, { x: centerX, y: centerY }));
    radii.sort((a, b) => a - b);
    
    const r5 = radii[Math.floor(radii.length * 0.05)] || radii[0];
    const r95 = radii[Math.floor(radii.length * 0.95)] || radii[radii.length - 1];
    const radialRatio = r95 / (r5 || 1); // For circle ~ 1.05-1.20, for square ~ 1.30-1.50

    const avgRadius = radii.reduce((a, b) => a + b, 0) / radii.length;
    const variance = radii.reduce((acc, r) => acc + Math.pow(r - avgRadius, 2), 0) / radii.length;
    const stdDev = Math.sqrt(variance);
    const circularity = stdDev / (avgRadius || 1);

    const polyArea = polygonArea(points);
    const bboxArea = bbox.width * bbox.height;
    const fillRatio = polyArea / (bboxArea || 1);

    // Simplify polygon for corner analysis
    const simplified = douglasPeucker(points, Math.max(8, maxDim * 0.075));
    const closedVertices = simplified.slice(0, simplified.length - 1);
    const cornerAnalysis = analyzeCorners(closedVertices);
    const cornersCount = cornerAnalysis.count;
    const rightAngles = cornerAnalysis.rightAnglesCount;

    // A. Triangle check (3 corners, low fill ratio ~ 0.35 - 0.65)
    if ((cornersCount === 3 || (closedVertices.length === 3 || closedVertices.length === 4)) && fillRatio >= 0.30 && fillRatio <= 0.68 && radialRatio >= 1.25) {
      return {
        shape: 'triangle',
        confidence: 0.9,
        bounds: bbox,
        details: { isClosed, aspectRatio, cornersCount: 3 },
      };
    }

    // B. Diamond check (4 corners rotated, fill ratio ~ 0.40 - 0.64)
    if (cornersCount === 4 && fillRatio >= 0.40 && fillRatio <= 0.64) {
      return {
        shape: 'diamond',
        confidence: 0.85,
        bounds: bbox,
        details: { isClosed, aspectRatio, cornersCount: 4 },
      };
    }

    // C. Square or Rectangle check
    // Distinguish from circle by corner presence (cornersCount ~ 3-5 with right angles),
    // high bounding box fill ratio (fillRatio >= 0.72), and radial expansion into corners (radialRatio >= 1.24)
    const isBoxLike =
      (cornersCount >= 3 && cornersCount <= 6 && (rightAngles >= 2 || radialRatio >= 1.24 || fillRatio >= 0.70)) ||
      (fillRatio >= 0.82) ||
      (radialRatio >= 1.30 && fillRatio >= 0.68);

    if (isBoxLike) {
      if (aspectRatio >= 0.78 && aspectRatio <= 1.28) {
        return {
          shape: 'square',
          confidence: 0.92,
          bounds: bbox,
          details: { isClosed, aspectRatio, cornersCount: 4 },
        };
      } else {
        return {
          shape: 'rectangle',
          confidence: 0.9,
          bounds: bbox,
          details: { isClosed, aspectRatio, cornersCount: 4 },
        };
      }
    }

    // D. Star check (alternating sharp points)
    if (cornersCount >= 8 && cornersCount <= 14) {
      return {
        shape: 'star',
        confidence: 0.8,
        bounds: bbox,
        details: { isClosed, aspectRatio, cornersCount },
      };
    }

    // E. Circle & Ellipse check (Smooth contour, low radial ratio, few/no sharp corners)
    if (circularity <= 0.28 && radialRatio <= 1.28 && cornersCount <= 2) {
      if (aspectRatio >= 0.75 && aspectRatio <= 1.33) {
        return {
          shape: 'circle',
          confidence: Math.max(0.75, 1 - circularity * 2),
          bounds: bbox,
          details: { isClosed, aspectRatio, cornersCount: 0 },
        };
      } else {
        return {
          shape: 'ellipse',
          confidence: 0.85,
          bounds: bbox,
          details: { isClosed, aspectRatio, cornersCount: 0 },
        };
      }
    }

    // F. Fallback for closed loops based on fill ratio and aspect ratio
    if (fillRatio >= 0.75) {
      if (aspectRatio >= 0.8 && aspectRatio <= 1.25) {
        return {
          shape: 'square',
          confidence: 0.75,
          bounds: bbox,
          details: { isClosed, aspectRatio, cornersCount },
        };
      } else {
        return {
          shape: 'rectangle',
          confidence: 0.75,
          bounds: bbox,
          details: { isClosed, aspectRatio, cornersCount },
        };
      }
    }

    if (aspectRatio >= 0.8 && aspectRatio <= 1.25) {
      return {
        shape: 'circle',
        confidence: 0.7,
        bounds: bbox,
        details: { isClosed, aspectRatio, cornersCount },
      };
    }
  }

  return null;
}

/**
 * Generate clean vector shape from recognition
 */
export function createVectorShapeFromResult(
  result: ShapeRecognitionResult,
  color: string,
  strokeWidth: number = 3,
  fillColor?: string
): VectorShape {
  const { shape, bounds } = result;
  const id = 'shape_' + Math.random().toString(36).substring(2, 9);

  return {
    id,
    type: 'shape',
    shape,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    color,
    fill: fillColor || 'transparent',
    strokeWidth,
    timestamp: Date.now(),
  };
}
