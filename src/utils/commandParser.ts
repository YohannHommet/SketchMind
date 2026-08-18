import { ShapeType, VectorShape, StickyNoteItem } from '../types';

export interface ParsedCommandResult {
  success: boolean;
  message: string;
  item?: VectorShape | StickyNoteItem;
  action?: 'clear' | 'undo';
}

const COLOR_MAP: Record<string, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
  black: '#18181b',
  white: '#f8fafc',
  purple: '#a855f7',
  orange: '#f97316',
  pink: '#ec4899',
  cyan: '#06b6d4',
  gray: '#71717a',
  grey: '#71717a',
  emerald: '#10b981',
  indigo: '#6366f1',
  violet: '#8b5cf6',
};

const SHAPE_MAP: Record<string, ShapeType> = {
  circle: 'circle',
  round: 'circle',
  ball: 'circle',
  square: 'square',
  box: 'square',
  cube: 'square',
  rectangle: 'rectangle',
  rect: 'rectangle',
  triangle: 'triangle',
  pyramid: 'triangle',
  star: 'star',
  arrow: 'arrow',
  diamond: 'diamond',
  line: 'line',
  ellipse: 'ellipse',
  oval: 'ellipse',
};

export function parseNaturalLanguageCommand(
  rawInput: string,
  canvasWidth: number = 800,
  canvasHeight: number = 600
): ParsedCommandResult {
  const input = rawInput.trim().toLowerCase();
  if (!input) {
    return { success: false, message: 'Please enter a command (e.g., "draw red circle")' };
  }

  // Check for clear command
  if (input === 'clear' || input === 'clear canvas' || input === 'clean' || input === 'reset' || input === 'erase all') {
    return {
      success: true,
      message: 'Cleared the canvas',
      action: 'clear',
    };
  }

  // Check for undo command
  if (input === 'undo' || input === 'revert' || input === 'undo last' || input === 'step back') {
    return {
      success: true,
      message: 'Undid last action',
      action: 'undo',
    };
  }

  // Check for sticky note command: "add sticky note saying hello" or "note yellow brainstorm"
  const stickyMatch = input.match(/(?:add|create|draw|make)?\s*(?:a\s+)?([a-z]+)?\s*(?:sticky|note)\s*(?:note)?\s*(?:saying|with|:)?\s*(.*)/i);
  if (stickyMatch && (input.includes('sticky') || input.includes('note'))) {
    const rawColor = stickyMatch[1] || 'yellow';
    const noteText = stickyMatch[2]?.trim() || 'Notes...';
    const bgColors: Record<string, string> = {
      yellow: '#fef08a',
      green: '#bbf7d0',
      blue: '#bfdbfe',
      pink: '#fbcfe8',
      purple: '#e9d5ff',
      orange: '#fed7aa',
    };
    const bgColor = bgColors[rawColor] || COLOR_MAP[rawColor] || '#fef08a';

    const stickyItem: StickyNoteItem = {
      id: 'sticky_' + Math.random().toString(36).substring(2, 9),
      type: 'sticky',
      x: Math.max(50, Math.floor(canvasWidth / 2 - 90 + (Math.random() * 60 - 30))),
      y: Math.max(50, Math.floor(canvasHeight / 2 - 70 + (Math.random() * 60 - 30))),
      width: 180,
      height: 140,
      color: bgColor,
      textColor: '#1e293b',
      text: noteText,
      timestamp: Date.now(),
    };

    return {
      success: true,
      message: `Created sticky note: "${noteText}"`,
      item: stickyItem,
    };
  }

  // Primary specification regex: /draw\s+(red|blue|green|black|...)\s+(circle|square|triangle|...)/i
  // Plus flexible phrasing: "draw a large blue circle", "add green triangle", "create orange arrow"
  const drawRegex = /(?:draw|create|add|make|insert)?\s*(?:a|an)?\s*([a-z0-9#-]+)?\s*([a-z0-9#-]+)?\s*(circle|square|rectangle|rect|triangle|star|arrow|diamond|line|ellipse|box|round|oval)?/i;
  const match = input.match(drawRegex);

  let detectedColor: string = '#3b82f6'; // default blue
  let detectedShape: ShapeType | null = null;
  let size = 120;

  // Extract tokens
  const tokens = input.split(/[\s,]+/);

  for (const token of tokens) {
    if (COLOR_MAP[token]) {
      detectedColor = COLOR_MAP[token];
    } else if (token.startsWith('#')) {
      detectedColor = token;
    }

    if (SHAPE_MAP[token]) {
      detectedShape = SHAPE_MAP[token];
    }

    if (token === 'big' || token === 'large') size = 180;
    if (token === 'huge') size = 240;
    if (token === 'small' || token === 'tiny') size = 60;
  }

  if (!detectedShape) {
    return {
      success: false,
      message: `Unsupported command. Try: "draw red circle", "draw blue square", or "draw green triangle"`,
    };
  }

  // Calculate placement with slight jitter if centered so multiple shapes don't completely overlap
  const jitterX = (Math.random() - 0.5) * 80;
  const jitterY = (Math.random() - 0.5) * 80;
  const x = Math.max(40, Math.floor(canvasWidth / 2 - size / 2 + jitterX));
  const y = Math.max(40, Math.floor(canvasHeight / 2 - size / 2 + jitterY));

  const width = detectedShape === 'rectangle' ? size * 1.5 : size;
  const height = detectedShape === 'line' ? 4 : (detectedShape === 'rectangle' ? size * 0.9 : size);

  const shapeItem: VectorShape = {
    id: 'shape_' + Math.random().toString(36).substring(2, 9),
    type: 'shape',
    shape: detectedShape,
    x,
    y,
    width,
    height,
    color: detectedColor,
    fill: 'transparent',
    strokeWidth: 3,
    timestamp: Date.now(),
  };

  const colorName = Object.keys(COLOR_MAP).find((key) => COLOR_MAP[key] === detectedColor) || detectedColor;
  return {
    success: true,
    message: `Drew ${colorName} ${detectedShape}`,
    item: shapeItem,
  };
}

export function generateLocalDiagramLayout(
  prompt: string,
  canvasWidth: number = 1000,
  canvasHeight: number = 700
): { summary: string; items: (VectorShape | StickyNoteItem)[] } | null {
  const p = prompt.toLowerCase();
  const centerX = Math.floor(canvasWidth / 2);
  const centerY = Math.floor(canvasHeight / 2);

  if (p.includes('architecture') || p.includes('system') || p.includes('full stack') || p.includes('fullstack') || p.includes('3 tier')) {
    const clientX = centerX - 320;
    const clientY = centerY - 60;
    const clientW = 170;
    const clientH = 120;

    const serverX = centerX - 20;
    const serverY = centerY - 60;
    const serverW = 170;
    const serverH = 120;

    const dbX = centerX + 280;
    const dbY = centerY - 60;
    const dbW = 170;
    const dbH = 120;

    const items: (VectorShape | StickyNoteItem)[] = [
      {
        id: 'arch_client',
        type: 'sticky',
        x: clientX,
        y: clientY,
        width: clientW,
        height: clientH,
        color: '#bfdbfe',
        textColor: '#1e293b',
        text: 'Client App\n(React UI / Browser)',
        timestamp: Date.now(),
      },
      {
        id: 'arch_arrow1',
        type: 'shape',
        shape: 'arrow',
        x: clientX + clientW,
        y: clientY + clientH / 2,
        width: serverX - (clientX + clientW),
        height: 0,
        color: '#3b82f6',
        fill: 'transparent',
        strokeWidth: 3,
        points: [
          { x: clientX + clientW, y: clientY + clientH / 2 },
          { x: serverX, y: serverY + serverH / 2 },
        ],
        startBinding: { itemId: 'arch_client', anchor: 'right' },
        endBinding: { itemId: 'arch_server', anchor: 'left' },
        text: 'HTTPS / WSS',
        timestamp: Date.now(),
      },
      {
        id: 'arch_server',
        type: 'sticky',
        x: serverX,
        y: serverY,
        width: serverW,
        height: serverH,
        color: '#bbf7d0',
        textColor: '#1e293b',
        text: 'Server API\n(Node.js / Express)',
        timestamp: Date.now(),
      },
      {
        id: 'arch_arrow2',
        type: 'shape',
        shape: 'arrow',
        x: serverX + serverW,
        y: serverY + serverH / 2,
        width: dbX - (serverX + serverW),
        height: 0,
        color: '#22c55e',
        fill: 'transparent',
        strokeWidth: 3,
        points: [
          { x: serverX + serverW, y: serverY + serverH / 2 },
          { x: dbX, y: dbY + dbH / 2 },
        ],
        startBinding: { itemId: 'arch_server', anchor: 'right' },
        endBinding: { itemId: 'arch_db', anchor: 'left' },
        text: 'TCP / Pool',
        timestamp: Date.now(),
      },
      {
        id: 'arch_db',
        type: 'sticky',
        x: dbX,
        y: dbY,
        width: dbW,
        height: dbH,
        color: '#fed7aa',
        textColor: '#1e293b',
        text: 'Database / Cache\n(PostgreSQL / Redis)',
        timestamp: Date.now(),
      },
    ];
    return { summary: 'Generated 3-Tier Connected Architecture Diagram', items };
  }

  if (p.includes('mind map') || p.includes('mindmap') || p.includes('brainstorm')) {
    const topic = prompt.replace(/(?:generate|create|draw|make)?\s*(?:a\s+)?mind\s*map\s*(?:of|for|about)?/i, '').trim() || 'Core Strategy';
    const centerNode: StickyNoteItem = {
      id: 'mm_center',
      type: 'sticky',
      x: centerX - 90,
      y: centerY - 60,
      width: 180,
      height: 120,
      color: '#fef08a',
      textColor: '#1e293b',
      text: `🎯 ${topic.toUpperCase()}`,
      timestamp: Date.now(),
    };

    const n1: StickyNoteItem = {
      id: 'mm_n1',
      type: 'sticky',
      x: centerX - 300,
      y: centerY - 180,
      width: 160,
      height: 100,
      color: '#bfdbfe',
      textColor: '#1e293b',
      text: '💡 Idea & Vision\n• Objectives\n• Scope',
      timestamp: Date.now(),
    };

    const n2: StickyNoteItem = {
      id: 'mm_n2',
      type: 'sticky',
      x: centerX + 140,
      y: centerY - 180,
      width: 160,
      height: 100,
      color: '#bbf7d0',
      textColor: '#1e293b',
      text: '🚀 Execution\n• Milestones\n• Roadmap',
      timestamp: Date.now(),
    };

    const n3: StickyNoteItem = {
      id: 'mm_n3',
      type: 'sticky',
      x: centerX - 300,
      y: centerY + 80,
      width: 160,
      height: 100,
      color: '#fbcfe8',
      textColor: '#1e293b',
      text: '👥 Target Audience\n• User research\n• Feedback',
      timestamp: Date.now(),
    };

    const n4: StickyNoteItem = {
      id: 'mm_n4',
      type: 'sticky',
      x: centerX + 140,
      y: centerY + 80,
      width: 160,
      height: 100,
      color: '#fed7aa',
      textColor: '#1e293b',
      text: '📊 Metrics & KPIs\n• Growth rates\n• Engagement',
      timestamp: Date.now(),
    };

    const items: (VectorShape | StickyNoteItem)[] = [
      centerNode,
      n1,
      n2,
      n3,
      n4,
      {
        id: 'mm_arr1',
        type: 'shape',
        shape: 'arrow',
        x: centerNode.x,
        y: centerNode.y,
        width: n1.x + n1.width - centerNode.x,
        height: n1.y + n1.height / 2 - centerNode.y,
        color: '#60a5fa',
        fill: 'transparent',
        strokeWidth: 2,
        points: [
          { x: centerNode.x, y: centerNode.y + 30 },
          { x: n1.x + n1.width, y: n1.y + n1.height / 2 },
        ],
        startBinding: { itemId: 'mm_center', anchor: 'left' },
        endBinding: { itemId: 'mm_n1', anchor: 'right' },
        timestamp: Date.now(),
      },
      {
        id: 'mm_arr2',
        type: 'shape',
        shape: 'arrow',
        x: centerNode.x + centerNode.width,
        y: centerNode.y,
        width: n2.x - (centerNode.x + centerNode.width),
        height: n2.y + n2.height / 2 - centerNode.y,
        color: '#4ade80',
        fill: 'transparent',
        strokeWidth: 2,
        points: [
          { x: centerNode.x + centerNode.width, y: centerNode.y + 30 },
          { x: n2.x, y: n2.y + n2.height / 2 },
        ],
        startBinding: { itemId: 'mm_center', anchor: 'right' },
        endBinding: { itemId: 'mm_n2', anchor: 'left' },
        timestamp: Date.now(),
      },
      {
        id: 'mm_arr3',
        type: 'shape',
        shape: 'arrow',
        x: centerNode.x,
        y: centerNode.y + centerNode.height - 30,
        width: n3.x + n3.width - centerNode.x,
        height: n3.y + n3.height / 2 - (centerNode.y + centerNode.height - 30),
        color: '#f472b6',
        fill: 'transparent',
        strokeWidth: 2,
        points: [
          { x: centerNode.x, y: centerNode.y + centerNode.height - 30 },
          { x: n3.x + n3.width, y: n3.y + n3.height / 2 },
        ],
        startBinding: { itemId: 'mm_center', anchor: 'left' },
        endBinding: { itemId: 'mm_n3', anchor: 'right' },
        timestamp: Date.now(),
      },
      {
        id: 'mm_arr4',
        type: 'shape',
        shape: 'arrow',
        x: centerNode.x + centerNode.width,
        y: centerNode.y + centerNode.height - 30,
        width: n4.x - (centerNode.x + centerNode.width),
        height: n4.y + n4.height / 2 - (centerNode.y + centerNode.height - 30),
        color: '#fb923c',
        fill: 'transparent',
        strokeWidth: 2,
        points: [
          { x: centerNode.x + centerNode.width, y: centerNode.y + centerNode.height - 30 },
          { x: n4.x, y: n4.y + n4.height / 2 },
        ],
        startBinding: { itemId: 'mm_center', anchor: 'right' },
        endBinding: { itemId: 'mm_n4', anchor: 'left' },
        timestamp: Date.now(),
      },
    ];
    return { summary: `Generated Connected Mind Map for "${topic}"`, items };
  }

  if (p.includes('flowchart') || p.includes('flow chart') || p.includes('process') || p.includes('workflow')) {
    const sX = centerX - 240;
    const sY = centerY - 50;
    const sW = 100;
    const sH = 100;

    const pX = centerX - 20;
    const pY = centerY - 60;
    const pW = 160;
    const pH = 110;

    const eX = centerX + 260;
    const eY = centerY - 50;
    const eW = 110;
    const eH = 100;

    const items: (VectorShape | StickyNoteItem)[] = [
      {
        id: 'fc_start',
        type: 'shape',
        shape: 'circle',
        x: sX,
        y: sY,
        width: sW,
        height: sH,
        color: '#22c55e',
        fill: 'transparent',
        strokeWidth: 3,
        timestamp: Date.now(),
      },
      {
        id: 'fc_a1',
        type: 'shape',
        shape: 'arrow',
        x: sX + sW,
        y: sY + sH / 2,
        width: pX - (sX + sW),
        height: 0,
        color: '#64748b',
        fill: 'transparent',
        strokeWidth: 3,
        points: [
          { x: sX + sW, y: sY + sH / 2 },
          { x: pX, y: pY + pH / 2 },
        ],
        startBinding: { itemId: 'fc_start', anchor: 'right' },
        endBinding: { itemId: 'fc_step', anchor: 'left' },
        text: 'Trigger',
        timestamp: Date.now(),
      },
      {
        id: 'fc_step',
        type: 'sticky',
        x: pX,
        y: pY,
        width: pW,
        height: pH,
        color: '#bfdbfe',
        textColor: '#1e293b',
        text: 'Process Step\n• Validate inputs\n• Compute logic',
        timestamp: Date.now(),
      },
      {
        id: 'fc_a2',
        type: 'shape',
        shape: 'arrow',
        x: pX + pW,
        y: pY + pH / 2,
        width: eX - (pX + pW),
        height: 0,
        color: '#64748b',
        fill: 'transparent',
        strokeWidth: 3,
        points: [
          { x: pX + pW, y: pY + pH / 2 },
          { x: eX, y: eY + eH / 2 },
        ],
        startBinding: { itemId: 'fc_step', anchor: 'right' },
        endBinding: { itemId: 'fc_end', anchor: 'left' },
        text: 'Success',
        timestamp: Date.now(),
      },
      {
        id: 'fc_end',
        type: 'shape',
        shape: 'diamond',
        x: eX,
        y: eY,
        width: eW,
        height: eH,
        color: '#a855f7',
        fill: 'transparent',
        strokeWidth: 3,
        timestamp: Date.now(),
      },
    ];
    return { summary: 'Generated Connected Flowchart Diagram', items };
  }

  return null;
}
