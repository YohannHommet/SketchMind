# SketchMind — Real-Time Collaborative AI Whiteboard

SketchMind is an intelligent, real-time collaborative digital whiteboard powered by **React 19**, **Socket.io**, and **Google Gemini 3.7 Flash**. It combines sub-millisecond local stroke vectorization with cloud-backed generative layout synthesis and team communication.

---

## 🌟 Core Features

### 1. 🎨 Real-Time Collaborative Whiteboard
- **Multi-User Sync**: Instantly synchronizes drawing strokes, vector shapes, sticky notes, and text elements across all room participants using Socket.io.
- **Live Cursors & Presence**: Displays collaborators' live pointer positions and labeled name badges in real time.
- **Infinite Feel Canvas with Zoom & Pan**:
  - `Ctrl` + Mouse Wheel or trackpad pinch to zoom smoothly between **25% and 300%**.
  - Visual zoom indicator in the bottom-right corner with 1-click reset to 100%.
  - Synchronized canvas dot grid.

### 2. ⚡ AI Shape Recognition (Vectorization)
- **Local Geometric Engine**: Analyzes freehand pen strokes on the fly without heavy neural network overhead.
- **Topological & Angular Classification**: Automatically identifies and vectorizes:
  - Circles & Ellipses (Isoperimetric quotient)
  - Squares & Rectangles (Orthogonal corner detection)
  - Triangles, Diamonds, Stars, and Directional Arrows/Lines
- **1-Click Revert**: Provides a toast allowing users to keep the raw freehand drawing or accept the clean vector shape.

### 3. 🤖 Generative AI Whiteboard Architect (Gemini 3.7 Flash)
- Type complex structural prompts into the Command Bar:
  - *"Flowchart of user authentication process"*
  - *"3-column Kanban board for sprint planning"*
  - *"System architecture diagram with API gateway and database"*
  - *"Mind map of growth marketing strategies"*
- Server-side **Gemini 3.7 Flash** creates clean 2D layout hierarchies of shapes, arrows, notes, and labels with strict coordinate constraints.

### 4. 💬 AI Co-Pilot & Team Chat
- **Context-Aware AI Assistant**: Ask Gemini to critique your whiteboard layout, summarize all sticky notes, or suggest subsequent architectural steps.
- **1-Click Canvas Drop**: Turn any AI suggestion from chat directly into an editable sticky note on the canvas.
- **Integrated Room Chat**: Send synchronized text messages to all teammates in your whiteboard session.

### 5. 💾 Import & Export Options
- **Export Formats**: Download whiteboard snapshots as high-resolution **PNG**, vector **SVG**, or full **JSON** state files.
- **JSON Import**: Reload previous whiteboard sessions instantly.
- **Google Drive Integration**: Back up and restore boards directly to your Google Drive account.

---

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, Motion
- **Backend**: Express, Socket.io (WebSocket), Node.js, `tsx`, `esbuild`
- **AI / LLM**: `@google/genai` TypeScript SDK (`gemini-3.7-flash`)
- **Algorithms**: Douglas-Peucker Polygon Simplification, Isoperimetric Analysis

---

## 🚀 Getting Started (Local Setup)

### 1. Prerequisites
- **Node.js 18.x** or **20.x+**
- **npm** (bundled with Node.js)

### 2. Installation
Clone or extract the repository, then install project dependencies:

```bash
npm install
```

### 3. Environment Configuration
Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Add your **Google Gemini API Key** (obtainable from [Google AI Studio](https://aistudio.google.com/app/apikey)):

```env
GEMINI_API_KEY="your_actual_gemini_api_key"
```

### 4. Running the Development Server
Launch the unified full-stack server (Express + Vite + Socket.io):

```bash
npm run dev
```

Open your browser at **`http://localhost:3000`**.

---

## 📁 Project Structure

```
├── server.ts                    # Express + Socket.io + Gemini API endpoints
├── index.html                   # HTML entry point
├── package.json                 # Project dependencies and build scripts
├── src/
│   ├── main.tsx                 # React entry point
│   ├── App.tsx                  # Root whiteboard state manager
│   ├── types.ts                 # TypeScript data contracts & item schemas
│   ├── components/
│   │   ├── WhiteboardCanvas.tsx # 2D Canvas engine, zoom/pan matrix, pointer events
│   │   ├── Toolbar.tsx          # Tool selector, color picker, brush sliders
│   │   ├── CommandBar.tsx       # Natural language prompt bar
│   │   ├── ChatDrawer.tsx       # Gemini AI Co-Pilot & Room Team Chat
│   │   ├── Navbar.tsx           # Room sharing, export options, theme toggles
│   │   ├── GoogleDriveModal.tsx # Drive backup & restore dialog
│   │   └── RoomModal.tsx        # Multi-user session join/create dialog
│   └── utils/
│       ├── commandParser.ts     # Natural language command tokenizer
│       ├── shapeRecognizer.ts   # Computational geometry stroke vectorizer
│       └── exportCanvas.ts      # PNG, SVG, and JSON export utilities
└── metadata.json                # Application metadata & capabilities
```

---

## ⌨️ Shortcuts & Natural Language Prompts

| Shortcut / Prompt | Action |
|---|---|
| `Ctrl + Mouse Wheel` | Zoom in / Zoom out centered on cursor position |
| `Delete` / `Backspace` | Remove selected whiteboard item |
| `Double Click` Note/Text | Open inline markdown editor |
| `"draw red circle"` | Instantly draws a colored geometric shape |
| `"add sticky note: Goals"` | Places a yellow brainstorm sticky note |
| `"clear canvas"` / `"undo"` | Quick canvas management commands |
| `"flowchart of checkout flow"` | Triggers Gemini AI multi-shape layout generation |

---

## 📦 Production Build

```bash
# Build static assets with Vite and bundle server with esbuild
npm run build

# Start the compiled production server
npm start
```
