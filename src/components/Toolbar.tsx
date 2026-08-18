import React, { useState } from 'react';
import {
  MousePointer,
  Pencil,
  Highlighter,
  Eraser,
  Square,
  Circle,
  Triangle,
  ArrowUpRight,
  Star,
  Minus,
  Sparkles,
  StickyNote,
  Type,
  Palette,
  Grid3X3,
  Magnet
} from 'lucide-react';
import { ToolType, ShapeType } from '../types';

interface ToolbarProps {
  currentTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  selectedShape: ShapeType;
  onSelectShape: (shape: ShapeType) => void;
  color: string;
  onChangeColor: (color: string) => void;
  brushSize: number;
  onChangeBrushSize: (size: number) => void;
  aiAutoShape: boolean;
  onToggleAiAutoShape: () => void;
  enableSnapping?: boolean;
  onToggleSnapping?: () => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

const PRESET_COLORS = [
  '#0f172a', // Slate 900
  '#4f46e5', // Indigo 600
  '#f43f5e', // Rose 500
  '#10b981', // Emerald 500
  '#f59e0b', // Amber 500
  '#06b6d4', // Cyan 500
  '#8b5cf6', // Purple 500
  '#ec4899', // Pink 500
  '#64748b', // Slate 500
  '#ffffff', // White
];

export const Toolbar: React.FC<ToolbarProps> = ({
  currentTool,
  onSelectTool,
  selectedShape,
  onSelectShape,
  color,
  onChangeColor,
  brushSize,
  onChangeBrushSize,
  aiAutoShape,
  onToggleAiAutoShape,
  enableSnapping = true,
  onToggleSnapping,
  showGrid = true,
  onToggleGrid,
}) => {
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  const getShapeIcon = (shape: ShapeType) => {
    switch (shape) {
      case 'circle': return <Circle className="w-5 h-5" />;
      case 'square': return <Square className="w-5 h-5" />;
      case 'rectangle': return <Square className="w-5 h-5 scale-x-125" />;
      case 'triangle': return <Triangle className="w-5 h-5" />;
      case 'arrow': return <ArrowUpRight className="w-5 h-5" />;
      case 'star': return <Star className="w-5 h-5" />;
      case 'line': return <Minus className="w-5 h-5" />;
      default: return <Circle className="w-5 h-5" />;
    }
  };

  return (
    <aside className="absolute left-3 sm:left-6 top-3 sm:top-6 z-20 flex flex-col gap-2 pointer-events-auto select-none max-h-[calc(100vh-5rem)] overflow-y-auto overflow-x-visible pr-1 pb-2 scrollbar-none">
      {/* Primary Drawing & Creation Tools Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-1.5 flex flex-col gap-1">
        <button
          onClick={() => onSelectTool('select')}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'select'
              ? 'bg-indigo-50 text-indigo-600 font-semibold'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Select & Move (V)"
        >
          <MousePointer className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Select (V)
          </span>
        </button>

        <button
          onClick={() => onSelectTool('pen')}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'pen'
              ? 'bg-indigo-50 text-indigo-600 font-semibold'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Freehand Pen (P)"
        >
          <Pencil className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Pen (P)
          </span>
        </button>

        <button
          onClick={() => onSelectTool('highlighter')}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'highlighter'
              ? 'bg-indigo-50 text-indigo-600 font-semibold'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Highlighter (H)"
        >
          <Highlighter className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Highlighter (H)
          </span>
        </button>

        {/* Connector Arrow Button */}
        <button
          onClick={() => {
            onSelectShape('arrow');
            onSelectTool('arrow');
          }}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'arrow' || (currentTool === 'shape' && selectedShape === 'arrow')
              ? 'bg-indigo-50 text-indigo-600 font-semibold ring-1 ring-indigo-200'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Smart Connector Arrow (A)"
        >
          <ArrowUpRight className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Connector Arrow (A)
          </span>
        </button>

        {/* Vector Shapes Dropdown */}
        <div className="relative">
          <button
            onClick={() => {
              onSelectTool('shape');
              setShapeMenuOpen(!shapeMenuOpen);
            }}
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
              currentTool === 'shape'
                ? 'bg-indigo-50 text-indigo-600 font-semibold'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
            }`}
            title="Vector Shapes (S)"
          >
            {getShapeIcon(selectedShape)}
            <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
              Shapes (S)
            </span>
          </button>

          {shapeMenuOpen && (
            <div 
              className="absolute left-full ml-3 top-0 bg-white border border-slate-200 p-1.5 rounded-2xl shadow-xl flex flex-col gap-1 w-34 z-50 animate-in fade-in zoom-in-95 duration-100"
              onMouseLeave={() => setShapeMenuOpen(false)}
            >
              {[
                { id: 'circle', label: 'Circle', icon: <Circle className="w-4 h-4" /> },
                { id: 'square', label: 'Square', icon: <Square className="w-4 h-4" /> },
                { id: 'rectangle', label: 'Rectangle', icon: <Square className="w-4 h-4 scale-x-125" /> },
                { id: 'triangle', label: 'Triangle', icon: <Triangle className="w-4 h-4" /> },
                { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="w-4 h-4" /> },
                { id: 'star', label: 'Star', icon: <Star className="w-4 h-4" /> },
                { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    onSelectShape(s.id as ShapeType);
                    onSelectTool('shape');
                    setShapeMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                    selectedShape === s.id && currentTool === 'shape'
                      ? 'bg-indigo-50 text-indigo-600 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {s.icon}
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Note */}
        <button
          onClick={() => onSelectTool('sticky')}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'sticky'
              ? 'bg-indigo-50 text-indigo-600 font-semibold'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Sticky Note (N)"
        >
          <StickyNote className="w-5 h-5 text-amber-500" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Sticky Note (N)
          </span>
        </button>

        {/* Text Tool */}
        <button
          onClick={() => onSelectTool('text')}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'text'
              ? 'bg-indigo-50 text-indigo-600 font-semibold'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Text (T)"
        >
          <Type className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Text (T)
          </span>
        </button>

        {/* Eraser */}
        <button
          onClick={() => onSelectTool('eraser')}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            currentTool === 'eraser'
              ? 'bg-indigo-50 text-indigo-600 font-semibold'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
          }`}
          title="Eraser (E)"
        >
          <Eraser className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            Eraser (E)
          </span>
        </button>

        <div className="w-6 h-px bg-slate-100 my-0.5 self-center" />

        {/* AI Shape Vectorizer Toggle */}
        <button
          onClick={onToggleAiAutoShape}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
            aiAutoShape
              ? 'bg-amber-50 text-amber-600 font-semibold ring-1 ring-amber-300'
              : 'text-slate-300 hover:text-slate-500 hover:bg-slate-50'
          }`}
          title={`AI Shape Recognition (${aiAutoShape ? 'Enabled' : 'Disabled'})`}
        >
          <Sparkles className="w-5 h-5" />
          <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
            AI Vectorizer ({aiAutoShape ? 'ON' : 'OFF'})
          </span>
        </button>

        {/* Smart Alignment / Snapping Guide Toggle */}
        {onToggleSnapping && (
          <button
            onClick={onToggleSnapping}
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
              enableSnapping
                ? 'bg-rose-50 text-rose-600 font-semibold ring-1 ring-rose-300'
                : 'text-slate-300 hover:text-slate-600 hover:bg-slate-50'
            }`}
            title={`Smart Alignment & Snapping (${enableSnapping ? 'Active' : 'Disabled'})`}
          >
            <Magnet className="w-5 h-5" />
            <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
              Smart Snapping ({enableSnapping ? 'ON' : 'OFF'})
            </span>
          </button>
        )}

        {/* Background Grid Visibility Toggle (Presentation Clean Mode) */}
        {onToggleGrid && (
          <button
            onClick={onToggleGrid}
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group cursor-pointer ${
              showGrid
                ? 'bg-indigo-50 text-indigo-600 font-semibold'
                : 'text-slate-300 hover:text-slate-600 hover:bg-slate-50'
            }`}
            title={`Canvas Grid (${showGrid ? 'Visible' : 'Hidden - Clean Mode'})`}
          >
            <Grid3X3 className="w-5 h-5" />
            <span className="absolute left-full ml-3 px-2 py-1 bg-slate-900 text-white text-[11px] rounded-md whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 shadow-md">
              Grid: {showGrid ? 'Visible' : 'Hidden (Clean Mode)'}
            </span>
          </button>
        )}
      </div>

      {/* Color Palette Card with Swatches */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-2 flex flex-col items-center gap-2">
        {/* Active Color Preview & Custom Palette Popover Button */}
        <button
          onClick={() => setColorPickerOpen(!colorPickerOpen)}
          className="w-7 h-7 rounded-full border-2 border-white ring-2 ring-indigo-500 ring-offset-2 transition-transform hover:scale-110 shadow-xs cursor-pointer"
          style={{ backgroundColor: color }}
          title="Open Custom Color Palette"
        />

        {/* Quick Minimal Color Dots */}
        <div className="flex flex-col gap-2 pt-1 border-t border-slate-100">
          {[
            '#0f172a', // Slate 900 (Black/Dark)
            '#4f46e5', // Indigo 600 (Blue)
            '#f43f5e', // Rose 500 (Red)
            '#10b981', // Emerald 500 (Green)
            '#f59e0b', // Amber 500 (Yellow/Orange)
          ].map((c) => (
            <button
              key={c}
              onClick={() => onChangeColor(c)}
              className={`w-6 h-6 rounded-full transition-all hover:scale-115 cursor-pointer ${
                color === c ? 'ring-2 ring-slate-400 ring-offset-1 scale-105 shadow-xs' : 'opacity-85 hover:opacity-100'
              }`}
              style={{ backgroundColor: c }}
              title={c}
            />
          ))}
        </div>

        {/* Extended Color Picker Flyout */}
        {colorPickerOpen && (
          <div
            className="absolute left-full ml-3 top-20 bg-white border border-slate-200 p-3.5 rounded-2xl shadow-xl w-52 z-50 animate-in fade-in zoom-in-95 duration-100"
            onMouseLeave={() => setColorPickerOpen(false)}
          >
            <div className="text-xs text-slate-500 font-semibold mb-2 flex items-center justify-between">
              <span>Preset Colors</span>
              <Palette className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="grid grid-cols-5 gap-2 mb-3">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    onChangeColor(c);
                    setColorPickerOpen(false);
                  }}
                  className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                    color === c ? 'border-indigo-600 ring-2 ring-indigo-500/30 scale-110' : 'border-slate-200'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-2 pt-2.5 border-t border-slate-100">
              <label className="text-xs text-slate-600 font-medium">Custom:</label>
              <input
                type="color"
                value={color}
                onChange={(e) => onChangeColor(e.target.value)}
                className="w-full h-7 rounded-lg cursor-pointer bg-slate-50 border border-slate-200 p-0.5"
              />
            </div>
          </div>
        )}
      </div>

      {/* Stroke Size Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-1.5 flex flex-col items-center gap-1">
        {/* Stroke Size Hover Popover */}
        <div className="relative group p-1.5 flex flex-col items-center cursor-pointer">
          <div 
            className="rounded-full bg-slate-700 transition-all"
            style={{ width: Math.max(4, Math.min(18, brushSize)), height: Math.max(4, Math.min(18, brushSize)) }}
          />
          <span className="text-[10px] text-slate-400 mt-1 font-mono font-medium">{brushSize}px</span>

          <div className="absolute left-full ml-3 top-0 bg-white border border-slate-200 p-3 rounded-2xl shadow-xl w-44 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity z-50">
            <div className="text-xs text-slate-700 font-semibold mb-1.5 flex justify-between">
              <span>Stroke Size</span>
              <span className="font-mono text-indigo-600 font-bold">{brushSize}px</span>
            </div>
            <input
              type="range"
              min="2"
              max="36"
              value={brushSize}
              onChange={(e) => onChangeBrushSize(Number(e.target.value))}
              className="w-full accent-indigo-600 h-1.5 bg-slate-100 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </div>
    </aside>
  );
};

