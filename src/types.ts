export type ToolType = 'pen' | 'highlighter' | 'eraser' | 'shape' | 'arrow' | 'text' | 'sticky' | 'select';

export type ShapeType = 'circle' | 'square' | 'rectangle' | 'triangle' | 'arrow' | 'star' | 'diamond' | 'line' | 'ellipse';

export type AnchorPosition = 'top' | 'bottom' | 'left' | 'right' | 'center';

export interface ShapeBinding {
  itemId: string;
  anchor?: AnchorPosition;
}

export interface Point {
  x: number;
  y: number;
  pressure?: number;
}

export interface DrawingStroke {
  id: string;
  type: 'stroke';
  tool: 'pen' | 'highlighter' | 'eraser';
  color: string;
  size: number;
  opacity: number;
  points: Point[];
  roughShapeDetected?: ShapeType;
  timestamp: number;
  userId?: string;
  userName?: string;
}

export interface VectorShape {
  id: string;
  type: 'shape';
  shape: ShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fill?: string;
  strokeWidth: number;
  rotation?: number;
  text?: string;
  points?: Point[]; // for custom polygons or arrows: [start, end]
  startBinding?: ShapeBinding;
  endBinding?: ShapeBinding;
  timestamp: number;
  userId?: string;
  userName?: string;
}

export interface StickyNoteItem {
  id: string;
  type: 'sticky';
  x: number;
  y: number;
  width: number;
  height: number;
  color: string; // background color
  textColor: string;
  text: string;
  timestamp: number;
  userId?: string;
  userName?: string;
}

export interface TextItem {
  id: string;
  type: 'text';
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
  fontFamily: string;
  timestamp: number;
  userId?: string;
}

export type CanvasItem = DrawingStroke | VectorShape | StickyNoteItem | TextItem;

export interface SocketDrawEvent {
  roomId: string;
  type: 'start' | 'move' | 'end';
  x: number;
  y: number;
  lastX?: number;
  lastY?: number;
  color: string;
  size: number;
  tool?: 'pen' | 'highlighter' | 'eraser';
  opacity?: number;
  strokeId: string;
  userId?: string;
}

export interface SocketShapeEvent {
  roomId: string;
  item: VectorShape | StickyNoteItem | TextItem;
}

export interface SocketReplaceStrokeEvent {
  roomId: string;
  strokeId: string;
  newShape: VectorShape;
}

export interface UserPresence {
  id: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number };
  active?: boolean;
}

export interface RoomMetadata {
  roomId: string;
  usersCount: number;
  created: number;
}

export interface DriveFileInfo {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
  thumbnailLink?: string;
}

export interface SketchMindProject {
  version: string;
  roomId: string;
  title: string;
  items: CanvasItem[];
  backgroundColor: string;
  createdAt: number;
  updatedAt: number;
}
